"""The eval service: POST /events (from the Routes eval/evidence-topic and evidence-forward), POST /verbs (the Statement kind's similar and
rescore verbs, through the same Route), POST /rescore, GET /similar, GET /health.

Run with: uvicorn eval_service.app:build --factory --host 0.0.0.0 --port 8000
Environment: CHTHONIOS_BASE (default http://localhost:8080/iac), EVAL_DEBOUNCE_SECONDS (default 2),
EVAL_CHECK_DEBOUNCE_SECONDS (default 30)."""

from __future__ import annotations

import logging
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from .client import Chthonios
from .events import targets
from .model import Method
from .refs import CTX_API, Unusable, ref_key
from .rescore import Rescorer
from .similar import Similar
from .worker import Debouncer

log = logging.getLogger("eval")


def create_app(rescorer, debouncer: Debouncer, on_start=None, similar=None, check_delay: float = 30.0) -> FastAPI:
    """`check_delay` is the quiet period after a Verdict or a Statement with a claim: a check writes one Verdict every few seconds
    for minutes, and a corpus is loaded in many writes."""
    @asynccontextmanager
    async def lifespan(app):
        if on_start:
            on_start()
        yield
        debouncer.stop()
        debouncer.flush()

    app = FastAPI(title="chthonios eval", lifespan=lifespan)

    @app.exception_handler(Unusable)
    def unusable(request: Request, e: Unusable):      # Chthonios passes a verb's reply body on for a 400, and not for a 500
        return JSONResponse({"error": str(e), "faults": e.faults}, status_code=400)

    @app.post("/events")
    async def events(request: Request):
        found = targets(await request.body(), request.headers)
        h = request.headers
        for t in found:
            log.info("event %s %s %s/%s -> rescore %s", h.get("x-chth-iac-event-verb"), h.get("x-chth-iac-event-kind"),
                     h.get("x-chth-iac-event-namespace"), h.get("x-chth-iac-event-name"), ref_key(t))
            debouncer.add(t, check_delay if t["kind"] == "Namespace" else None)
        return {"targets": len(found)}

    @app.post("/rescore")
    def rescore(namespace: str):
        faults: list[dict] = []
        rescored = rescorer.rescore_namespace(namespace, faults)
        return {"namespace": namespace, "rescored": rescored, **({"faults": faults} if faults else {})}

    @app.get("/similar")
    def find_similar(namespace: str, statement: str):
        target = {"namespace": namespace, "apiVersion": CTX_API, "kind": "Statement", "name": statement}
        return {"statement": target, "candidates": similar.find(target) if similar else []}

    @app.post("/verbs")
    def verbs(request: Request):
        """The Statement kind's similar and rescore verbs, forwarded by the eval deployment's Route."""
        h = request.headers
        v, ns, name = h.get("x-chth-iac-event-verb"), h.get("x-chth-iac-event-namespace"), h.get("x-chth-iac-event-name")
        if not ns:
            return JSONResponse({"error": "no x-chth-iac-event-namespace header"}, status_code=400)
        if v == "similar":
            if not name:
                return JSONResponse({"error": "no x-chth-iac-event-name header"}, status_code=400)
            return find_similar(ns, name)
        if v == "rescore":
            return rescore(ns)
        return JSONResponse({"error": f"unknown verb {v}"}, status_code=400)

    @app.get("/health")
    def health():
        return {"status": "ok", "method": rescorer.method_label, "pending": debouncer.pending()}

    return app


def build() -> FastAPI:
    logging.basicConfig(level=os.environ.get("EVAL_LOG_LEVEL", "INFO"))
    client = Chthonios(os.environ.get("CHTHONIOS_BASE", "http://localhost:8080/iac"))
    rescorer = Rescorer(client, Method.default())
    debouncer = Debouncer(float(os.environ.get("EVAL_DEBOUNCE_SECONDS", "2")), rescorer.rescore)

    def on_start():
        debouncer.start()
        rescorer.ensure_method()  # retried at each rescore until it lands (chthonios may not be ready yet)

    return create_app(rescorer, debouncer, on_start, Similar(client),
                      check_delay=float(os.environ.get("EVAL_CHECK_DEBOUNCE_SECONDS", "30")))

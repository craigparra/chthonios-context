"""The eval service: POST /events (from the Route eval/evidence-events), POST /rescore, GET /health.

Run with: uvicorn eval_service.app:build --factory --host 0.0.0.0 --port 8000
Environment: CHTHONIOS_BASE (default http://localhost:8080/iac), EVAL_DEBOUNCE_SECONDS (default 2)."""

from __future__ import annotations

import logging
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request

from .client import Chthonios
from .events import targets
from .model import Method
from .rescore import Rescorer
from .worker import Debouncer

log = logging.getLogger("eval")


def create_app(rescorer, debouncer: Debouncer, on_start=None) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app):
        if on_start:
            on_start()
        yield
        debouncer.stop()
        debouncer.flush()

    app = FastAPI(title="chthonios eval", lifespan=lifespan)

    @app.post("/events")
    async def events(request: Request):
        found = targets(await request.body(), request.headers)
        for t in found:
            debouncer.add(t)
        return {"targets": len(found)}

    @app.post("/rescore")
    def rescore(namespace: str):
        return {"namespace": namespace, "rescored": rescorer.rescore_namespace(namespace)}

    @app.get("/health")
    def health():
        return {"status": "ok", "method": rescorer.method_label, "pending": debouncer.pending()}

    return app


def build() -> FastAPI:
    logging.basicConfig(level=os.environ.get("EVAL_LOG_LEVEL", "INFO"))
    rescorer = Rescorer(Chthonios(os.environ.get("CHTHONIOS_BASE", "http://localhost:8080/iac")), Method.default())
    debouncer = Debouncer(float(os.environ.get("EVAL_DEBOUNCE_SECONDS", "2")), rescorer.rescore)

    def on_start():
        debouncer.start()
        try:
            rescorer.publish_method()
        except Exception:
            log.exception("couldn't publish the method resource; assessments will still reference it")

    return create_app(rescorer, debouncer, on_start)

"""Resource events from the Routes eval/evidence-topic and evidence-forward: which targets an event asks to rescore."""

from __future__ import annotations

import json
from collections.abc import Mapping
from typing import Any

from .refs import CTX_API, is_eval_link, is_ref

# chthonios publishes an event for reads too (list, get). Only writes change evidence; reacting to reads would
# loop, since rescoring lists the very links it reads.
WRITES = frozenset({"create", "update", "patch", "delete"})


def _find_statement(body: Any, depth: int = 0) -> dict | None:
    if depth > 4 or not isinstance(body, dict):
        return None
    if body.get("kind") == "Statement" and body.get("apiVersion", CTX_API) == CTX_API and isinstance(body.get("spec"), dict):
        return body
    for v in body.values():
        found = _find_statement(v, depth + 1)
        if found:
            return found
    return None


def targets(body: Any, headers: Mapping[str, str] | None = None) -> list[dict]:
    """The reference this event's eval link points at (a Statement or an Evidence), or [] for any other event.
    The body may be the Statement, a wrapper holding it, or either as JSON text. Events for reads are ignored."""
    verb = (headers or {}).get("x-chth-iac-event-verb")
    if verb and verb.lower() not in WRITES:
        return []
    if isinstance(body, (bytes, bytearray)):
        body = body.decode("utf-8", "replace")
    if isinstance(body, str):
        try:
            body = json.loads(body)
        except ValueError:
            return []
    st = _find_statement(body)
    if not st or not is_eval_link(st["spec"].get("predicate")):
        return []
    obj = st["spec"].get("object")
    if not is_ref(obj) or obj["kind"] not in ("Statement", "Evidence"):
        return []
    if not obj.get("namespace"):
        obj = {"namespace": st.get("metadata", {}).get("namespace"), **obj}
    return [obj]

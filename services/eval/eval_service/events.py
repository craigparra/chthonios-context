"""Resource events from the Routes eval/evidence-topic and evidence-forward: which targets an event asks to rescore."""

from __future__ import annotations

import json
from collections.abc import Mapping
from typing import Any

from .refs import CLAIM, CTX_API, EV_API, STATUS, is_eval_link, is_ref, ref

# chthonios publishes an event for reads too (list, get). Only writes change what is scored; reacting to reads would
# loop, since rescoring lists the very links it reads.
WRITES = frozenset({"create", "update", "patch", "delete"})


def _find(body: Any, api: str, kind: str, depth: int = 0) -> dict | None:
    if depth > 4 or not isinstance(body, dict):
        return None
    if body.get("kind") == kind and body.get("apiVersion", api) == api and isinstance(body.get("spec"), dict):
        return body
    for v in body.values():
        found = _find(v, api, kind, depth + 1)
        if found:
            return found
    return None


def _verdict_namespace(body: Any, headers: Mapping[str, str]) -> str | None:
    """The namespace of the Verdict an event is about. A delete may tell it only in the headers, which count only for a write."""
    found = _find(body, EV_API, "Verdict")
    if found:
        meta = found.get("metadata")
        return meta.get("namespace") if isinstance(meta, dict) else None
    if ((headers.get("x-chth-iac-event-verb") or "").lower() in WRITES and headers.get("x-chth-iac-event-kind") == "Verdict"
            and headers.get("x-chth-iac-event-api-version") == EV_API):
        return headers.get("x-chth-iac-event-namespace")
    return None


def _is_status(predicate: Any) -> bool:
    return is_ref(predicate) and (predicate.get("namespace"), predicate["name"]) == (STATUS["namespace"], STATUS["name"])


def _claim_namespace(st: dict) -> str | None:
    """The namespace of a Statement with a claim. None for a status, because eval writes those, and the server merges
    annotations, so one that was loaded with a claim keeps it."""
    meta = st.get("metadata")
    if _is_status(st["spec"].get("predicate")) or not isinstance(meta, dict):
        return None
    annotations = meta.get("annotations")
    claim = annotations.get(CLAIM) if isinstance(annotations, dict) else None
    return meta.get("namespace") if claim and isinstance(claim, str) else None


def targets(body: Any, headers: Mapping[str, str] | None = None) -> list[dict]:
    """The reference this event's eval link points at (a Statement or an Evidence), the Namespace of its Verdict or of its
    Statement with a claim, or [] for any other event. An eval link that has a claim gives only what it points at. The body
    may be the resource, a wrapper holding it, or either as JSON text. Events for reads are ignored."""
    headers = headers or {}
    verb = headers.get("x-chth-iac-event-verb")
    if verb and verb.lower() not in WRITES:
        return []
    if isinstance(body, (bytes, bytearray)):
        body = body.decode("utf-8", "replace")
    if isinstance(body, str):
        try:
            body = json.loads(body)
        except ValueError:
            body = None
    ns, st = _verdict_namespace(body, headers), _find(body, CTX_API, "Statement")
    is_link = bool(st and is_eval_link(st["spec"].get("predicate")))
    if st and not ns and not is_link:
        ns = _claim_namespace(st)
    if ns:
        return [ref("iac.chthonios.org/v1", None, "Namespace", ns)]
    if not is_link:
        return []
    obj = st["spec"].get("object")
    if not is_ref(obj) or obj["kind"] not in ("Statement", "Evidence"):
        return []
    if not obj.get("namespace"):
        obj = {"namespace": st.get("metadata", {}).get("namespace"), **obj}
    return [obj]

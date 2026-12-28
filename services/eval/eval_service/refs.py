"""chthonios references and the ones eval uses."""

from __future__ import annotations

from contextlib import contextmanager

CTX_API = "context.chthonios.org/v1"
EV_API = "eval.chthonios.org/v1"
SKOS_API = "skos.chthonios.org/v1"
OWL_API = "owl.chthonios.org/v1"
RDF_API = "rdf.chthonios.org/v1"


def ref(api: str, ns: str | None, kind: str, name: str) -> dict:
    r = {"apiVersion": api, "kind": kind, "name": name}
    if ns is not None:
        r = {"namespace": ns, **r}
    return r


SUPPORTS = ref(OWL_API, "eval", "ObjectProperty", "supports")
REFUTES = ref(OWL_API, "eval", "ObjectProperty", "refutes")
COMPETES = ref(OWL_API, "eval", "SymmetricProperty", "competesWith")
DISJOINT = ref(RDF_API, "owl", "Property", "disjointWith")
RDF_TYPE = ref(RDF_API, "rdf", "Property", "type")
STATUS = ref(OWL_API, "context", "ObjectProperty", "status")
CLAIM = "context.chthonios.org/claim"
DECIDED = {("context", "accepted"), ("context", "published")}  # statuses only a person sets
LINKS = {"supports": SUPPORTS, "refutes": REFUTES}


def ref_key(r: dict) -> str:
    """The index key chthonios stores for a reference: "[apiVersion/]namespace/kind/name"."""
    return (r["apiVersion"] + "/" if r.get("apiVersion") else "") + (r.get("namespace") or "") + "/" + r["kind"] + "/" + r["name"]


def of(doc: dict) -> dict:
    """The reference to a resource document."""
    return ref(doc["apiVersion"], doc["metadata"].get("namespace"), doc["kind"], doc["metadata"]["name"])


def is_ref(v) -> bool:
    return isinstance(v, dict) and "kind" in v and "name" in v


def gate_ref(gate: str) -> dict:
    return ref(SKOS_API, "eval", "Concept", gate)


def is_eval_link(predicate) -> str | None:
    """'supports' or 'refutes' when the predicate is an eval link, else None."""
    if is_ref(predicate) and predicate.get("namespace") == "eval" and predicate["name"] in LINKS:
        return predicate["name"]
    return None


def is_status(predicate) -> bool:
    if is_ref(predicate):
        return (predicate.get("namespace"), predicate["name"]) == (STATUS["namespace"], STATUS["name"])
    return predicate == ref_key(STATUS)


def is_support(doc: dict) -> bool:
    """A status or an evidence link, which is about a Statement rather than part of a claim."""
    p = doc["spec"].get("predicate")
    return bool(is_eval_link(p)) or is_status(p)


def literal(v):
    """A literal's value, whether given bare or as {value, datatype|language}."""
    return v.get("value") if isinstance(v, dict) and "value" in v else v


# What an error is about

# What reading a resource's own data raises when the data is wrong. A reply that isn't Chthonios's raises none of these.
DATA_ERRORS = (ValueError, KeyError, TypeError)


class Unusable(Exception):
    """A rescore can't go on, because what is wrong affects every Statement. `faults` names what is wrong."""

    def __init__(self, message: str, *faults: dict):
        super().__init__(message)
        self.faults = list(faults)


class Unreadable(Exception):
    """One resource's own data can't be read."""

    def __init__(self, kind: str, name: str, reason: str):
        super().__init__(f"{kind} {name} can't be read. {reason}")
        self.kind, self.name, self.reason = kind, name, reason


@contextmanager
def reading(kind: str, name: str):
    """Names the resource whose data is being read, when it is wrong."""
    try:
        yield
    except (*DATA_ERRORS, AttributeError) as e:
        raise Unreadable(kind, name, f"{type(e).__name__}: {e}") from e


@contextmanager
def shared(kind: str, ns: str | None, name: str):
    """As `reading`, for a resource that every rescore rests on."""
    try:
        yield
    except (*DATA_ERRORS, AttributeError) as e:
        reason = f"{type(e).__name__}: {e}"
        raise Unusable(f"{kind} {ns}/{name} can't be read. {reason}", {"kind": kind, "name": name, "reason": reason}) from e

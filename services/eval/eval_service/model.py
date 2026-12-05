"""The data the scorer works on, independent of chthonios. Nodes are keyed by strings: a Statement's or an
Evidence's index key ("apiVersion/namespace/kind/name")."""

from __future__ import annotations

import json
from dataclasses import asdict, dataclass, field
from typing import Literal

FIDELITY_BASES = frozenset({"corpus-verbatim", "corpus-inferred", "heuristic-basis", "human"})
VERACITY_BASES = frozenset({"authenticated", "model", "web", "human"})


@dataclass(frozen=True)
class Evidence:
    name: str                       # the node key
    basis: str                      # a Basis concept name: corpus-verbatim, ..., human
    strength: float = 1.0
    source_key: str | None = None   # eval:sourceKey, else dcterms:source
    heuristic: str | None = None    # eval:cites, by name


@dataclass(frozen=True)
class Heuristic:
    name: str
    weight: float
    mode: str                       # advisory | constraint
    unless: list[str] = field(default_factory=list)
    priority: int = 50


@dataclass(frozen=True)
class Link:
    evidence: str                   # the Evidence node key
    target: str                     # the Statement or Evidence node key
    kind: Literal["supports", "refutes"]


@dataclass(frozen=True)
class Method:
    name: str
    version: str
    bases: dict[str, float]
    max_depth: int
    accept_score: float
    accept_margin: float
    escalate_score: float
    escalate_dependents: int

    @staticmethod
    def default() -> "Method":
        return Method(name="default", version="1.3.0",
                      bases={"corpus-verbatim": 0.9, "corpus-inferred": 0.6, "heuristic-basis": 0.5,
                             "model": 0.4, "web": 0.6, "authenticated": 0.75, "human": 0.95},
                      max_depth=5, accept_score=0.85, accept_margin=0.2, escalate_score=0.5, escalate_dependents=3)

    def parameters_json(self) -> str:
        p = asdict(self)
        del p["name"], p["version"]
        return json.dumps(p, sort_keys=True)

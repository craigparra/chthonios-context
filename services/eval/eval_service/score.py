"""The default method: evidence to cogency, deterministically (docs/superpowers/specs/2026-12-04-eval-design.md).

prior(e) = base(basis) x strength, where a heuristic's base is its weight
cred(e)  = (prior + (1 - prior) x S(e)) x (1 - R(e))          evidence about evidence, to max_depth
S(n), R(n) = noisy-OR over independent sources of the best credibility in each source
score(T) = S(T) x (1 - R(T)); fidelity and veracity over subsets of bases of the evidence about T
"""

from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass
from math import prod

from .model import FIDELITY_BASES, VERACITY_BASES, Evidence, Heuristic, Link, Method


@dataclass(frozen=True)
class Result:
    score: float
    fidelity: float
    veracity: float
    support_sources: int
    refute_sources: int
    depth: int


@dataclass(frozen=True)
class _Agg:
    value: float
    sources: int
    depth: int


class _Scorer:
    def __init__(self, evidence: dict[str, Evidence], links: list[Link], heuristics: dict[str, Heuristic], method: Method):
        self.evidence, self.heuristics, self.method = evidence, heuristics, method
        self.about: dict[str, list[Link]] = defaultdict(list)
        for link in links:
            if link.evidence in evidence:
                self.about[link.target].append(link)

    def prior(self, e: Evidence) -> float:
        h = self.heuristics.get(e.heuristic) if e.heuristic else None
        base = h.weight if (e.basis == "heuristic-basis" and h) else self.method.bases.get(e.basis, 0.0)
        return base * min(max(e.strength, 0.0), 1.0)

    def source(self, e: Evidence) -> str:
        if e.source_key:
            return "source:" + e.source_key
        if e.basis == "model":
            return "model"
        if e.heuristic:
            return "heuristic:" + e.heuristic
        return "evidence:" + e.name

    def counted(self, node: str, kind: str, visiting: frozenset[str], bases: frozenset[str] | None) -> list[Evidence]:
        links = self.about.get(node, [])
        cited = {self.evidence[l.evidence].heuristic for l in links} - {None}
        out = []
        for link in links:
            e = self.evidence[link.evidence]
            if link.kind != kind or e.name in visiting or (bases is not None and e.basis not in bases):
                continue
            h = self.heuristics.get(e.heuristic) if e.heuristic else None
            if h and cited & set(h.unless):
                continue
            out.append(e)
        return out

    def cred(self, e: Evidence, visiting: frozenset[str], depth: int) -> tuple[float, int]:
        p = self.prior(e)
        if depth >= self.method.max_depth:
            return p, 0
        inner = visiting | {e.name}
        s, r = self.agg(e.name, "supports", inner, depth + 1, None), self.agg(e.name, "refutes", inner, depth + 1, None)
        return (p + (1 - p) * s.value) * (1 - r.value), max(s.depth, r.depth)

    def agg(self, node: str, kind: str, visiting: frozenset[str], depth: int, bases: frozenset[str] | None) -> _Agg:
        best: dict[str, float] = {}
        deepest = 0
        veto = False
        for e in self.counted(node, kind, visiting, bases):
            c, d = self.cred(e, visiting, depth)
            deepest = max(deepest, 1 + d)
            key = self.source(e)
            best[key] = max(best.get(key, 0.0), c)
            h = self.heuristics.get(e.heuristic) if e.heuristic else None
            if kind == "refutes" and h and h.mode == "constraint" and c > 0:
                veto = True
        value = 1.0 if veto else 1 - prod(1 - g for g in best.values())
        return _Agg(value, len(best), deepest)

    def node(self, node: str, bases: frozenset[str] | None) -> tuple[float, _Agg, _Agg]:
        s = self.agg(node, "supports", frozenset(), 0, bases)
        r = self.agg(node, "refutes", frozenset(), 0, bases)
        return s.value * (1 - r.value), s, r


def score_node(node: str, evidence: dict[str, Evidence], links: list[Link], heuristics: dict[str, Heuristic], method: Method) -> Result:
    sc = _Scorer(evidence, links, heuristics, method)
    score, s, r = sc.node(node, None)
    fidelity = sc.node(node, FIDELITY_BASES)[0]
    veracity = sc.node(node, VERACITY_BASES)[0]
    return Result(score=score, fidelity=fidelity, veracity=veracity,
                  support_sources=s.sources, refute_sources=r.sources, depth=max(s.depth, r.depth))


def margins(scores: dict[str, float], competitors: dict[str, set[str]]) -> dict[str, float]:
    out = {}
    for key, value in scores.items():
        rivals = [scores[c] for c in competitors.get(key, ()) if c in scores and c != key]
        out[key] = value - max(rivals) if rivals else value
    return out


def gate(score: float, margin: float, dependents: int, method: Method) -> str:
    if score >= method.accept_score and margin >= method.accept_margin:
        return "auto-accepted"
    if score >= method.escalate_score and dependents >= method.escalate_dependents:
        return "escalated"
    return "insufficient"

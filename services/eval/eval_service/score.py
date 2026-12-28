"""The default method: evidence to cogency, deterministically (docs/superpowers/specs/2026-12-04-eval-design.md).

Credibility carries its sources (1.2.0). Each piece of evidence e contributes, per independent source:
  its own source:              base(e)                     (a heuristic's base is its weight)
  each source that supports e: that source's value in e's supporters (the best per source)
all scaled by strength(e) x (1 - R(e)), so confirming a claim never raises how much it bears on its target.
S(n), R(n) = noisy-OR over sources of the best value each source reaches n with, directly or through evidence.
A source reaching n by several paths counts once, so how evidence is linked doesn't change the score.
With one path this equals cred(e) = (base + (1 - base) x S(e)) x (1 - R(e)) x strength(e).
score(T) = S(T) x (1 - R(T)). Fidelity and veracity are the same sum over only the sources whose own basis is about
the text, or about the world, wherever they are in a chain (2.0.0). With no such source they are None: not checked.
"""

from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass
from math import prod

from .checks import NEVER, Check
from .model import FIDELITY_BASES, VERACITY_BASES, Evidence, Heuristic, Link, Method


@dataclass(frozen=True)
class Result:
    score: float
    fidelity: float | None
    veracity: float | None
    support_sources: int
    refute_sources: int
    depth: int


@dataclass(frozen=True)
class _Agg:
    value: float
    sources: int
    depth: int
    by_source: dict[str, float]


class _Scorer:
    def __init__(self, evidence: dict[str, Evidence], links: list[Link], heuristics: dict[str, Heuristic], method: Method):
        self.evidence, self.heuristics, self.method = evidence, heuristics, method
        self.about: dict[str, list[Link]] = defaultdict(list)
        for link in links:
            if link.evidence in evidence:
                self.about[link.target].append(link)

    def base(self, e: Evidence) -> float:
        h = self.heuristics.get(e.heuristic) if e.heuristic else None
        return h.weight if (e.basis == "heuristic-basis" and h) else self.method.bases.get(e.basis, 0.0)

    @staticmethod
    def strength(e: Evidence) -> float:
        return min(max(e.strength, 0.0), 1.0)

    def source(self, e: Evidence) -> str:
        if e.source_key:
            return "source:" + e.source_key
        if e.basis == "model":
            return "model"
        if e.heuristic:
            return "heuristic:" + e.heuristic
        return "evidence:" + e.name

    def counted(self, node: str, kind: str, visiting: frozenset[str]) -> list[Evidence]:
        links = self.about.get(node, [])
        cited = {self.evidence[l.evidence].heuristic for l in links} - {None}
        out = []
        for link in links:
            e = self.evidence[link.evidence]
            if link.kind != kind or e.name in visiting:
                continue
            h = self.heuristics.get(e.heuristic) if e.heuristic else None
            if h and cited & set(h.unless):
                continue
            out.append(e)
        return out

    def cred(self, e: Evidence, visiting: frozenset[str], depth: int, bases: frozenset[str] | None) -> tuple[dict[str, float], int]:
        """What e contributes to its target, per independent source."""
        own = {self.source(e): self.base(e)} if bases is None or e.basis in bases else {}
        refuted, d = 0.0, 0
        if depth < self.method.max_depth:
            inner = visiting | {e.name}
            s = self.agg(e.name, "supports", inner, depth + 1, bases)
            r = self.agg(e.name, "refutes", inner, depth + 1, bases)
            for key, v in s.by_source.items():
                own[key] = max(own.get(key, 0.0), v)
            refuted, d = r.value, max(s.depth, r.depth)
        scale = self.strength(e) * (1 - refuted)
        return {key: v * scale for key, v in own.items()}, d

    def agg(self, node: str, kind: str, visiting: frozenset[str], depth: int, bases: frozenset[str] | None) -> _Agg:
        best: dict[str, float] = {}
        deepest = 0
        veto = False
        for e in self.counted(node, kind, visiting):
            c, d = self.cred(e, visiting, depth, bases)
            deepest = max(deepest, 1 + d)
            for key, v in c.items():
                best[key] = max(best.get(key, 0.0), v)
            h = self.heuristics.get(e.heuristic) if e.heuristic else None
            if kind == "refutes" and h and h.mode == "constraint" and any(v > 0 for v in c.values()):
                veto = True
        value = 1.0 if veto else 1 - prod(1 - g for g in best.values())
        return _Agg(value, len(best), deepest, best)

    def node(self, node: str, bases: frozenset[str] | None) -> tuple[float, _Agg, _Agg]:
        s = self.agg(node, "supports", frozenset(), 0, bases)
        r = self.agg(node, "refutes", frozenset(), 0, bases)
        return s.value * (1 - r.value), s, r


def score_node(node: str, evidence: dict[str, Evidence], links: list[Link], heuristics: dict[str, Heuristic], method: Method) -> Result:
    sc = _Scorer(evidence, links, heuristics, method)
    score, s, r = sc.node(node, None)

    def over(bases: frozenset[str]) -> float | None:
        value, up, down = sc.node(node, bases)
        return value if up.sources or down.sources else None

    return Result(score=score, fidelity=over(FIDELITY_BASES), veracity=over(VERACITY_BASES),
                  support_sources=s.sources, refute_sources=r.sources, depth=max(s.depth, r.depth))


def margins(scores: dict[str, float], competitors: dict[str, set[str]]) -> dict[str, float]:
    out = {}
    for key, value in scores.items():
        rivals = [scores[c] for c in competitors.get(key, ()) if c in scores and c != key]
        out[key] = value - max(rivals) if rivals else value
    return out


def gate(score: float, fidelity: float | None, margin: float, dependents: int, method: Method) -> str:
    """Accepted means faithful to the source, so only fidelity earns it."""
    if fidelity is not None and fidelity >= method.accept_score and margin >= method.accept_margin:
        return "auto-accepted"
    if score >= method.escalate_score and dependents >= method.escalate_dependents:
        return "escalated"
    return "insufficient"


def final_gate(evidence: str, check: Check | None, had: bool, read: bool = True) -> str:
    """The gate once the claim's check has its say: the evidence's gate, or insufficient. A claim that nobody checked, or whose
    check can't be read, keeps an acceptance it `had` and gets no new one."""
    if read and (check is None or check.passed):
        return evidence
    unchecked = not read or check.state == NEVER
    return "auto-accepted" if unchecked and had and evidence == "auto-accepted" else "insufficient"

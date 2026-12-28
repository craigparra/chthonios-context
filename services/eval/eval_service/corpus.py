"""The corpus a namespace's Statements are made from: its current version, its access and the text of its sources."""

from __future__ import annotations

import hashlib
import json
from collections import Counter
from dataclasses import dataclass
from typing import TYPE_CHECKING
from urllib.parse import unquote

from .refs import EV_API, is_ref, literal, of, ref_key, shared

if TYPE_CHECKING:
    from .checks import Checks

LEDGER = "chthonios-ledger/1"
STATES = ("captured", "claimed", "skipped", "gap", "unexamined")


def _refs(value) -> list[dict]:
    return [v for v in (value if isinstance(value, list) else [value]) if is_ref(v)]


def squash(text: str) -> str:
    """Text as quotations are compared: case and runs of white space don't matter."""
    return " ".join(text.split()).casefold()


@dataclass(frozen=True)
class Source:
    member: dict                # the reference to the corpus member
    file: str | None            # the document's name on the server, when it holds one
    data: bytes | None          # None when the server has no document to read
    text: str | None            # squashed; None when the document isn't text


@dataclass(frozen=True)
class Corpus:
    current: dict | None        # the resource, when the namespace has exactly one current corpus version
    closed: bool
    sources: tuple[Source, ...] # every version's, because evidence may quote an earlier one
    members: frozenset[str]     # the keys of the current version's members

    def unreadable(self) -> list[str]:
        return sorted({s.member["name"] for s in self.sources if s.text is None})

    def quotes(self, quote: str | None) -> bool | None:
        """Whether a source holds the quotation. None when that can't be told, because a source can't be read."""
        wanted = squash(quote or "")
        if not wanted:
            return False
        if any(s.text and wanted in s.text for s in self.sources):
            return True
        return None if self.unreadable() or not self.sources else False


def _file(ns: str | None, member: dict) -> str | None:
    """The member's document in its own namespace, from bibo:uri. Eval never reads an address elsewhere."""
    uri = literal(member.get("spec", {}).get("bibo", {}).get("uri"))
    if not isinstance(uri, str) or not uri.startswith("/") or "/documents/" not in uri:
        return None
    at, _, name = unquote(uri.split("/documents/", 1)[1]).partition("/")
    return name if at == ns and name and not {"", ".", ".."} & set(name.split("/")) else None


def load(client, ns: str | None) -> Corpus | None:
    docs = client.list(EV_API, ns, "Corpus") if ns else []
    if not docs:
        return None
    earlier = set()
    for d in docs:
        with shared("Corpus", ns, d["metadata"]["name"]):
            earlier |= {ref_key(r) for r in _refs(d["spec"].get("dcterms", {}).get("isVersionOf"))
                        + _refs(d["spec"].get("prov", {}).get("wasRevisionOf"))}
    current = [d for d in docs if ref_key(of(d)) not in earlier]
    sources, closed, seen, members = [], False, set(), set()
    for d in sorted(docs, key=lambda d: d["metadata"]["name"]):
        with shared("Corpus", ns, d["metadata"]["name"]):
            parts = [{"namespace": ns, **p} if not p.get("namespace") else p
                     for p in _refs(d["spec"].get("dcterms", {}).get("hasPart"))]
            keys = [ref_key(p) for p in parts]
        for part, key in zip(parts, keys):
            if d in current:
                members.add(key)
            if key in seen:
                continue
            seen.add(key)
            member = client.get(part["apiVersion"], part["namespace"], part["kind"], part["name"]) or {}
            with shared(part["kind"], part["namespace"], part["name"]):
                access = member.get("spec", {}).get("dcterms", {}).get("accessRights")
                closed = closed or any(a["name"] == "closed" for a in _refs(access))
                file = _file(part["namespace"], member)
            data = client.document(part["namespace"], file) if file else None
            try:
                text = squash(data.decode("utf-8-sig")) if data is not None else None
            except UnicodeDecodeError:
                text = None
            sources.append(Source(part, file, data, text))
    return Corpus(current[0] if len(current) == 1 else None, closed, tuple(sources), frozenset(members))


def ledger_file(source: Source) -> str | None:
    """The name of the ledger for exactly this version of a source. None when the source can't be read."""
    return None if source.data is None else f"{source.file}.{hashlib.sha256(source.data).hexdigest()[:8]}.ledger.json"


def ledger(client, source: Source) -> list[dict] | str:
    """The units in the ledger for exactly this version of a source, or what is wrong."""
    name = source.member["name"]
    if source.data is None:
        return f"{name} can't be read"
    digest = hashlib.sha256(source.data).hexdigest()
    data = client.document(source.member["namespace"], ledger_file(source))
    if data is None:
        return f"{name} has no ledger for its current version"
    try:
        doc = json.loads(data)
        units = doc["units"]
        known = doc["format"] == LEDGER and doc["source"]["sha256"] == digest
        if known and units and all(u["state"] in (*STATES, "structure") and u["id"] and len(u["lines"]) == 2 for u in units):
            return units
    except (ValueError, KeyError, TypeError):
        pass
    return f"{name} has a ledger that can't be used"


def _share(part: int, whole: int) -> float | None:
    return round(part / whole, 6) if whole else None


def assess(client, corpus: Corpus, checks: Checks, ns: str, accepted: dict, stamp: dict,
           computed_by: dict, faulty: frozenset[str] = frozenset()) -> tuple[list[dict], list[str]]:
    """The CorpusAssessment and its CorpusGaps, and the names of earlier gaps that are closed. A claimed unit that passed its
    check counts as captured. `faulty` names, in lower case, the Statements that couldn't be stored or read: whatever an
    earlier record says of them, they aren't counted as accepted."""
    this, name = of(corpus.current), corpus.current["metadata"]["name"]
    sources = [s for s in corpus.sources if ref_key(s.member) in corpus.members]
    read = [(s, checks.units.get(s.member["name"]) or ledger(client, s)) for s in sources]
    problems = [r for _, r in read if isinstance(r, str)] or ([] if sources else [f"{name} has no members"])
    if checks.unread:
        problems = ["the checks couldn't be read"]
    assessments = client.list(EV_API, ns, "Assessment")
    held = [a["metadata"]["name"].lower().removesuffix("-assessment")
            for a in assessments if a["spec"]["eval"].get("gate") == accepted]
    left = sum(n in faulty for n in held)
    figures = {"statementsAssessed": len(assessments), "statementsAccepted": len(held) - left}
    gaps = []
    if problems:
        figures["agentChecks"], said = "not-run", "No figures: " + ". ".join(problems)
    else:
        n, unchecked = Counter(), 0
        for s, units in read:
            for u in units:
                check = checks.complete.get((s.member["name"], u["id"])) if u["state"] == "claimed" else None
                n["captured" if check and check.passed else u["state"]] += 1
                unchecked += u["state"] == "unexamined" or (u["state"] == "claimed" and not (check and check.current))
        faithful = checks.faithful.values()
        unjudged = sum(not c.current for c in faithful)
        scope = n["captured"] + n["claimed"] + n["gap"] + n["unexamined"]
        begun = n["captured"] or any(c.current for c in (*faithful, *checks.complete.values()))
        ran = "not-run" if not begun else "partial" if unchecked or unjudged else "complete"
        figures |= {f"units{s.capitalize()}": n[s] for s in STATES} | {
            "accountedFor": _share(n["captured"] + n["claimed"], scope), "skipRate": _share(n["skipped"], scope + n["skipped"]),
            "completeness": _share(n["captured"], scope) if ran != "not-run" else None, "agentChecks": ran,
            "claimsChecked": len(faithful) - unjudged, "claimsFaithful": sum(c.passed for c in faithful),
            "gatesHeldBack": sum("evidenceGate" in a["spec"]["eval"] for a in assessments)}
        said = "" if ran == "complete" else "Completeness is unknown: the independent checks have not run" \
            if ran == "not-run" else f"{unchecked} units and {unjudged} claims have not been checked"
        gaps = [{"apiVersion": EV_API, "kind": "CorpusGap",
                 "metadata": {"name": f"{name}-gap-{s.member['name']}-{u['id']}", "namespace": ns},
                 "spec": {"eval": {"againstCorpus": this, "gapIn": s.member, "unit": u["id"], "lines": f"{u['lines'][0]}-{u['lines'][1]}"},
                          "rdfs": {"comment": {"value": u.get("reason") or "No reason given", "language": "en"}}}}
                for s, units in read for u in units if u["state"] == "gap"]
    if left:
        note = f"{left} {'Statement is' if left == 1 else 'Statements are'} left out of the accepted, " \
               "because this rescore couldn't store or read what eval records of " + ("it" if left == 1 else "them")
        said = f"{said}. {note}" if said else note
    kept = {g["metadata"]["name"].lower() for g in gaps}
    # Without figures, nothing shows that an earlier gap is closed.
    closed = [] if problems else [g["metadata"]["name"] for g in client.list(EV_API, ns, "CorpusGap")
                                  if g["spec"]["eval"].get("againstCorpus") == this and g["metadata"]["name"].lower() not in kept]
    return [{"apiVersion": EV_API, "kind": "CorpusAssessment", "metadata": {"name": f"{name}-assessment", "namespace": ns},
             "spec": {"eval": {"againstCorpus": this, **{k: v for k, v in figures.items() if v is not None}, "computedBy": computed_by},
                      "prov": stamp, **({"rdfs": {"comment": {"value": said, "language": "en"}}} if said else {})}}, *gaps], closed

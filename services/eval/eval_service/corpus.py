"""The corpus a namespace's Statements are made from: its current version, its access and the text of its sources."""

from __future__ import annotations

import hashlib
import json
from collections import Counter
from dataclasses import dataclass
from urllib.parse import unquote

from .refs import EV_API, is_ref, literal, of, ref_key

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
    earlier = {ref_key(r) for d in docs for r in _refs(d["spec"].get("dcterms", {}).get("isVersionOf"))
               + _refs(d["spec"].get("prov", {}).get("wasRevisionOf"))}
    current = [d for d in docs if ref_key(of(d)) not in earlier]
    sources, closed, seen, members = [], False, set(), set()
    for d in sorted(docs, key=lambda d: d["metadata"]["name"]):
        for part in _refs(d["spec"].get("dcterms", {}).get("hasPart")):
            part = {"namespace": ns, **part} if not part.get("namespace") else part
            if d in current:
                members.add(ref_key(part))
            if ref_key(part) in seen:
                continue
            seen.add(ref_key(part))
            member = client.get(part["apiVersion"], part["namespace"], part["kind"], part["name"]) or {}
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


def _ledger(client, source: Source) -> list[dict] | str:
    """The units in the ledger for exactly this version of a source, or what is wrong."""
    name = source.member["name"]
    if source.data is None:
        return f"{name} can't be read"
    digest = hashlib.sha256(source.data).hexdigest()
    data = client.document(source.member["namespace"], f"{source.file}.{digest[:8]}.ledger.json")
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


def assess(client, corpus: Corpus, ns: str, accepted: dict, stamp: dict, computed_by: dict) -> tuple[list[dict], list[str]]:
    """The CorpusAssessment and its CorpusGaps, and the names of earlier gaps that are closed."""
    this, name = of(corpus.current), corpus.current["metadata"]["name"]
    sources = [s for s in corpus.sources if ref_key(s.member) in corpus.members]
    read = [(s, _ledger(client, s)) for s in sources]
    problems = [r for _, r in read if isinstance(r, str)] or ([] if sources else [f"{name} has no members"])
    assessments = client.list(EV_API, ns, "Assessment")
    figures = {"statementsAssessed": len(assessments),
               "statementsAccepted": sum(a["spec"]["eval"].get("gate") == accepted for a in assessments)}
    gaps = []
    if problems:
        figures["agentChecks"], said = "not-run", "No figures: " + ". ".join(problems)
    else:
        n = Counter(u["state"] for _, units in read for u in units)
        scope = n["captured"] + n["claimed"] + n["gap"] + n["unexamined"]
        checks = "not-run" if not n["captured"] else "partial" if n["claimed"] or n["unexamined"] else "complete"
        figures |= {f"units{s.capitalize()}": n[s] for s in STATES} | {
            "accountedFor": _share(n["captured"] + n["claimed"], scope), "skipRate": _share(n["skipped"], scope + n["skipped"]),
            "completeness": _share(n["captured"], scope) if checks != "not-run" else None, "agentChecks": checks}
        said = "" if checks == "complete" else "Completeness is unknown: the independent checks have not run" \
            if checks == "not-run" else "Some units have not been checked"
        gaps = [{"apiVersion": EV_API, "kind": "CorpusGap",
                 "metadata": {"name": f"{name}-gap-{s.member['name']}-{u['id']}", "namespace": ns},
                 "spec": {"eval": {"againstCorpus": this, "gapIn": s.member, "unit": u["id"], "lines": f"{u['lines'][0]}-{u['lines'][1]}"},
                          "rdfs": {"comment": {"value": u.get("reason") or "No reason given", "language": "en"}}}}
                for s, units in read for u in units if u["state"] == "gap"]
    kept = {g["metadata"]["name"].lower() for g in gaps}
    # Without figures, nothing shows that an earlier gap is closed.
    closed = [] if problems else [g["metadata"]["name"] for g in client.list(EV_API, ns, "CorpusGap")
                                  if g["spec"]["eval"].get("againstCorpus") == this and g["metadata"]["name"].lower() not in kept]
    return [{"apiVersion": EV_API, "kind": "CorpusAssessment", "metadata": {"name": f"{name}-assessment", "namespace": ns},
             "spec": {"eval": {"againstCorpus": this, **{k: v for k, v in figures.items() if v is not None}, "computedBy": computed_by},
                      "prov": stamp, **({"rdfs": {"comment": {"value": said, "language": "en"}}} if said else {})}}, *gaps], closed

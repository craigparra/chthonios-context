"""The corpus a namespace's Statements are made from: its current version, its access and the text of its sources."""

from __future__ import annotations

from dataclasses import dataclass
from urllib.parse import unquote

from .refs import EV_API, is_ref, literal, of, ref_key


def _refs(value) -> list[dict]:
    return [v for v in (value if isinstance(value, list) else [value]) if is_ref(v)]


def squash(text: str) -> str:
    """Text as quotations are compared: case and runs of white space don't matter."""
    return " ".join(text.split()).casefold()


@dataclass(frozen=True)
class Source:
    name: str                   # the member's name
    file: str | None            # the document's name on the server, when it holds one
    data: bytes | None          # None when the server has no document to read
    text: str | None            # squashed; None when the document isn't text


@dataclass(frozen=True)
class Corpus:
    current: dict | None        # the resource, when the namespace has exactly one current corpus version
    closed: bool
    sources: tuple[Source, ...] # every version's, because evidence may quote an earlier one
    members: frozenset[str]     # the names of the current version's members

    def unreadable(self) -> list[str]:
        return sorted({s.name for s in self.sources if s.text is None})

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
                members.add(part["name"])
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
            sources.append(Source(part["name"], file, data, text))
    return Corpus(current[0] if len(current) == 1 else None, closed, tuple(sources), frozenset(members))

"""What the stored Verdicts of a corpus check say of each claim and unit, and whether they are still current.

Eval only reads Verdicts. The rules for a current one are those of `src/checks/` in chthonios-context-agents, which
writes the text a judge sees and decides what to judge again."""

from __future__ import annotations

import hashlib
import json
import re
from collections.abc import Callable
from dataclasses import dataclass
from functools import cache

import httpx

from .corpus import Corpus, ledger
from .refs import CLAIM, CTX_API, EV_API, is_ref, literal, ref_key

SOURCE = "context.chthonios.org/source"
REVISION = "iac.chthonios.org/revision"
PASSED, FAILED, STALE, NEVER = "passed", "failed", "stale", "never"
WORST_FIRST = (FAILED, STALE, NEVER, PASSED)
PASSING = {"faithful": "entailed", "complete": "complete"}


def passages(units: list[dict], text: str, focus: list[dict], claims: set[str]) -> str | None:
    """What a judge is shown before the first claim: the section, the units judged and their context. None when a unit
    has no range, because its words can't be told."""
    if not all(u.get("range") for u in units):
        return None

    def start(u: dict) -> int:
        return u["range"][0]

    def cut(u: dict) -> str:
        return text[u["range"][0]:u["range"][1]]

    ids, parents = {u["id"] for u in focus}, {u["parent"] for u in focus if u.get("parent")}
    context = [u for u in units if u["id"] not in ids and (u["id"] in parents or claims & set(u.get("citedBy") or ()))]
    focus = sorted(focus, key=start)
    headings = [u for u in units if u.get("kind") == "heading" and start(u) < start(focus[0])]
    lines = ["Section: " + (re.sub(r"^#+\s*", "", cut(headings[-1])) if headings else "(none)")]
    for label, shown in (("Unit", focus), ("Context", sorted(context, key=start))):
        lines += [f"{label} {u['id']}, lines {u['lines'][0]}-{u['lines'][1]}: {cut(u)}" for u in shown]
    return "\n".join(lines) + "\n"


def _judgement(verdict: dict) -> dict:
    return (verdict.get("spec") or {}).get("eval") or {}


def is_current(verdict: dict, digest: str, statements: list[dict], shown: str | None) -> bool:
    """Whether the source, the Statements of the claims it judged and the passages its judge saw are unchanged."""
    e = _judgement(verdict)
    if e.get("sourceDigest") != digest:
        return False
    if seen := e.get("judgedText"):
        # It isn't split at its first claim, because a source line may look like the start of one.
        if shown is None or not (seen == shown or seen.startswith(shown + "Claim ")):
            return False
    try:
        judged = json.loads(e["revisions"])
        judged = sorted((str(r["name"]), str(r["revision"])) for r in judged) if isinstance(judged, list) else None
    except (ValueError, KeyError, TypeError):
        return False
    return judged == sorted((s["metadata"]["name"], str(_annotations(s).get(REVISION))) for s in statements)


@dataclass(frozen=True)
class Check:
    state: str                  # PASSED, FAILED, STALE or NEVER
    why: str                    # "" when passed; otherwise one plain clause for a comment

    @property
    def passed(self) -> bool:
        return self.state == PASSED

    @property
    def current(self) -> bool:
        """Whether a current Verdict answers it, whatever the answer."""
        return self.state in (PASSED, FAILED)


def _never(item: str) -> Check:
    return Check(NEVER, f"{item} has not been checked")


def _annotations(doc: dict) -> dict:
    return doc["metadata"].get("annotations") or {}


def _made_from(doc: dict) -> tuple[str, str] | None:
    """The claim and the source that a Statement's annotations give. One that isn't a string is no annotation."""
    claim, source = _annotations(doc).get(CLAIM), _annotations(doc).get(SOURCE)
    return (claim, source) if isinstance(claim, str) and isinstance(source, str) else None


def _is_type(doc: dict) -> bool:
    p = doc["spec"].get("predicate")
    return is_ref(p) and (p.get("namespace"), p["name"]) == ("rdf", "type")


@dataclass(frozen=True)
class Checks:
    faithful: dict[tuple[str, str], Check]  # (member name, claim id): each claim in a usable ledger with a Statement that isn't a type
    complete: dict[tuple[str, str], Check]  # (member name, unit id): each unit in the state "claimed"
    units: dict[str, list[dict]]            # by member name, for the members with a usable ledger
    owner: Callable[[str], str | None]      # the name of the member that a source annotation belongs to
    unread: bool = False                    # reading them failed, so they say nothing
    lost: frozenset[str] = frozenset()      # the members with a Verdict but no usable ledger, so their checks can't be read

    def is_lost(self, doc: dict) -> bool:
        """Whether a Statement's claim belongs to a member whose checks can't be read. A type isn't checked."""
        made_from = _made_from(doc) if self.lost else None
        return made_from is not None and not _is_type(doc) and self.owner(made_from[1]) in self.lost

    def of(self, doc: dict) -> Check | None:
        """The whole claim's check, for a Statement: the worst of the claim's own and its units'. None if no ledger
        has its claim, or if it is a type, which isn't checked."""
        made_from = _made_from(doc)
        if made_from is None or _is_type(doc) or not self.units:
            return None
        claim, member = made_from[0], self.owner(made_from[1])
        units = [u for u in self.units.get(member, ()) if claim in (u.get("claims") or ())]
        if not units:
            return None
        own = self.faithful.get((member, claim)) or _never(f"claim {claim}")
        found = [own]
        for u in units:
            if u["state"] == "claimed":
                found.append(self.complete[member, u["id"]])
            elif u["state"] not in ("captured", "structure") and own.state != NEVER:
                # A structure unit is only context, which no check judges. A claim nobody checked keeps its acceptance.
                found.append(Check(FAILED, f"unit {u['id']} is a {u['state']}"))
        return min(found, key=lambda c: WORST_FIRST.index(c.state))


UNREAD = Checks({}, {}, {}, lambda source: None, unread=True)


def _owner(client, members: list[dict]) -> Callable[[str], str | None]:
    """Finds the member a source annotation names, or that the resource it names is part of."""
    @cache
    def owner(source: str) -> str | None:
        parts = source.split("/")
        if len(parts) != 5 or not all(parts):
            return None
        group, version, ns, kind, name = parts
        for m in members:
            if (m["namespace"].lower(), m["kind"], m["name"].lower()) == (ns.lower(), kind, name.lower()):
                return m["name"]
        try:
            part = client.get(f"{group}/{version}", ns, kind, name) or {}
        except httpx.HTTPStatusError as e:
            if e.response.status_code != 400:
                raise
            return None     # the annotation is no key, or its kind isn't installed
        whole = ((part.get("spec") or {}).get("dcterms") or {}).get("isPartOf")
        whole = next((w for w in (whole if isinstance(whole, list) else [whole]) if is_ref(w)), None)
        return next((m["name"] for m in members if whole
                     and (m["kind"], m["name"].lower()) == (whole["kind"], whole["name"].lower())), None)
    return owner


def _judged(verdicts: dict[str, dict], members: set[str]) -> set[str]:
    """The members that a Verdict is about, by its name. One member's name can begin another's, so the longest that fits counts."""
    found = set()
    for name in verdicts:
        fits = [m for m in members for question in PASSING if name.startswith(f"{question}-{m}-".lower())]
        found |= {max(fits, key=len)} if fits else set()
    return found


def load(client, corpus: Corpus, ns: str) -> Checks:
    """The checks of the corpus's current version. Statements are listed only when there is a Verdict to compare."""
    sources = [s for s in corpus.sources if ref_key(s.member) in corpus.members] if corpus.current else []
    owner = _owner(client, [s.member for s in sources])
    usable = [(s, units) for s in sources if s.text is not None and not isinstance(units := ledger(client, s), str)]
    verdicts = {v["metadata"]["name"].lower(): v for v in client.list(EV_API, ns, "Verdict")} if sources else {}
    made: dict[tuple[str, str], list[dict]] = {}     # the Statements of each claim, by member name and claim id
    for st in client.list(CTX_API, ns, "Statement") if verdicts and usable else []:
        if (made_from := _made_from(st)) and (member := owner(made_from[1])):
            made.setdefault((member, made_from[0]), []).append(st)

    faithful, complete = {}, {}
    for s, units in usable:
        member, digest, text = s.member["name"], hashlib.sha256(s.data).hexdigest(), s.data.decode("utf-8-sig")

        def check(question: str, item: str, id: str, focus: list[dict], claims: set[str]) -> Check:
            verdict = verdicts.get(f"{question}-{member}-{id}".lower())
            if verdict is None:
                return _never(item)
            statements = [st for c in claims for st in made.get((member, c), ())]
            if not is_current(verdict, digest, statements, passages(units, text, focus, claims)):
                return Check(STALE, f"{item} has changed since its check")
            answer = literal(_judgement(verdict).get("answer"))
            return Check(PASSED, "") if answer == PASSING[question] else Check(FAILED, f"{item} was found {answer}")

        for claim in dict.fromkeys(c for u in units for c in u.get("claims") or ()):
            if not all(_is_type(st) for st in made.get((member, claim), ())):
                focus = [u for u in units if claim in (u.get("claims") or ())]
                faithful[member, claim] = check("faithful", f"claim {claim}", claim, focus, {claim})
        for u in units:
            if u["state"] == "claimed":
                claims = {*(u.get("claims") or ()), *(u.get("citedBy") or ())}
                complete[member, u["id"]] = check("complete", f"unit {u['id']}", u["id"], [u], claims)
    units = {s.member["name"]: units for s, units in usable}
    # Earlier members are named too, so that a Verdict on one isn't taken for a member whose name begins the same.
    lost = _judged(verdicts, {s.member["name"] for s in corpus.sources}) & {s.member["name"] for s in sources} - set(units)
    return Checks(faithful, complete, units, owner, lost=frozenset(lost))

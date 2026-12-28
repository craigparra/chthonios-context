"""Rescoring: read a target's evidence from chthonios, score it with the method, and write its Assessment and gate.

Every rescore reads stored state, so events that repeat or arrive out of order are harmless.

A resource that Chthonios refuses to store for its content, or whose own data eval can't read, stops no other: it is
named as a fault. Whatever else fails stops the rescore. Eval keeps no Assessment, and no status of its own, for a
Statement that is gone."""

from __future__ import annotations

import logging
import threading
import time
from contextlib import contextmanager
from dataclasses import replace
from datetime import datetime, timezone

import httpx

from . import corpus as corpora
from .checks import NEVER, SOURCE, UNREAD, Check, Checks, load as load_checks, whole_of
from .model import Evidence, Heuristic, Link, Method
from .refs import (CLAIM, COMPETES, CTX_API, DATA_ERRORS, DECIDED, DISJOINT, EV_API, LINKS, RDF_TYPE, STATUS, Unreadable,
                   Unusable, gate_ref, is_eval_link, is_ref, is_status, is_support, literal, of, reading, ref, ref_key, shared)
from .score import final_gate, gate, margins, score_node

log = logging.getLogger("eval")

HEURISTICS_TTL, COMPETITION_TTL, CLASSES_TTL, CORPUS_TTL = 60.0, 300.0, 300.0, 10.0
UNREADABLE, NOT_FOUND = "the checks couldn't be read", "its check can't be found"
CLASS_APIS = ("owl.chthonios.org/v1", "rdfs.chthonios.org/v1")
TYPE_KEY, STATUS_KEY = ref_key(RDF_TYPE), ref_key(STATUS)
# The statuses of a reply to a write that are about the content of what was written.
REFUSED = frozenset({400, 413, 422})


def _pred_key(p) -> str | None:
    return ref_key(p) if is_ref(p) else p


def _class_key(c) -> str | None:
    """A class's identity, "namespace/name", from a reference or a CURIE."""
    if is_ref(c) and c.get("namespace"):
        return f"{c['namespace']}/{c['name']}".lower()
    if isinstance(c, str) and ":" in c and "/" not in c:
        p, n = c.split(":", 1)
        return f"{p}/{n}".lower()
    return None


def _annotation(doc: dict, key: str):
    notes = doc["metadata"].get("annotations")
    return notes.get(key) if isinstance(notes, dict) else None


def _claim_id(doc: dict) -> str | None:
    return _annotation(doc, CLAIM)


def _check_readable(doc: dict) -> None:
    """Raises when the Statement's own data can't be read."""
    with reading("Statement", doc["metadata"]["name"]):
        if not isinstance(doc["metadata"].get("annotations") or {}, dict):
            raise TypeError("its annotations aren't a map")
        for value in doc["spec"].values():
            if is_ref(value):
                ref_key(value)


def _is_checked(doc: dict) -> bool:
    """Whether a check can hold the Statement back: it has a claim and isn't a type."""
    return isinstance(_claim_id(doc), str) and _pred_key(doc["spec"].get("predicate")) != TYPE_KEY


def _source(doc: dict) -> str | None:
    source = _annotation(doc, SOURCE)
    return source if isinstance(source, str) else None


class Rescorer:
    def __init__(self, client, method: Method, now=lambda: datetime.now(timezone.utc)):
        self.client, self.method, self.now = client, method, now
        self._heuristics: tuple[float, dict[str, Heuristic]] | None = None
        self._competition: tuple[float, set[frozenset[str]]] | None = None
        self._parents: tuple[float, dict[str, list]] = (time.monotonic(), {})
        self._corpora: dict[str | None, tuple[float, corpora.Corpus | None]] = {}
        self._checks: dict[str | None, Checks | None] = {}  # dropped with the corpus, whose text they rest on
        self._loaded: set[str | None] = set()               # the namespaces whose corpus was loaded in this rescore
        self._method_published = False
        self._stored: dict[str, dict] = {}  # the Assessments as they were before this rescore
        self._graphs: dict[str, list[dict]] | None = None  # held only while a namespace is rescored
        self._reset()
        self._lock = threading.RLock()  # one rescore at a time, because they share what is held above

    def _reset(self) -> None:
        """Forgets what the last rescore found."""
        self._stored, self._loaded = {}, set()
        self._faults: list[dict] = []       # what couldn't be stored or read
        self._faulty: set[str] = set()      # the keys of the Statements held back by a fault
        self._scored: set[str] = set()      # the keys of the Statements whose Assessment is stored
        self._refusal: str | None = None    # why an Assessment was refused
        self._withdrawals: list[dict] = []  # the Statements with no record, whose acceptance by eval is to be withdrawn

    @property
    def method_label(self) -> str:
        return f"{self.method.name} {self.method.version}"

    # Reference data, cached

    def heuristics(self) -> dict[str, Heuristic]:
        if self._heuristics and time.monotonic() - self._heuristics[0] < HEURISTICS_TTL:
            return self._heuristics[1]
        out = {}
        for d in self.client.list(EV_API, "eval", "Heuristic"):
            with shared("Heuristic", "eval", d["metadata"]["name"]):
                e = d.get("spec", {}).get("eval", {})
                unless = e.get("unless") or []
                unless = [u["name"] for u in (unless if isinstance(unless, list) else [unless]) if is_ref(u)]
                mode = e.get("heuristicMode")
                out[d["metadata"]["name"]] = Heuristic(
                    name=d["metadata"]["name"], weight=float(literal(e.get("weight", self.method.bases["heuristic-basis"]))),
                    mode=mode["name"] if is_ref(mode) else "advisory", unless=unless, priority=int(literal(e.get("priority", 50))))
        self._heuristics = (time.monotonic(), out)
        return out

    def competition(self) -> set[frozenset[str]]:
        if self._competition and time.monotonic() - self._competition[0] < COMPETITION_TTL:
            return self._competition[1]
        pairs = set()
        for pred in (DISJOINT, COMPETES):
            for st in self.client.statements(None, predicate=ref_key(pred)):
                with shared("Statement", st["metadata"].get("namespace"), st["metadata"]["name"]):
                    s, o = st["spec"].get("subject"), st["spec"].get("object")
                    if is_ref(s) and is_ref(o):
                        pairs.add(frozenset({ref_key(s), ref_key(o)}))
        self._competition = (time.monotonic(), pairs)
        return pairs

    def _class_parents(self, c) -> list:
        """The rdfs:subClassOf values of a class, from its resource."""
        stamp, cache = self._parents
        if time.monotonic() - stamp >= CLASSES_TTL:
            cache = {}
            self._parents = (time.monotonic(), cache)
        key = _class_key(c)
        if key is None:
            return []
        if key not in cache:
            ns, name = key.split("/", 1)
            apis = [c["apiVersion"]] if is_ref(c) and c.get("apiVersion") else list(CLASS_APIS)
            kinds = [c["kind"]] if is_ref(c) else ["Class"]
            doc = next((d for a in apis for k in kinds if (d := self.client.get(a, ns, k, name))), None)
            with shared("Class", ns, name):
                sup = (doc or {}).get("spec", {}).get("rdfs", {}).get("subClassOf") or []
            cache[key] = sup if isinstance(sup, list) else [sup]
        return cache[key]

    def superclasses(self, c, max_depth: int = 10) -> set[str]:
        """The keys of every class c is a subclass of, transitively (not c itself)."""
        out, frontier = set(), [(c, 0)]
        while frontier:
            node, depth = frontier.pop()
            if depth >= max_depth:
                continue
            for p in self._class_parents(node):
                k = _class_key(p)
                if k and k not in out:
                    out.add(k)
                    frontier.append((p, depth + 1))
        return out

    def corpus(self, ns: str | None) -> corpora.Corpus | None:
        held = self._corpora.get(ns)
        if held is None or (self._graphs is None and time.monotonic() - held[0] >= CORPUS_TTL):
            self._drop(ns)
            self._loaded.add(ns)
            held = self._corpora[ns] = (time.monotonic(), corpora.load(self.client, ns))
        return held[1]

    def _drop(self, ns: str | None) -> None:
        self._corpora.pop(ns, None)
        self._checks.pop(ns, None)

    def checks(self, ns: str | None, c: corpora.Corpus | None) -> Checks | None:
        """What the stored Verdicts say of `c`, the namespace's corpus as the caller read it, held as the corpus is. A
        read that fails for them stops no rescore: it gives UNREAD, which is held too, and by which nothing new is accepted."""
        if ns not in self._checks:
            began = time.monotonic()
            try:
                found = load_checks(self.client, c, ns) if c else None
            except Exception:
                log.warning("couldn't read the checks of %s", ns, exc_info=True)
                found = UNREAD
            self._checks[ns] = found
            if ns in self._corpora:     # a load can be slow, so its time doesn't count
                stamp, held = self._corpora[ns]
                self._corpora[ns] = (stamp + time.monotonic() - began, held)
        return self._checks[ns]

    @staticmethod
    def _check(found: Checks | None, doc: dict) -> tuple[Check | None, str]:
        """The check of a Statement's claim, and why it couldn't be read, if it couldn't."""
        if found is None:
            return None, ""
        if found.unread:
            return None, UNREADABLE
        try:
            return (None, NOT_FOUND) if found.is_lost(doc) else (found.of(doc), "")
        except Exception:
            log.warning("couldn't read the check of %s", ref_key(of(doc)), exc_info=True)
            return None, UNREADABLE

    def _before(self, doc: dict) -> dict:
        """What the Assessment stored before this rescore says of the Statement. A rescore can score a Statement twice, so the first
        answer is kept."""
        key = ref_key(of(doc))
        if key not in self._stored:
            a = self.client.get(EV_API, doc["metadata"].get("namespace"), "Assessment", f"{doc['metadata']['name']}-assessment")
            self._stored[key] = a["spec"]["eval"] if a else {}
        return self._stored[key]

    def _was_accepted(self, doc: dict) -> bool:
        return self._before(doc).get("gate") == gate_ref("auto-accepted")

    # Entry points

    def rescore(self, target: dict) -> list[dict]:
        """Rescore a Statement, or, for an Evidence, every Statement it bears on (through chains). A Namespace is rescored
        whole, and gives []."""
        with self._lock:
            if target.get("kind") == "Namespace":
                self.rescore_namespace(target["name"])
                return []
            self._reset()
            self.ensure_method()
            with self._naming_what_stops_it():
                if target.get("kind") == "Evidence":
                    docs, done = [], set()
                    for st in self._statements_under(target):
                        if ref_key(st) not in done:
                            docs += self._rescore_one(st, done)
                else:
                    docs = self._rescore_one(target, set())
                return docs + self._withdraw()

    def rescore_namespace(self, ns: str, faults: list | None = None) -> int:
        """How many Statements it scored and stored. `faults` is given what couldn't be stored or read."""
        with self._lock:
            self.ensure_method()
            self._graphs = {}
            self._competition = None    # a Statement's write can start this rescore, and can say that classes compete
            self._corpora, self._checks = {}, {}
            self._reset()
            try:
                with self._naming_what_stops_it():
                    self._rescore_links(ns)
                    self._sweep(ns)     # before the corpus is counted, and whether or not an Assessment could be stored
                    self._withdraw()
                    self._assess_corpus(ns)
                return len(self._scored - self._faulty)
            finally:
                self._graphs = None
                if faults is not None:
                    faults += self._faults

    # What can't be stored or read

    @contextmanager
    def _naming_what_stops_it(self):
        """Gives an Unusable the faults found before it too."""
        try:
            yield
        except Unusable as e:
            e.faults = self._faults + e.faults
            raise

    def _fault(self, kind: str, ns: str | None, name: str, reason: str, statement: str | None = None) -> None:
        """Names a resource at fault. `statement` is the Statement it holds back, when that is another resource."""
        log.warning("%s %s/%s: %s", kind, ns, name, reason)
        held = name if kind == "Statement" else statement
        if held:
            self._faulty.add(ref_key(ref(CTX_API, ns, "Statement", held)))
        self._faults.append({"kind": kind, "name": name, "reason": reason, **({"statement": statement} if statement else {})})

    def _failed(self, kind: str, ns: str | None, name: str, e: Exception) -> None:
        """Names the resource whose data `e` is about, or raises `e`."""
        log.debug("the fault of %s %s/%s", kind, ns, name, exc_info=e)
        if isinstance(e, Unreadable):
            other = (e.kind, e.name) != (kind, name)
            self._fault(e.kind, ns, e.name, e.reason, name if other and kind == "Statement" else None)
        elif isinstance(e, DATA_ERRORS):
            self._fault(kind, ns, name, f"{type(e).__name__}: {e}")
        else:
            raise e

    def _store(self, docs: list[dict]) -> list[tuple[dict, str]]:
        """Applies the resources, and returns those that Chthonios refuses for their content, each with why. A refusal
        stops the rest of a request, so then each goes by itself."""
        try:
            self.client.apply(docs)
            return []
        except httpx.HTTPStatusError as e:
            if e.response.status_code not in REFUSED:
                raise
            if len(docs) == 1:
                return [(docs[0], f"Chthonios answered {e.response.status_code}: {e.response.text[:500]}")]
        return [refused for d in docs for refused in self._store([d])]

    def _withdraw(self) -> list[dict]:
        """Withdraws eval's acceptance of what has no record, once the rescore is known to have stored some: when every
        Assessment is refused, what is wrong isn't one Statement, and no status changes. Returns what it wrote."""
        if self._refusal and not self._scored:
            raise Unusable(f"Chthonios refused every Assessment. {self._refusal}")
        pending, self._withdrawals = self._withdrawals, []
        written = []
        for doc in pending:
            st = self._set_status(doc, "insufficient", withdrawing=True)
            if not st:
                continue
            ns, its = doc["metadata"].get("namespace"), doc["metadata"]["name"]
            if self._statement(ns, its) is None:
                self._forget(ns, its)
            else:
                written.append(st)
        return written

    def _set_status(self, doc: dict, g: str, withdrawing: bool = False) -> dict | None:
        """Writes the gate as the Statement's status, and returns what it wrote. The status is read just before, so that
        one that a person has set stays. A withdrawal changes only a status that is eval's."""
        existing = self._current_status(doc)
        if withdrawing and not self._eval_gate(existing):
            return None
        st = self._status(doc, g, existing)
        if st is None:
            return None
        for _, reason in self._store([st]):
            self._fault("Statement", doc["metadata"].get("namespace"), doc["metadata"]["name"],
                        f"its status can't be stored. {reason}")
            return None
        return st

    # What a Statement that is gone leaves

    def _statement(self, ns: str | None, name: str) -> dict | None:
        """The Statement, or None when two reads agree that it is gone. Eval deletes on the strength of this."""
        return self.client.get(CTX_API, ns, "Statement", name) or self.client.get(CTX_API, ns, "Statement", name)

    @staticmethod
    def _eval_gate(status: dict | None) -> str | None:
        """The gate that a status holds, when it is one of eval's. A person's status, or a loaded one, is none."""
        o = status["spec"].get("object") if status else None
        return o["name"] if is_ref(o) and o.get("namespace") == "eval" else None

    def _left_by(self, status: dict, ns: str) -> str | None:
        """The name of the Statement that a status of eval's is about, when eval wrote it under its own name."""
        about = status["spec"].get("subject")
        if not (is_status(status["spec"].get("predicate")) and self._eval_gate(status) and is_ref(about)
                and about["kind"] == "Statement" and (about.get("namespace") or ns) == ns
                and status["metadata"]["name"].lower() == f"{about['name']}-status".lower()):
            return None
        return about["name"]

    def _forget(self, ns: str | None, name: str) -> None:
        """Deletes what eval wrote of a Statement that is gone, and nothing else."""
        self.client.delete(EV_API, ns, "Assessment", f"{name}-assessment")
        status = self.client.get(CTX_API, ns, "Statement", f"{name}-status")
        if status and self._left_by(status, ns):
            self.client.delete(CTX_API, ns, "Statement", status["metadata"]["name"])

    def _sweep(self, ns: str) -> None:
        """Forgets the Statements that are gone, whenever and however they went."""
        statements = self.client.list(CTX_API, ns, "Statement")
        there = {d["metadata"]["name"].lower() for d in statements}
        named = [about for d in statements if (about := self._left_by(d, ns))]
        for a in self.client.list(EV_API, ns, "Assessment"):
            about = a["spec"].get("eval", {}).get("assesses")
            if is_ref(about) and about["kind"] == "Statement" and (about.get("namespace") or ns) == ns:
                named.append(about["name"])
        for name in {n.lower(): n for n in named if n.lower() not in there}.values():
            try:
                if self._statement(ns, name) is None:     # a list read in pages can miss one
                    self._forget(ns, name)
            except Exception as e:
                self._failed("Statement", ns, name, e)

    def _assess_corpus(self, ns: str) -> None:
        c = self.corpus(ns)
        if c is None:
            return
        if c.current is None:
            log.warning("%s has several current corpora, so none is assessed", ns)
            return
        checks = self.checks(ns, c)
        faulty = frozenset(key.rsplit("/", 1)[1].lower() for key in self._faulty if key.split("/")[-3] == ns)
        try:
            docs, closed = corpora.assess(self.client, c, checks, ns, gate_ref("auto-accepted"), self._stamp(),
                                          self._computed_by(), faulty)
            for d, reason in self._store(docs):
                self._fault(d["kind"], ns, d["metadata"]["name"], reason)
            for name in closed:
                self.client.delete(EV_API, ns, "CorpusGap", name)
        except DATA_ERRORS as e:
            self._failed("Corpus", ns, c.current["metadata"]["name"], e)

    def _stamp(self) -> dict:
        return {"generatedAtTime": {"value": self.now().isoformat(timespec="seconds"), "datatype": "xsd:dateTime"}}

    def _computed_by(self) -> dict:
        return ref(EV_API, "eval", "Method", self.method.name)

    def _rescore_links(self, ns: str) -> None:
        done: set[str] = set()
        for pred in LINKS.values():
            for link in self.client.statements(ns, predicate=ref_key(pred)):
                obj = link["spec"].get("object")
                if is_ref(obj) and ref_key(obj) not in done:
                    obj = {"namespace": ns, **obj} if not obj.get("namespace") else obj
                    if obj["kind"] == "Evidence":
                        for st in self._statements_under(obj):
                            if ref_key(st) not in done:
                                self._rescore_one(st, done)
                    else:
                        self._rescore_one(obj, done)

    def _rescore_one(self, target: dict, done: set[str]) -> list[dict]:
        """`_rescore_statement`, where a fault of one Statement is named and stops nothing else."""
        try:
            return self._rescore_statement(target, done)
        except Exception as e:
            done.add(ref_key(target))
            self._failed("Statement", target.get("namespace"), target["name"], e)
            return []

    def ensure_method(self) -> None:
        """Publish the method resource every Assessment's computedBy names, once it can be: the service may start
        before chthonios is up or has the eval kinds, so a failure is logged and retried at the next rescore."""
        if self._method_published:
            return
        try:
            self.publish_method()
        except Exception:
            log.warning("couldn't publish the method resource yet; retrying at the next rescore", exc_info=True)

    def publish_method(self) -> None:
        self.client.apply([{
            "apiVersion": EV_API, "kind": "Method", "metadata": {"name": self.method.name, "namespace": "eval"},
            "spec": {"eval": {"version": self.method.version, "parameters": self.method.parameters_json()},
                     "rdfs": {"label": {"value": f"eval method {self.method_label}", "language": "en"}}}}])
        self._method_published = True

    # Internals

    def _statements_under(self, evidence: dict) -> list[dict]:
        """The Statements an Evidence bears on, directly or through other evidence."""
        found, seen, frontier = {}, set(), [(evidence, 0)]
        while frontier:
            node, depth = frontier.pop()
            key = ref_key(node)
            if key in seen or depth > self.method.max_depth:
                continue
            seen.add(key)
            for st in self.client.statements(node.get("namespace"), subject=key):
                obj = st["spec"].get("object")
                if not is_eval_link(st["spec"].get("predicate")) or not is_ref(obj):
                    continue
                obj = {"namespace": node.get("namespace"), **obj} if not obj.get("namespace") else obj
                if obj["kind"] == "Evidence":
                    frontier.append((obj, depth + 1))
                else:
                    found[ref_key(obj)] = obj
        return list(found.values())

    def _evidence(self, key: str, doc: dict) -> Evidence:
        e = doc.get("spec", {}).get("eval", {})
        basis, cites = e.get("basedOn"), e.get("cites")
        src = literal(e.get("sourceKey")) or doc.get("spec", {}).get("dcterms", {}).get("source")
        src = ref_key(src) if is_ref(src) else (literal(src) if src else None)
        if src is not None and not isinstance(src, str):
            raise TypeError("its source is neither text nor a reference")
        return Evidence(name=key, basis=basis["name"] if is_ref(basis) else str(literal(basis) or ""),
                        strength=float(literal(e.get("strength", 1.0))), source_key=src,
                        heuristic=cites["name"] if is_ref(cites) else None)

    def _checked(self, key: str, ns: str | None, doc: dict, notes: list[str]) -> Evidence | None:
        """The evidence as its corpus lets it count, with a note of anything that changed or couldn't be checked."""
        e, c, name = self._evidence(key, doc), self.corpus(ns), doc["metadata"]["name"]
        if c is None:
            return e
        if e.basis == "web" and c.closed:
            notes.append(f"Ignored {name} because it is web evidence on a closed corpus")
            return None
        if e.basis == "corpus-verbatim":
            found = c.quotes(literal(doc.get("spec", {}).get("eval", {}).get("quote")))
            if found is None:
                notes.append(f"Quotation in {name} not checked: can't read {', '.join(c.unreadable()) or 'any source'}")
            elif not found:
                notes.append(f"Counted {name} as inferred: its quotation isn't in the corpus")
                return replace(e, basis="corpus-inferred")
        return e

    def _graph(self, node_key: str, ns: str) -> tuple[dict[str, Evidence], list[Link], list[str]]:
        evidence, links, notes, seen, frontier = {}, [], [], set(), [(node_key, ns, 0)]
        while frontier:
            key, at, depth = frontier.pop()
            if key in seen or depth >= self.method.max_depth:
                continue
            seen.add(key)
            for st in self.client.statements(at, object=key):
                kind, subj = is_eval_link(st["spec"].get("predicate")), st["spec"].get("subject")
                if not kind or not is_ref(subj) or subj["kind"] != "Evidence":
                    continue
                ek, ens = ref_key(subj), subj.get("namespace") or at
                links.append(Link(ek, key, kind))
                if ek not in evidence:
                    doc = self.client.get(subj.get("apiVersion", EV_API), ens, "Evidence", subj["name"])
                    with reading("Evidence", subj["name"]):
                        counted = self._checked(ek, ens, doc, notes) if doc else None
                    if counted:
                        evidence[ek] = counted
                        frontier.append((ek, ens, depth + 1))
        return evidence, links, sorted(set(notes))

    @staticmethod
    def _is_type(doc: dict) -> bool:
        s = doc["spec"]
        return _pred_key(s.get("predicate")) == TYPE_KEY and is_ref(s.get("object")) and is_ref(s.get("subject"))

    def _group(self, doc: dict) -> tuple[dict[str, dict], dict[str, set[str]]]:
        """The Statements scored together, and who competes with whom: for a type, every other type of the same
        subject; for anything else, the rest of its claim."""
        key = ref_key(of(doc))
        group = {key: doc}
        if not self._is_type(doc):
            return group | self._claim(doc), {}
        pairs, ns, spec = self.competition(), doc["metadata"].get("namespace"), doc["spec"]
        for sib in self.client.statements(ns, subject=ref_key(spec["subject"]), predicate=TYPE_KEY):
            so = sib["spec"].get("object")
            if is_ref(so) and is_ref(sib["spec"].get("subject")):
                group.setdefault(ref_key(of(sib)), sib)
        classes = {k: ref_key(d["spec"]["object"]) for k, d in group.items()}
        rivals = {k: {o for o in group if o != k and frozenset({classes[k], classes[o]}) in pairs} for k in group}
        return group, rivals

    def _claim(self, doc: dict) -> dict[str, dict]:
        """The Statements of one graph made from the same claim. Types aside: competing types share a claim."""
        ns, graph, claim = doc["metadata"].get("namespace"), doc["spec"].get("context"), _claim_id(doc)
        if not claim or not is_ref(graph):
            return {}
        key = f"{ns} {ref_key(graph)}"
        found = self._graphs.get(key) if self._graphs is not None else None
        if found is None:
            found = self.client.statements(ns, context=ref_key(graph))
            if self._graphs is not None:
                self._graphs[key] = found
        return {ref_key(of(d)): d for d in found if _claim_id(d) == claim and not self._is_type(d) and not is_support(d)}

    def _entailers(self, group: dict[str, dict]) -> dict[str, list[str]]:
        """For each type Statement, the types of the same subject whose class is a subclass of its class."""
        if len(group) < 2 or not all(self._is_type(d) for d in group.values()):
            return {k: [] for k in group}
        cls = {k: d["spec"]["object"] for k, d in group.items()}
        sup = {k: self.superclasses(c) for k, c in cls.items()}
        return {k: sorted(j for j in group if j != k and _class_key(cls[k]) in sup[j]) for k in group}

    def _dependents(self, doc: dict) -> int:
        ns, spec = doc["metadata"].get("namespace"), doc["spec"]
        about = ref_key(spec["subject"]) if self._is_type(doc) else ref_key(of(doc))
        seen = {}
        for st in self.client.statements(ns, subject=about) + self.client.statements(ns, object=about):
            p = st["spec"].get("predicate")
            if is_eval_link(p) or _pred_key(p) in (TYPE_KEY, STATUS_KEY):
                continue
            seen[st["metadata"]["name"]] = st
        return len(seen)

    def _current_status(self, doc: dict) -> dict | None:
        return self.client.get(CTX_API, doc["metadata"].get("namespace"), "Statement", f"{doc['metadata']['name']}-status")

    @staticmethod
    def _decided(status: dict | None) -> bool:
        o = status["spec"].get("object") if status else None
        return is_ref(o) and (o.get("namespace"), o["name"]) in DECIDED

    def _whole_claim(self, gates: dict[str, str], status: dict[str, dict | None]) -> tuple[dict[str, str], list[str]]:
        """The gates of a claim, which is accepted whole, and the Statements that hold it back. Part of a rule can say the opposite
        of the rule ("subcontract" without its "must not")."""
        weak = [k for k, g in gates.items() if g != "auto-accepted" and not self._decided(status[k])]
        return {k: "insufficient" if weak and g == "auto-accepted" else g for k, g in gates.items()}, weak

    def _after_checks(self, group: dict[str, dict], scored: dict[str, str], evidence: dict[str, str], status: dict[str, dict | None],
                      found: Checks | None) -> tuple[dict[str, str], dict[str, str]]:
        """The gates of a claim once the checks have their say, and what an Assessment's comment says of them. `scored` is each
        Statement's own gate, and `evidence` the gate with the rest of its claim."""
        gates, why, said = {}, {}, {}
        sources = {key: _source(d) for key, d in group.items()}
        for key, d in group.items():
            check, unread = self._check(found, d)
            if unread:
                said[key] = f"{unread[0].upper()}{unread[1:]}"
            # By its own gate, because a Statement can be scored twice: what the first time writes over must be read before.
            counts = scored[key] != "insufficient" and _is_checked(d)
            # What was held back stays so without a check. One that names no source never has its own, so it goes with the others.
            if counts and check is None and not unread and (sources[key] or not any(sources.values())) and "evidenceGate" in self._before(d):
                unread = NOT_FOUND
            unchecked = unread or (check is not None and check.state == NEVER)
            had = bool(counts and unchecked and self._was_accepted(d))
            gates[key] = final_gate(evidence[key], check, had, read=not (unread and _is_checked(d)))
            why[key] = check.why if check else unread
        weak = [k for k in group if gates[k] != "auto-accepted" and not self._decided(status[k])]
        members = self._members(sources, found) if weak else {}
        for key in [k for k in group if gates[k] == "auto-accepted"]:
            rest = {why[k] for k in weak if members[key] is None or members[k] == members[key]}
            if rest:
                gates[key], why[key] = "insufficient", " and ".join(sorted(rest))
        return gates, said | {k: f"Held back by the checks: {why[k]}" for k in group if gates[k] != evidence[k]}

    def _members(self, sources: dict[str, str | None], found: Checks | None) -> dict[str, object]:
        """What tells the members of a group's Statements apart, because two members can use one claim id. None for no source."""
        if len(set(sources.values()) - {None}) < 2:
            return dict(sources)
        whole = found.whole if found and not found.unread else whole_of(self.client, [])

        def member(source: str) -> object:
            try:
                return whole(source) or source
            except Exception:
                log.warning("couldn't read %s", source, exc_info=True)
                return source
        return {key: source and member(source) for key, source in sources.items()}

    def _from_held(self, ns: str | None, group: dict[str, dict], gates: dict[str, str]) -> bool:
        """Whether a Statement would be newly accepted by a corpus or checks that were loaded before this rescore."""
        return ns not in self._loaded and any(
            gates[k] == "auto-accepted" and _is_checked(d) and not self._was_accepted(d) for k, d in group.items())

    def _status(self, doc: dict, g: str, existing: dict | None) -> dict | None:
        """The gate as the Statement's status, unless a person set it or it is already this gate."""
        name, ns = doc["metadata"]["name"], doc["metadata"].get("namespace")
        if existing:
            o = existing["spec"].get("object")
            if not is_ref(o):
                return None
            current = (o.get("namespace"), o["name"])
            if current == ("eval", g) or not (current == ("context", "candidate") or current[0] == "eval"):
                return None
        spec = {"subject": of(doc), "predicate": STATUS, "object": gate_ref(g)}
        if doc["spec"].get("context") is not None:
            spec["context"] = doc["spec"]["context"]
        return {"apiVersion": CTX_API, "kind": "Statement", "metadata": {"name": f"{name}-status", "namespace": ns}, "spec": spec}

    def _rescore_statement(self, target: dict, done: set[str]) -> list[dict]:
        ns, name = target.get("namespace"), target["name"]
        doc = self._statement(ns, name)
        if doc is None:
            self._forget(ns, name)
            done.add(ref_key(target))
            return []
        _check_readable(doc)
        group, rivals = self._group(doc)
        heuristics = self.heuristics()
        own, remarks = {}, {}
        for key, d in group.items():
            evidence, links, remarks[key] = self._graph(key, d["metadata"].get("namespace"))
            own[key] = score_node(key, evidence, links, heuristics, self.method)
        # A subtype entails its supertypes (rdfs:subClassOf): a type is at least as justified as any type that entails it.
        entailers, results, notes = self._entailers(group), {}, {}
        for key in group:
            best = max([key] + entailers[key], key=lambda k: own[k].score)
            results[key] = own[best]
            if best != key:
                remarks[key] = remarks[best]
                notes[key] = f"Entailed by {group[best]['metadata']['name']} through rdfs:subClassOf"
        m = margins({k: r.score for k, r in results.items()}, rivals)
        c = self.corpus(ns)
        against = {"againstCorpus": of(c.current)} if c and c.current else {}
        stamp = self._stamp()
        status = {key: self._current_status(d) for key, d in group.items()}
        deps = {key: self._dependents(d) + len(entailers[key]) for key, d in group.items()}
        scored = {key: gate(r.score, r.fidelity, m[key], deps[key], self.method) for key, r in results.items()}
        gates, evidence, said_of_checks = scored, scored, {}
        if not self._is_type(doc):      # types aren't checked, and don't wait for each other
            evidence, weak = self._whole_claim(scored, status)
            for key in [k for k in group if evidence[k] != scored[k]]:
                notes[key] = "Held back with the rest of its claim, because these are not accepted: " \
                             + " ".join(sorted(group[k]["metadata"]["name"] for k in weak))
            gates, said_of_checks = self._after_checks(group, scored, evidence, status, self.checks(ns, c))
            if self._from_held(ns, group, gates):
                self._drop(ns)
                return self._rescore_statement(target, done)
        def assessment(key: str) -> dict:
            d, r, g = group[key], results[key], gates[key]
            measured = {k: round(v, 6) for k, v in (("fidelity", r.fidelity), ("veracity", r.veracity)) if v is not None}
            said = ". ".join(([notes[key]] if key in notes else []) + remarks[key] + ([said_of_checks[key]] if key in said_of_checks else []))
            return {
                "apiVersion": EV_API, "kind": "Assessment",
                "metadata": {"name": f"{d['metadata']['name']}-assessment", "namespace": d["metadata"].get("namespace")},
                "spec": {"eval": {
                    "assesses": of(d), "score": round(r.score, 6), **measured,
                    "margin": round(m[key], 6), "supportSources": r.support_sources,
                    "refuteSources": r.refute_sources, "depth": r.depth, "dependents": deps[key], "gate": gate_ref(g),
                    **({"evidenceGate": gate_ref(evidence[key])} if g != evidence[key] else {}),
                    "computedBy": self._computed_by(), **against},
                    "prov": stamp,
                    **({"rdfs": {"comment": {"value": said, "language": "en"}}} if said else {})}}

        done.update(group)
        assessments = {key: assessment(key) for key in group}
        by_name = {a["metadata"]["name"]: key for key, a in assessments.items()}
        refused = {}
        for a, reason in self._store(list(assessments.values())):
            key = by_name[a["metadata"]["name"]]
            refused[key] = self._refusal = reason
            self._fault("Statement", ns, group[key]["metadata"]["name"], f"its Assessment can't be stored. {reason}")
        self._scored |= {key for key in group if key not in refused}
        # A claim is accepted whole, so it waits for a Statement whose gate can't be recorded.
        unrecorded = [] if self._is_type(doc) else [k for k in refused if not self._decided(status[k])]
        held = [k for k in group if unrecorded and k not in refused and gates[k] == "auto-accepted"]
        for key in held:
            gates, evidence = gates | {key: "insufficient"}, evidence | {key: "insufficient"}
            notes[key] = "Held back with the rest of its claim, because eval can't store an Assessment for: " \
                         + " ".join(sorted(group[k]["metadata"]["name"] for k in unrecorded))
            assessments[key] = assessment(key)
        for a, reason in self._store([assessments[k] for k in held]) if held else []:
            key = by_name[a["metadata"]["name"]]
            refused[key] = reason
            self._fault("Statement", ns, group[key]["metadata"]["name"], f"its Assessment can't be stored. {reason}")
        statuses = []
        for key, d in group.items():
            if key not in refused:
                # What was read before the scoring says whether there may be something to write.
                if self._status(d, gates[key], status[key]) and (st := self._set_status(d, gates[key])):
                    statuses.append(st)
            # Nothing new is accepted without its record, and eval's own earlier gate is withdrawn.
            elif self._eval_gate(status[key]):
                self._withdrawals.append(d)
        docs = [a for key, a in assessments.items() if key not in refused] + statuses
        # A Statement can be deleted while it is scored, so look again after writing.
        gone = set()
        for key, d in group.items():
            at, its = d["metadata"].get("namespace"), d["metadata"]["name"]
            if self._statement(at, its) is None:
                self._forget(at, its)
                self._scored.discard(key)
                gone |= {f"{its}-assessment", f"{its}-status"}
        return [x for x in docs if x["metadata"]["name"] not in gone]

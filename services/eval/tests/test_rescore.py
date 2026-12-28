import hashlib
import json
import threading
from types import SimpleNamespace

import httpx
import pytest

import handbook
from eval_service import rescore as rescoring
from eval_service.client import Chthonios, NotChthonios
from eval_service.events import targets
from eval_service.model import Method
from eval_service.refs import COMPETES, CTX_API, EV_API, REFUTES, RDF_TYPE, STATUS, SUPPORTS, gate_ref
from eval_service.rescore import Rescorer
from fake_client import FakeChthonios
from test_checks import small, small_verdict, unit

NS = "acme"
OWL = "owl.chthonios.org/v1"


def ref(api, ns, kind, name):
    return {"namespace": ns, "apiVersion": api, "kind": kind, "name": name}


def cls(ns, name):
    return ref(OWL, ns, "Class", name)


ALICE = ref("owl.chthonios.org/v1", NS, "Thing", "alice")
GRAPH = ref("prov.chthonios.org/v1", NS, "Entity", "g-people")


def stmt(name, subject, predicate, obj, ns=NS, context=GRAPH):
    spec = {"subject": subject, "predicate": predicate, "object": obj}
    if context:
        spec["context"] = context
    return {"apiVersion": CTX_API, "kind": "Statement", "metadata": {"name": name, "namespace": ns}, "spec": spec}


def evidence(name, basis, source=None, strength=None, cites=None):
    e = {"basedOn": ref(EV_API, "eval", "Basis", basis)}
    if source:
        e["sourceKey"] = source
    if strength is not None:
        e["strength"] = strength
    if cites:
        e["cites"] = ref(EV_API, "eval", "Heuristic", cites)
    return {"apiVersion": EV_API, "kind": "Evidence", "metadata": {"name": name, "namespace": NS}, "spec": {"eval": e}}


def sref(name):
    return ref(CTX_API, NS, "Statement", name)


def eref(name):
    return ref(EV_API, NS, "Evidence", name)


def link(ev, kind, target):
    return stmt(f"{ev}-{kind}-{target['name']}", eref(ev), SUPPORTS if kind == "supports" else REFUTES, target)


def of_kind(docs, kind):
    return [d for d in docs if d["kind"] == kind]


def status_obj(docs, name):
    return next(d["spec"]["object"] for d in docs if d["kind"] == "Statement" and d["metadata"]["name"] == f"{name}-status")


def test_writes_assessment_and_gate():
    fake = FakeChthonios([stmt("t", ALICE, ref("rdf.chthonios.org/v1", "foaf", "Property", "name"), "Alice"),
                          evidence("e1", "corpus-verbatim", source="s3"), link("e1", "supports", sref("t"))])
    docs = Rescorer(fake, Method.default()).rescore(sref("t"))
    (a,) = of_kind(docs, "Assessment")
    assert a["metadata"] == {"name": "t-assessment", "namespace": NS}
    assert a["spec"]["eval"]["score"] == pytest.approx(0.9)
    assert a["spec"]["eval"]["margin"] == pytest.approx(0.9)
    assert a["spec"]["eval"]["assesses"] == sref("t")
    assert a["spec"]["eval"]["computedBy"]["name"] == "default"
    st = next(d for d in docs if d["kind"] == "Statement")
    assert st["metadata"]["name"] == "t-status"
    assert st["spec"]["subject"] == sref("t") and st["spec"]["predicate"] == STATUS
    assert st["spec"]["object"] == ref("skos.chthonios.org/v1", "eval", "Concept", "auto-accepted")
    assert st["spec"]["context"] == GRAPH


def test_human_status_untouched():
    accepted = stmt("t-status", sref("t"), STATUS, ref("skos.chthonios.org/v1", "context", "Concept", "accepted"))
    fake = FakeChthonios([stmt("t", ALICE, "likes", "tea"), accepted])
    docs = Rescorer(fake, Method.default()).rescore(sref("t"))
    assert of_kind(docs, "Assessment")[0]["spec"]["eval"]["score"] == 0
    assert not [d for d in docs if d["kind"] == "Statement"]


def test_candidate_status_replaced_by_gate():
    cand = stmt("t-status", sref("t"), STATUS, ref("skos.chthonios.org/v1", "context", "Concept", "candidate"))
    fake = FakeChthonios([stmt("t", ALICE, "likes", "tea"), cand])
    docs = Rescorer(fake, Method.default()).rescore(sref("t"))
    assert status_obj(docs, "t")["name"] == "insufficient"


def test_unchanged_gate_not_rewritten():
    fake = FakeChthonios([stmt("t", ALICE, "likes", "tea")])
    r = Rescorer(fake, Method.default())
    r.rescore(sref("t"))
    docs = r.rescore(sref("t"))
    assert not [d for d in docs if d["kind"] == "Statement"]


def test_competitors_rescored_together():
    person, individual = cls("foaf", "Person"), cls("vcard", "Individual")
    fake = FakeChthonios([
        stmt("vcard-competes", individual, COMPETES, person, ns="eval", context=None),
        stmt("alice-person", ALICE, RDF_TYPE, person), stmt("alice-individual", ALICE, RDF_TYPE, individual),
        evidence("e1", "corpus-verbatim", source="s3"), link("e1", "supports", sref("alice-person")),
        evidence("e2", "model"), link("e2", "supports", sref("alice-individual"))])
    docs = Rescorer(fake, Method.default()).rescore(sref("alice-person"))
    by = {d["spec"]["eval"]["assesses"]["name"]: d["spec"]["eval"] for d in of_kind(docs, "Assessment")}
    assert set(by) == {"alice-person", "alice-individual"}
    assert by["alice-person"]["margin"] == pytest.approx(0.5)
    assert by["alice-individual"]["margin"] == pytest.approx(-0.5)


def test_disjoint_classes_compete():
    person, org = cls("foaf", "Person"), cls("foaf", "Organization")
    fake = FakeChthonios([
        stmt("Person-owl-disjointWith-foaf-Organization", person, ref("rdf.chthonios.org/v1", "owl", "Property", "disjointWith"), org, ns="foaf", context=None),
        stmt("alice-person", ALICE, RDF_TYPE, person), stmt("alice-org", ALICE, RDF_TYPE, org)])
    docs = Rescorer(fake, Method.default()).rescore(sref("alice-person"))
    assert len(of_kind(docs, "Assessment")) == 2


def test_dependents_counted_for_types():
    person = cls("foaf", "Person")
    name = ref("rdf.chthonios.org/v1", "foaf", "Property", "name")
    fake = FakeChthonios([stmt("alice-person", ALICE, RDF_TYPE, person),
                          stmt("a1", ALICE, name, "Alice"), stmt("a2", ALICE, "worksFor", "acme"),
                          stmt("a3", ref("owl.chthonios.org/v1", NS, "Thing", "bob"), "knows", ALICE),
                          evidence("e1", "corpus-inferred"), link("e1", "supports", sref("alice-person"))])
    docs = Rescorer(fake, Method.default()).rescore(sref("alice-person"))
    a = of_kind(docs, "Assessment")[0]["spec"]["eval"]
    assert a["dependents"] == 3
    assert status_obj(docs, "alice-person")["name"] == "escalated"


def test_deleted_target_removes_assessment():
    fake = FakeChthonios([])
    assert Rescorer(fake, Method.default()).rescore(sref("gone")) == []
    assert fake.deleted == [(EV_API, NS, "Assessment", "gone-assessment")]


def test_evidence_target_walks_up_to_statements():
    fake = FakeChthonios([stmt("t", ALICE, "likes", "tea"),
                          evidence("e1", "web", source="a"), link("e1", "supports", sref("t")),
                          evidence("e2", "web", source="b"), link("e2", "refutes", eref("e1"))])
    docs = Rescorer(fake, Method.default()).rescore(eref("e1"))
    (a,) = of_kind(docs, "Assessment")
    assert a["spec"]["eval"]["assesses"] == sref("t")
    assert a["spec"]["eval"]["score"] == pytest.approx(0.24)
    assert a["spec"]["eval"]["depth"] == 2


def test_evidence_cycle_walk_terminates():
    fake = FakeChthonios([stmt("t", ALICE, "likes", "tea"),
                          evidence("e1", "model"), evidence("e2", "web", source="b"),
                          link("e1", "supports", eref("e2")), link("e2", "supports", eref("e1")), link("e1", "supports", sref("t"))])
    docs = Rescorer(fake, Method.default()).rescore(eref("e2"))
    assert len(of_kind(docs, "Assessment")) == 1


def test_heuristics_loaded_from_eval():
    h = {"apiVersion": EV_API, "kind": "Heuristic", "metadata": {"name": "actor-person", "namespace": "eval"},
         "spec": {"eval": {"weight": 0.7, "priority": 60, "heuristicMode": ref(EV_API, "eval", "Mode", "advisory")}}}
    fake = FakeChthonios([h, stmt("t", ALICE, "likes", "tea"),
                          evidence("e1", "heuristic-basis", cites="actor-person"), link("e1", "supports", sref("t"))])
    docs = Rescorer(fake, Method.default()).rescore(sref("t"))
    assert of_kind(docs, "Assessment")[0]["spec"]["eval"]["score"] == pytest.approx(0.7)


def test_rescore_namespace():
    fake = FakeChthonios([stmt("t", ALICE, "likes", "tea"), stmt("u", ALICE, "likes", "coffee"),
                          evidence("e1", "model"), link("e1", "supports", sref("t")), link("e1", "supports", sref("u"))])
    assert Rescorer(fake, Method.default()).rescore_namespace(NS) == 2


def test_method_published():
    fake = FakeChthonios([])
    Rescorer(fake, Method.default()).publish_method()
    m = fake.get(EV_API, "eval", "Method", "default")
    assert m["spec"]["eval"]["version"] == "3.0.0" and '"max_depth": 5' in m["spec"]["eval"]["parameters"]


# Types entailed through rdfs:subClassOf, and subclass types counted as dependents

W = "writers"
PERSON_C, FW_C, GFW_C = cls("foaf", "Person"), cls(W, "FantasyWriter"), cls(W, "GreatFantasyWriter")


def class_doc(c, *supers):
    return {"apiVersion": OWL, "kind": "Class", "metadata": {"name": c["name"], "namespace": c["namespace"]},
            "spec": {"rdfs": {"subClassOf": list(supers)}}}


def assessments(docs):
    return {d["spec"]["eval"]["assesses"]["name"]: d["spec"]["eval"] for d in of_kind(docs, "Assessment")}


def writer_world(*extra):
    return FakeChthonios([class_doc(FW_C, PERSON_C), class_doc(GFW_C, FW_C),
                          stmt("t-person", ALICE, RDF_TYPE, PERSON_C), stmt("t-fw", ALICE, RDF_TYPE, FW_C), *extra])


def test_supertype_entailed_by_subtype():
    fake = writer_world(evidence("e1", "corpus-verbatim", source="s1"), link("e1", "supports", sref("t-fw")))
    by = assessments(Rescorer(fake, Method.default()).rescore(sref("t-fw")))
    assert by["t-person"]["score"] == pytest.approx(0.9) and by["t-person"]["gate"]["name"] == "auto-accepted"
    assert by["t-fw"]["score"] == pytest.approx(0.9)


def test_entailment_note_names_the_subtype():
    fake = writer_world(evidence("e1", "corpus-verbatim", source="s1"), link("e1", "supports", sref("t-fw")))
    docs = Rescorer(fake, Method.default()).rescore(sref("t-person"))
    a = next(d for d in of_kind(docs, "Assessment") if d["metadata"]["name"] == "t-person-assessment")
    assert "t-fw" in a["spec"]["rdfs"]["comment"]["value"]


def test_entailment_is_transitive():
    fake = writer_world(stmt("t-gfw", ALICE, RDF_TYPE, GFW_C),
                        evidence("e1", "corpus-verbatim", source="s1"), link("e1", "supports", sref("t-gfw")))
    by = assessments(Rescorer(fake, Method.default()).rescore(sref("t-gfw")))
    assert by["t-person"]["score"] == pytest.approx(0.9) and by["t-fw"]["score"] == pytest.approx(0.9)


def test_curie_superclass():
    fake = FakeChthonios([class_doc(FW_C, "foaf:Person"), stmt("t-person", ALICE, RDF_TYPE, PERSON_C),
                          stmt("t-fw", ALICE, RDF_TYPE, FW_C),
                          evidence("e1", "corpus-verbatim", source="s1"), link("e1", "supports", sref("t-fw"))])
    assert assessments(Rescorer(fake, Method.default()).rescore(sref("t-fw")))["t-person"]["score"] == pytest.approx(0.9)


def test_no_entailment_downwards():
    fake = writer_world(evidence("e1", "corpus-verbatim", source="s1"), link("e1", "supports", sref("t-person")))
    by = assessments(Rescorer(fake, Method.default()).rescore(sref("t-person")))
    assert by["t-person"]["score"] == pytest.approx(0.9) and by["t-fw"]["score"] == 0


def test_own_score_kept_when_higher():
    fake = writer_world(evidence("e1", "corpus-verbatim", source="s1"), link("e1", "supports", sref("t-person")),
                        evidence("e2", "model"), link("e2", "supports", sref("t-fw")))
    by = assessments(Rescorer(fake, Method.default()).rescore(sref("t-fw")))
    assert by["t-person"]["score"] == pytest.approx(0.9)


def test_subclass_types_are_dependents():
    bob = ref(OWL, NS, "Thing", "bob")
    fake = writer_world(stmt("t-gfw", ALICE, RDF_TYPE, GFW_C), stmt("better", ALICE, "betterThan", bob),
                        evidence("e1", "model"), link("e1", "supports", sref("t-person")))
    by = assessments(Rescorer(fake, Method.default()).rescore(sref("t-person")))
    assert by["t-person"]["dependents"] == 3 and by["t-fw"]["dependents"] == 2 and by["t-gfw"]["dependents"] == 1
    assert by["t-person"]["score"] == pytest.approx(0.4)


class FlakyApply(FakeChthonios):
    """A server that refuses applies until it's ready (eval starts before chthonios has the pack loaded)."""

    def __init__(self, docs, fail_times):
        super().__init__(docs)
        self.fail_times, self.method_applies = fail_times, 0

    def apply(self, docs):
        if any(d.get("kind") == "Method" for d in docs):
            if self.fail_times:
                self.fail_times -= 1
                raise RuntimeError("no kind eval.chthonios.org/v1 Method yet")
            self.method_applies += 1
        return super().apply(docs)


def test_method_published_lazily_and_retried():
    fake = FlakyApply([stmt("t", ALICE, "likes", "tea"), evidence("e1", "model"), link("e1", "supports", sref("t"))],
                      fail_times=1)
    r = Rescorer(fake, Method.default())
    r.rescore(sref("t"))  # the publish fails: the rescore still runs
    assert fake.get(EV_API, "eval", "Method", "default") is None
    r.rescore_namespace(NS)  # retried, and now it lands
    assert fake.get(EV_API, "eval", "Method", "default")["spec"]["eval"]["version"] == "3.0.0"
    r.rescore(sref("t"))
    assert fake.method_applies == 1  # once published, not again


# Method 2.0.0: a claim is accepted as a whole, and only for fidelity

RULE = ref(OWL, NS, "Thing", "rule")


def part(name, claim="c1", context=GRAPH, predicate="says"):
    d = stmt(name, RULE, predicate, name, context=context)
    d["metadata"]["annotations"] = {"context.chthonios.org/claim": claim}
    return d


def gates(fake, *names):
    return [fake.get(CTX_API, NS, "Statement", f"{n}-status")["spec"]["object"]["name"] for n in names]


def test_a_claim_is_held_back_by_its_weakest_statement():
    fake = FakeChthonios([part("a"), part("b"), evidence("ea", "corpus-verbatim", "s1"), link("ea", "supports", sref("a")),
                          evidence("eb", "corpus-inferred", "s1"), link("eb", "supports", sref("b"))])
    r = Rescorer(fake, Method.default())
    r.rescore(sref("a"))
    assert gates(fake, "a", "b") == ["insufficient", "insufficient"]
    a = fake.get(EV_API, NS, "Assessment", "a-assessment")["spec"]
    assert a["eval"]["score"] == pytest.approx(0.9)
    assert "b" in a["rdfs"]["comment"]["value"].split()
    assert "rdfs" not in fake.get(EV_API, NS, "Assessment", "b-assessment")["spec"]
    fake.apply([evidence("eb", "corpus-verbatim", "s1")])
    r.rescore(sref("b"))
    assert gates(fake, "a", "b") == ["auto-accepted", "auto-accepted"]
    assert "rdfs" not in fake.get(EV_API, NS, "Assessment", "a-assessment")["spec"]


def test_a_statement_without_evidence_holds_its_claim_back():
    fake = FakeChthonios([part("a"), part("b"), evidence("ea", "corpus-verbatim", "s1"), link("ea", "supports", sref("a"))])
    Rescorer(fake, Method.default()).rescore_namespace(NS)
    assert gates(fake, "a", "b") == ["insufficient", "insufficient"]


def test_other_claims_graphs_and_types_are_not_in_the_group():
    other = ref("prov.chthonios.org/v1", NS, "Entity", "g-other")
    kind = part("t", predicate=RDF_TYPE)
    kind["spec"]["object"] = cls("foaf", "Person")
    fake = FakeChthonios([part("a"), part("b", claim="c2"), part("c", context=other), kind,
                          evidence("ea", "corpus-verbatim", "s1"), link("ea", "supports", sref("a"))])
    docs = Rescorer(fake, Method.default()).rescore(sref("a"))
    assert [d["metadata"]["name"] for d in of_kind(docs, "Assessment")] == ["a-assessment"]
    assert gates(fake, "a") == ["auto-accepted"]


def test_a_persons_decision_stands_and_counts():
    def decided(name, status):
        return stmt(f"{name}-status", sref(name), STATUS, ref("skos.chthonios.org/v1", "context", "Concept", status))
    fake = FakeChthonios([part("a"), part("b"), decided("b", "accepted"),
                          evidence("ea", "corpus-verbatim", "s1"), link("ea", "supports", sref("a"))])
    Rescorer(fake, Method.default()).rescore(sref("a"))
    assert gates(fake, "a", "b") == ["auto-accepted", "accepted"]


def test_the_web_alone_accepts_nothing():
    docs = [stmt("t", ALICE, "likes", "tea")]
    for i in range(3):
        docs += [evidence(f"w{i}", "web", f"http://{i}"), link(f"w{i}", "supports", sref("t"))]
    fake = FakeChthonios(docs)
    (a,) = of_kind(Rescorer(fake, Method.default()).rescore(sref("t")), "Assessment")
    assert a["spec"]["eval"]["score"] == pytest.approx(0.936)
    assert "fidelity" not in a["spec"]["eval"]
    assert gates(fake, "t") == ["insufficient"]


# Method 3.0.0: the checks decide, and the gate the evidence alone would give is reported

CLAIM = "context.chthonios.org/claim"
ACTION = "provision-notify-trust-sh-action-notify-the-trust"    # of the claim s02-c01
TYPE = "provision-notify-trust-rdf-type-Provision"              # of the same claim


def evidenced(*docs, inferred=()):
    """The handbook with evidence for every Statement: verbatim, or inferred for the claims named."""
    fake = handbook.served(*docs)
    for s in fake.list(CTX_API, handbook.NS, "Statement"):
        name = s["metadata"]["name"]
        e = evidence(f"e-{name}", "corpus-inferred" if s["metadata"]["annotations"][CLAIM] in inferred else "corpus-verbatim", "s1")
        e["metadata"]["namespace"] = handbook.NS
        e["spec"]["eval"]["quote"] = "Supplier handbook"
        fake._put(e)
        fake._put(stmt(f"{name}-evidence", ref(EV_API, handbook.NS, "Evidence", f"e-{name}"), SUPPORTS,
                       ref(CTX_API, handbook.NS, "Statement", name), ns=handbook.NS))
    return fake


def accepted_before(fake):
    """Leaves what a rescore by the evidence alone gives, as before there was a ledger or a Verdict."""
    held, verdicts = fake.documents, {k: d for k, d in fake.docs.items() if k[2] == "Verdict"}
    fake.documents = {k: v for k, v in held.items() if not is_ledger(*k)}
    fake.docs = {k: d for k, d in fake.docs.items() if k not in verdicts}
    Rescorer(fake, Method.default()).rescore_namespace(handbook.NS)
    fake.documents = held
    fake.docs |= verdicts
    return fake


def assessed(fake, name):
    s = fake.get(EV_API, handbook.NS, "Assessment", f"{name}-assessment")["spec"]
    status = fake.get(CTX_API, handbook.NS, "Statement", f"{name}-status")["spec"]["object"]["name"]
    return s["eval"], s.get("rdfs", {}).get("comment", {}).get("value", ""), status


def test_a_failed_claim_is_held_back_and_has_an_evidence_gate():
    fake = evidenced(handbook.verdict("faithful", "s02-c01", answer="overstated"))
    r = Rescorer(fake, Method.default())
    r.rescore_namespace(handbook.NS)
    e, note, status = assessed(fake, ACTION)
    assert (e["gate"]["name"], status, e["score"]) == ("insufficient", "insufficient", 0.9)
    assert e["evidenceGate"] == ref("skos.chthonios.org/v1", "eval", "Concept", "auto-accepted")
    assert note == "Held back by the checks: claim s02-c01 was found overstated"
    (a,) = fake.list(EV_API, handbook.NS, "CorpusAssessment")
    held = [d for d in fake.list(EV_API, handbook.NS, "Assessment") if "evidenceGate" in d["spec"]["eval"]]
    assert a["spec"]["eval"]["gatesHeldBack"] == len(held) > 1

    for v in handbook.verdicts():
        fake._put(v)
    r.rescore_namespace(handbook.NS)
    e, note, status = assessed(fake, ACTION)
    assert (e["gate"]["name"], status, note) == ("auto-accepted", "auto-accepted", "")
    assert "evidenceGate" not in e
    (a,) = fake.list(EV_API, handbook.NS, "CorpusAssessment")
    assert a["spec"]["eval"]["gatesHeldBack"] == 3     # the Statements of s03-c10, which has a gap
    assert assessed(fake, "telling-contractor-missed-deadline-sh-teller-harbour-water-trust")[1].endswith("unit u20-998e is a gap")


def test_the_reason_comes_last_in_the_comment():
    fake = evidenced(handbook.verdict("faithful", "s02-c01", answer="overstated"))
    odd = evidence("unquoted", "corpus-verbatim", "s2")
    odd["metadata"]["namespace"] = handbook.NS
    fake._put(odd)
    fake._put(stmt("unquoted-supports", ref(EV_API, handbook.NS, "Evidence", "unquoted"), SUPPORTS,
                   ref(CTX_API, handbook.NS, "Statement", ACTION), ns=handbook.NS))
    Rescorer(fake, Method.default()).rescore(ref(CTX_API, handbook.NS, "Statement", ACTION))
    assert assessed(fake, ACTION)[1] == ("Counted unquoted as inferred: its quotation isn't in the corpus. "
                                         "Held back by the checks: claim s02-c01 was found overstated")


def test_a_statement_held_back_with_its_claim_has_no_evidence_gate():
    fake = evidenced(handbook.verdict("faithful", "s02-c01", answer="overstated"))
    weak = "provision-notify-trust-sh-bearer-supplier"
    fake.get(EV_API, handbook.NS, "Evidence", f"e-{weak}")["spec"]["eval"].update(basedOn=ref(EV_API, "eval", "Basis", "corpus-inferred"))
    Rescorer(fake, Method.default()).rescore_namespace(handbook.NS)
    e, note, status = assessed(fake, ACTION)
    assert (e["gate"]["name"], status) == ("insufficient", "insufficient")
    assert "evidenceGate" not in e
    assert note == f"Held back with the rest of its claim, because these are not accepted: {weak}"


def test_the_checks_only_hold_back():
    weak = ("s02-c01", "s02-c02")
    alone, _, statuses = rescored(without_a_ledger(evidenced(inferred=weak)))
    assert {e["gate"]["name"] for e in alone.values()} == {"auto-accepted", "escalated", "insufficient"}
    assert not any("evidenceGate" in e for e in alone.values())
    after, _, statuses_after = rescored(evidenced(*handbook.verdicts("contradicted", "incomplete"), inferred=weak))
    held = {n for n, e in after.items() if "evidenceGate" in e}
    assert len(held) > 50 and not any("-rdf-type-" in n for n in held)
    for name in held:
        assert after[name]["gate"] == gate_ref("insufficient") == statuses_after[name.replace("-assessment", "-status")]["spec"]["object"]
        after[name]["gate"] = after[name].pop("evidenceGate")
        statuses_after[name.replace("-assessment", "-status")]["spec"]["object"] = after[name]["gate"]
    assert (after, statuses_after) == (alone, statuses)


def test_a_type_has_no_evidence_gate():
    fake = evidenced(*handbook.verdicts("contradicted", "incomplete"))
    Rescorer(fake, Method.default()).rescore_namespace(handbook.NS)
    e, note, _ = assessed(fake, TYPE)
    assert e["gate"]["name"] == "auto-accepted" and "evidenceGate" not in e and note == ""
    assert "evidenceGate" in assessed(fake, ACTION)[0]


def test_the_checks_are_held_as_the_corpus_is(monkeypatch):
    fake, listed = evidenced(*handbook.verdicts()), []
    whole = fake.list
    monkeypatch.setattr(fake, "list", lambda api, ns, kind: listed.append(kind) or whole(api, ns, kind))
    r, target = Rescorer(fake, Method.default()), ref(CTX_API, handbook.NS, "Statement", ACTION)

    def reads(run, *given):
        listed.clear(), fake.reads.clear()
        run(*given)
        return listed.count("Verdict"), sum(name.endswith(".ledger.json") for _, name in fake.reads)
    assert reads(r.rescore, target) == (1, 1)
    assert reads(r.rescore, target) == (0, 0)
    assert reads(r.rescore_namespace, handbook.NS) == (1, 1)
    monkeypatch.setattr(rescoring, "CORPUS_TTL", 0.0)
    assert reads(r.rescore, target) == (1, 1)
    assert reads(r.rescore_namespace, handbook.NS) == (1, 1)


def test_without_a_corpus_there_are_no_checks():
    r = Rescorer(FakeChthonios([stmt("t", ALICE, "likes", "tea")]), Method.default())
    assert r.checks(NS, r.corpus(NS)) is None


# A read that fails for the checks stops nothing else

UNREAD = "The checks couldn't be read"
HELD_UNREAD = "Held back by the checks: the checks couldn't be read"
NOT_FOUND = "Held back by the checks: its check can't be found"


def failing(monkeypatch, fake, method, when, status=503):
    """Makes one kind of read answer with an error, and returns the reads that failed."""
    read, failed = getattr(fake, method), []

    def answer(*given):
        if when(*given):
            failed.append(given)
            request = httpx.Request("GET", "http://chthonios/iac")
            raise httpx.HTTPStatusError("refused", request=request, response=httpx.Response(status, request=request))
        return read(*given)
    monkeypatch.setattr(fake, method, answer)
    return failed


def is_verdict(api, ns, kind):
    return kind == "Verdict"


def is_ledger(ns, name):
    return name.endswith(".ledger.json")


def is_odd_source(api, ns, kind, name):
    return name == "s99"


def odd():
    """A Statement that names a source which isn't a member."""
    d = stmt("odd", ALICE, "likes", "tea", ns=handbook.NS)
    d["metadata"]["annotations"] = {CLAIM: "odd", "context.chthonios.org/source": f"bibo.chthonios.org/v1/{handbook.NS}/DocumentPart/s99"}
    return d


def without_a_ledger(fake):
    fake.documents = {k: v for k, v in fake.documents.items() if not is_ledger(*k)}
    return fake


def rescored(fake):
    """What a namespace rescore writes, without the times: each Assessment, its comment and each status."""
    Rescorer(fake, Method.default()).rescore_namespace(handbook.NS)
    found = {d["metadata"]["name"]: d["spec"] for d in fake.list(EV_API, handbook.NS, "Assessment")}
    comments = {n: s.get("rdfs", {}).get("comment", {}).get("value", "") for n, s in found.items()}
    statuses = {d["metadata"]["name"]: d for d in fake.list(CTX_API, handbook.NS, "Statement") if d["metadata"]["name"].endswith("-status")}
    return {n: s["eval"] for n, s in found.items()}, comments, statuses


def corpus_assessment(fake):
    (a,) = fake.list(EV_API, handbook.NS, "CorpusAssessment")
    return a["spec"]["eval"], a["spec"].get("rdfs", {}).get("comment", {}).get("value", "")


def test_verdicts_that_cannot_be_listed_keep_what_was_accepted(monkeypatch, caplog):
    weak = ("s02-c01", "s02-c02")
    about = [stmt(f"about-{i}", ref(CTX_API, handbook.NS, "Statement", ACTION), "notes", str(i), ns=handbook.NS) for i in range(3)]

    def world(*verdicts):       # with a relation that enough depends on to escalate
        fake = evidenced(*verdicts, inferred=weak)
        for d in about:
            fake._put(d)
        return fake
    expected, comments, statuses = rescored(without_a_ledger(world()))
    fake = accepted_before(world(*handbook.verdicts("contradicted", "incomplete")))
    failed = failing(monkeypatch, fake, "list", is_verdict)
    evals, said, after = rescored(fake)
    escalated = {n for n, e in expected.items() if e["gate"]["name"] == "escalated" and "-rdf-type-" not in n}
    assert escalated and {n for n, e in evals.items() if "evidenceGate" in e} == escalated
    for name in escalated:      # only an acceptance is kept
        assert evals[name].pop("evidenceGate") == expected[name]["gate"]
        expected[name]["gate"] = gate_ref("insufficient")
        status = name.replace("-assessment", "-status")
        statuses[status]["spec"]["object"] = gate_ref("insufficient")
    assert (evals, after) == (expected, statuses)
    for name, comment in said.items():
        ends = "" if "-rdf-type-" in name else HELD_UNREAD if name in escalated else UNREAD
        assert comment == ". ".join(c for c in (comments[name], ends) if c), name
    assert len(failed) == 1
    (logged,) = [r for r in caplog.records if r.exc_info]
    assert logged.exc_info[1].response.status_code == 503


def test_a_failed_load_gives_no_figures_and_leaves_the_gaps(monkeypatch):
    fake = evidenced(*handbook.verdicts())
    rescored(fake)
    before = corpus_assessment(fake)[0]
    gaps = fake.list(EV_API, handbook.NS, "CorpusGap")
    fake._put({**gaps[0], "metadata": {**gaps[0]["metadata"], "name": "an-earlier-gap"}})
    fake.applied.clear()
    failing(monkeypatch, fake, "list", is_verdict)
    rescored(fake)
    e, note = corpus_assessment(fake)
    assert note == "No figures: the checks couldn't be read"
    assert e == {k: before[k] for k in ("againstCorpus", "statementsAssessed", "statementsAccepted", "computedBy")} | {"agentChecks": "not-run"}
    assert of_kind(fake.applied, "CorpusGap") == [] and len(fake.list(EV_API, handbook.NS, "CorpusGap")) == 3


def test_a_failed_load_is_held(monkeypatch):
    fake = accepted_before(evidenced(*handbook.verdicts()))
    failed = failing(monkeypatch, fake, "list", is_verdict)
    r, target = Rescorer(fake, Method.default()), ref(CTX_API, handbook.NS, "Statement", ACTION)
    r.rescore(target)
    r.rescore(target)
    assert len(failed) == 1 and assessed(fake, ACTION)[1:] == (UNREAD, "auto-accepted")
    monkeypatch.setattr(rescoring, "CORPUS_TTL", 0.0)
    r.rescore(target)
    assert len(failed) == 2


def test_a_source_that_cannot_be_read_touches_only_its_own_statement(monkeypatch, caplog):
    expected, comments, statuses = rescored(accepted_before(evidenced(odd())))
    plain = accepted_before(evidenced(odd()))
    failed = failing(monkeypatch, plain, "get", is_odd_source, 403)
    evals, said, after = rescored(plain)
    assert (evals, after) == (expected, statuses)
    assert said == comments | {"odd-assessment": UNREAD} and comments["odd-assessment"] == ""
    assert len(failed) == 1 and len([r for r in caplog.records if r.exc_info]) == 1
    e, note = corpus_assessment(plain)
    assert e["unitsClaimed"] == 21 and "checks have not run" in note


def test_a_source_that_cannot_be_read_beside_verdicts_keeps_what_was_accepted(monkeypatch):
    expected, _, statuses = rescored(accepted_before(evidenced(odd())))
    fake = accepted_before(evidenced(odd(), *handbook.verdicts("contradicted", "incomplete")))
    failed = failing(monkeypatch, fake, "get", is_odd_source, 403)
    evals, said, after = rescored(fake)
    assert (evals, after) == (expected, statuses)
    assert len(failed) == 1 and said[f"{ACTION}-assessment"] == UNREAD


def test_without_a_ledger_nothing_new_is_read(monkeypatch):
    def bare(*docs):
        fake = evidenced(odd(), *docs)
        fake.documents = {k: v for k, v in fake.documents.items() if not is_ledger(*k)}
        return fake
    expected = rescored(bare())
    fake, listed, whole = bare(), [], FakeChthonios.list
    got = failing(monkeypatch, fake, "get", is_odd_source, 403)
    monkeypatch.setattr(fake, "list", lambda api, ns, kind: listed.append(kind) or whole(fake, api, ns, kind))
    assert rescored(fake) == expected
    assert (listed.count("Verdict"), got) == (1, []) and not any(UNREAD in c for c in expected[1].values())
    assert {e["gate"]["name"] for e in expected[0].values()} == {"auto-accepted"}


@pytest.mark.parametrize("method, when", [("list", lambda api, ns, kind: kind == "Corpus"), ("document", is_ledger)])
def test_a_read_that_was_made_before_the_checks_still_stops_a_rescore(monkeypatch, method, when):
    fake = evidenced()
    failing(monkeypatch, fake, method, when)
    with pytest.raises(httpx.HTTPStatusError):
        Rescorer(fake, Method.default()).rescore_namespace(handbook.NS)


def test_a_slow_load_is_still_held(monkeypatch):
    fake, clock, listed = evidenced(*handbook.verdicts()), [100.0], []
    whole = fake.list

    def slow(api, ns, kind):
        if kind == "Verdict":
            clock[0] += rescoring.CORPUS_TTL + 1
            listed.append(kind)
        return whole(api, ns, kind)
    monkeypatch.setattr(fake, "list", slow)
    monkeypatch.setattr(rescoring, "time", SimpleNamespace(monotonic=lambda: clock[0]))
    r, target = Rescorer(fake, Method.default()), ref(CTX_API, handbook.NS, "Statement", ACTION)
    r.rescore(target)
    r.rescore(target)
    assert len(listed) == 1


def test_types_alone_read_no_checks(monkeypatch):
    fake = evidenced(*handbook.verdicts())
    failed = failing(monkeypatch, fake, "list", is_verdict)
    Rescorer(fake, Method.default()).rescore(ref(CTX_API, handbook.NS, "Statement", TYPE))
    assert failed == [] and not any(is_ledger(*read) for read in fake.reads)
    assert assessed(fake, TYPE)[1:] == ("", "auto-accepted")


def test_with_several_current_corpora_the_verdicts_say_nothing():
    fake = evidenced(*handbook.verdicts("contradicted", "incomplete"))
    fake._put({"apiVersion": EV_API, "kind": "Corpus", "metadata": {"name": "other", "namespace": handbook.NS}, "spec": {}})
    evals, comments, _ = rescored(fake)
    assert not any("evidenceGate" in e for e in evals.values()) and set(comments.values()) == {""}
    assert evals[f"{ACTION}-assessment"]["gate"]["name"] == "auto-accepted"
    assert fake.list(EV_API, handbook.NS, "CorpusAssessment") == []


def test_a_corpus_that_lapses_before_the_checks_is_not_read_again(monkeypatch):
    target = ref(CTX_API, handbook.NS, "Statement", ACTION)

    def written(fake):
        docs = Rescorer(fake, Method.default()).rescore(target)
        measured = [d["spec"]["eval"] for d in of_kind(docs, "Assessment")]
        return measured, of_kind(docs, "Statement")
    expected = written(evidenced())
    fake, clock, corpora_listed = evidenced(*handbook.verdicts("contradicted", "incomplete")), [100.0], []
    get = fake.get

    def slow(api, ns, kind, name):
        if name.endswith("-status"):
            clock[0] += rescoring.CORPUS_TTL + 1
        return get(api, ns, kind, name)

    def is_second_corpus_list(api, ns, kind):
        if kind == "Corpus":
            corpora_listed.append(ns)
        return kind == "Corpus" and len(corpora_listed) > 1
    monkeypatch.setattr(fake, "get", slow)
    monkeypatch.setattr(rescoring, "time", SimpleNamespace(monotonic=lambda: clock[0]))
    failing(monkeypatch, fake, "list", is_second_corpus_list)
    assert written(fake) == expected and len(expected[0]) == 6
    assert len(corpora_listed) == 1
    assert "was found contradicted" in assessed(fake, ACTION)[1]


# What holds a Statement back, and what keeps it accepted

SIBLING = "provision-notify-trust-sh-bearer-supplier"           # of the claim s02-c01, as ACTION is
OTHER = "telling-contractor-missed-deadline-sh-teller-harbour-water-trust"      # of the claim s03-c10, whose unit is a gap
STALE_NOTE = "Held back by the checks: claim s02-c01 has changed since its check"
NEVER_NOTE = "Held back by the checks: claim s02-c01 has not been checked"


def rescore(fake):
    Rescorer(fake, Method.default()).rescore_namespace(handbook.NS)
    return fake


def gate_and_note(fake, name=ACTION):
    e, note, status = assessed(fake, name)
    assert status == e["gate"]["name"]
    return status, note


def edited(fake, name, revision):
    """The server gives a Statement a new revision at each write, whatever it says."""
    d = fake.get(CTX_API, handbook.NS, "Statement", name)
    fake._put({**d, "metadata": {**d["metadata"], "annotations": {**d["metadata"]["annotations"], "iac.chthonios.org/revision": revision}}})


def added(fake, name, claim="s02-c01", source=True):
    """One more Statement, like ACTION, with evidence of its own."""
    d = fake.get(CTX_API, handbook.NS, "Statement", ACTION)
    annotations = {**d["metadata"]["annotations"], CLAIM: claim}
    if claim is None:
        del annotations[CLAIM]
    if not source:
        del annotations["context.chthonios.org/source"]
    fake._put({**d, "metadata": {**d["metadata"], "name": name, "annotations": annotations}})
    fake._put(stmt(f"{name}-evidence", ref(EV_API, handbook.NS, "Evidence", f"e-{ACTION}"), SUPPORTS,
                   ref(CTX_API, handbook.NS, "Statement", name), ns=handbook.NS))
    return fake


def decide(fake, name, status):
    fake._put(stmt(f"{name}-status", ref(CTX_API, handbook.NS, "Statement", name), STATUS,
                   ref("skos.chthonios.org/v1", "context", "Concept", status), ns=handbook.NS))


def results(fake):
    evals, comments, statuses = rescored(fake)
    return evals, comments, {n: d["spec"]["object"]["name"] for n, d in statuses.items()}


@pytest.mark.parametrize("status", ["accepted", "published", "rejected", "draft"])
def test_a_status_that_a_person_set_stays_when_the_check_fails(status):
    fake = evidenced(handbook.verdict("faithful", "s02-c01", answer="overstated"))
    decide(fake, ACTION, status)
    rescore(fake)
    e, note, stored = assessed(fake, ACTION)
    assert (stored, e["gate"]["name"], e["evidenceGate"]["name"]) == (status, "insufficient", "auto-accepted")
    assert note == "Held back by the checks: claim s02-c01 was found overstated"


def test_a_statement_changed_and_changed_back_stays_held_back():
    fake = rescore(evidenced(*handbook.verdicts()))
    assert gate_and_note(fake) == ("auto-accepted", "")
    for revision in (2, 3):
        edited(fake, ACTION, revision)
        rescore(fake)
        assert gate_and_note(fake) == gate_and_note(fake, SIBLING) == ("insufficient", STALE_NOTE)
    rescore(fake)
    assert gate_and_note(fake) == ("insufficient", STALE_NOTE)


def test_a_check_that_is_half_done_keeps_what_it_has_not_reached():
    fake = accepted_before(evidenced(handbook.verdict("faithful", "s02-c01", answer="overstated")))
    before = {d["metadata"]["name"] for d in fake.list(EV_API, handbook.NS, "Assessment")}
    rescore(fake)
    held = {n for n in before if "evidenceGate" in fake.get(EV_API, handbook.NS, "Assessment", n)["spec"]["eval"]}
    claim = {f"{d['metadata']['name']}-assessment" for d in fake.list(CTX_API, handbook.NS, "Statement")
             if (d["metadata"].get("annotations") or {}).get(CLAIM) == "s02-c01" and "-rdf-type-" not in d["metadata"]["name"]}
    assert held == claim and len(claim) > 1
    assert gate_and_note(fake, OTHER) == ("auto-accepted", "")


def test_a_new_claim_waits_for_its_check():
    fake = rescore(evidenced())
    assert gate_and_note(fake) == ("insufficient", NEVER_NOTE)
    assert gate_and_note(fake, TYPE) == ("auto-accepted", "")


def test_a_new_statement_holds_back_a_claim_that_was_never_checked():
    fake = added(accepted_before(evidenced()), "new")
    for _ in range(2):
        rescore(fake)
        for name in ("new", ACTION, SIBLING):
            assert gate_and_note(fake, name) == ("insufficient", NEVER_NOTE)
            assert assessed(fake, name)[0]["evidenceGate"] == gate_ref("auto-accepted")
    assert gate_and_note(fake, OTHER) == ("auto-accepted", "")


@pytest.mark.parametrize("before", [lambda fake: fake, accepted_before])
@pytest.mark.parametrize("docs", [
    (), handbook.verdicts(), handbook.verdicts("contradicted", "incomplete"),
    [handbook.verdict("faithful", "s02-c01", answer="overstated"), handbook.verdict("faithful", "s02-c05", sourceDigest="0")]])
@pytest.mark.parametrize("unread", [False, True])
def test_a_second_rescore_writes_the_same(monkeypatch, before, docs, unread):
    fake = added(before(evidenced(odd(), *docs, inferred=("s02-c02",))), "new", claim="s03-c10")
    decide(fake, SIBLING, "accepted")
    if unread:
        failing(monkeypatch, fake, "list", is_verdict)
    first = results(fake)
    assert "auto-accepted" in first[2].values() and any("evidenceGate" in e for e in first[0].values())
    assert results(fake) == first
    assert results(fake) == first
    assert first[2][f"{SIBLING}-status"] == "accepted"


def test_a_verdict_deleted_after_a_failed_check_accepts_nothing():
    fake = rescore(evidenced(*handbook.verdicts("contradicted")))
    for v in fake.list(EV_API, handbook.NS, "Verdict"):
        fake.delete(EV_API, handbook.NS, "Verdict", v["metadata"]["name"])
    for _ in range(2):
        rescore(fake)
        assert gate_and_note(fake) == ("insufficient", NEVER_NOTE)


@pytest.mark.parametrize("target", [
    ref(CTX_API, handbook.NS, "Statement", ACTION), ref("iac.chthonios.org/v1", None, "Namespace", handbook.NS)])
def test_eval_forgets_what_was_accepted_before_an_earlier_rescore(monkeypatch, target):
    monkeypatch.setattr(rescoring, "CORPUS_TTL", 0.0)
    fake, failed = accepted_before(evidenced()), handbook.verdict("faithful", "s02-c01", answer="overstated")
    r = Rescorer(fake, Method.default())
    r.rescore(target)
    assert gate_and_note(fake) == ("auto-accepted", "")
    fake._put(failed)
    r.rescore(target)
    assert gate_and_note(fake)[0] == "insufficient"
    fake.delete(EV_API, handbook.NS, "Verdict", failed["metadata"]["name"])
    r.rescore(target)
    assert gate_and_note(fake) == ("insufficient", NEVER_NOTE)


def test_a_check_that_passes_accepts_again():
    fake = rescore(evidenced(*handbook.verdicts("contradicted")))
    assert gate_and_note(fake)[0] == "insufficient"
    for v in handbook.verdicts():
        fake._put(v)
    rescore(fake)
    assert gate_and_note(fake) == ("auto-accepted", "")
    assert "evidenceGate" not in assessed(fake, ACTION)[0]


def test_while_the_checks_cannot_be_read_nothing_new_is_accepted(monkeypatch):
    fake = accepted_before(evidenced())
    added(added(fake, "bare", claim=None), "new", claim="s09-c01")      # a claim no ledger has can't be told from one that has
    failing(monkeypatch, fake, "list", is_verdict)
    rescore(fake)
    assert gate_and_note(fake) == ("auto-accepted", UNREAD)
    assert gate_and_note(fake, TYPE) == ("auto-accepted", "")
    assert gate_and_note(fake, "bare") == ("auto-accepted", UNREAD)
    assert gate_and_note(fake, "new") == ("insufficient", HELD_UNREAD)


def test_a_type_in_words_is_scored_as_today_while_the_checks_cannot_be_read(monkeypatch):
    fake = added(evidenced(), "words", claim="s09-c01")
    d = fake.get(CTX_API, handbook.NS, "Statement", "words")
    d["spec"] = {**d["spec"], "predicate": RDF_TYPE, "object": "Provision"}
    failing(monkeypatch, fake, "list", is_verdict)
    rescore(fake)
    assert gate_and_note(fake, "words") == ("auto-accepted", UNREAD)


def test_checks_that_cannot_be_read_do_not_bring_back_what_failed(monkeypatch):
    fake = rescore(evidenced(*handbook.verdicts("contradicted")))
    failing(monkeypatch, fake, "list", is_verdict)
    rescore(fake)
    assert gate_and_note(fake) == ("insufficient", HELD_UNREAD)


def test_a_source_that_cannot_be_read_accepts_nothing_new(monkeypatch):
    fake = evidenced(odd())
    failing(monkeypatch, fake, "get", is_odd_source, 403)
    for _ in range(2):
        rescore(fake)
        assert gate_and_note(fake, "odd") == ("insufficient", HELD_UNREAD)


def test_a_statement_held_back_by_the_rest_of_its_claim_gives_their_reason():
    fake = added(evidenced(handbook.verdict("faithful", "s02-c01", answer="overstated")), "loose", source=False)
    rescore(fake)       # no ledger has the claim of "loose", because it names no source
    assert gate_and_note(fake, "loose") == ("insufficient", "Held back by the checks: claim s02-c01 was found overstated")
    assert assessed(fake, "loose")[0]["evidenceGate"] == gate_ref("auto-accepted")


def test_a_namespace_rescore_does_not_read_the_gates_it_writes():
    """A status that names a claim is scored with that claim's Statements but isn't one of them, so two such statuses have the
    claim scored twice. The last counts, as it does without checks."""
    fake = evidenced()
    for name in ("one", "two"):
        d = added(fake, name).get(CTX_API, handbook.NS, "Statement", name)
        d["spec"] = {**d["spec"], "predicate": STATUS}
    weak = evidence("weak", "corpus-inferred", "s1")
    weak["metadata"]["namespace"] = handbook.NS
    fake._put(weak)
    fake.get(CTX_API, handbook.NS, "Statement", "one-evidence")["spec"]["subject"] = ref(EV_API, handbook.NS, "Evidence", "weak")
    links = {k: d for k, d in fake.docs.items() if k[3] in ("one-evidence", "two-evidence")}
    fake.docs = {**links, **fake.docs}
    accepted_before(fake)
    assert gate_and_note(fake) == ("auto-accepted", "")
    fake.applied.clear()
    rescore(fake)
    written = [d["spec"]["eval"]["gate"]["name"] for d in fake.applied if d["metadata"]["name"] == f"{ACTION}-assessment"]
    assert written == ["insufficient", "auto-accepted"]


def test_a_stored_gate_is_read_only_when_it_counts(monkeypatch):
    def read(*docs, inferred=()):
        fake, got = accepted_before(evidenced(*docs, inferred=inferred)), []
        whole = fake.get
        monkeypatch.setattr(fake, "get", lambda api, ns, kind, name: got.append((kind, name)) or whole(api, ns, kind, name))
        rescore(fake)
        return [name for kind, name in got if kind == "Assessment"]
    assert read(*handbook.verdicts("contradicted", "incomplete")) == []
    names = read()
    assert f"{ACTION}-assessment" in names and len(names) == len(set(names)) and not any("-rdf-type-" in n for n in names)
    assert f"{ACTION}-assessment" not in read(inferred=("s02-c01",))


def test_a_verdicts_rescore_sees_it_though_the_checks_are_held():
    fake = evidenced(*handbook.verdicts())
    r, target = Rescorer(fake, Method.default()), ref(CTX_API, handbook.NS, "Statement", ACTION)
    r.rescore(target)
    assert gate_and_note(fake) == ("auto-accepted", "")
    fake._put(handbook.verdict("faithful", "s02-c01", answer="overstated"))
    r.rescore(target)       # an evidence link, scored from the checks that are held
    assert gate_and_note(fake) == ("auto-accepted", "")
    r.rescore({"apiVersion": "iac.chthonios.org/v1", "kind": "Namespace", "name": handbook.NS})
    assert gate_and_note(fake) == ("insufficient", "Held back by the checks: claim s02-c01 was found overstated")


# A ledger that is lost after a check releases nothing

def _gone(fake, ns, file):
    fake.documents = {k: v for k, v in fake.documents.items() if not (k[0] == ns and k[1].startswith(f"{file}.") and is_ledger(*k))}


def _malformed(fake, ns, file):
    fake.documents = {k: b"{" if k[0] == ns and k[1].startswith(f"{file}.") and is_ledger(*k) else v for k, v in fake.documents.items()}


def _refused(fake, ns, file):
    """Chthonios answers 403, which the client gives as no document."""
    del fake.documents[(ns, file)]


LOSSES = pytest.mark.parametrize("lose", [_gone, _malformed, _refused])
PASSED_BUT = [v for v in handbook.verdicts() if v["metadata"]["name"] != "faithful-supplier-handbook-s02-c01"]


@LOSSES
def test_a_failed_claim_stays_held_back_when_its_ledger_is_lost(lose):
    fake = rescore(evidenced(*PASSED_BUT, handbook.verdict("faithful", "s02-c01", answer="overstated")))
    lose(fake, handbook.NS, "handbook.md")
    for _ in range(2):
        rescore(fake)
        status, note = gate_and_note(fake)
        assert status == "insufficient" and note.endswith(NOT_FOUND)
        assert assessed(fake, ACTION)[0]["evidenceGate"] == gate_ref("auto-accepted")
        assert gate_and_note(fake, TYPE)[0] == "auto-accepted" and "check" not in gate_and_note(fake, TYPE)[1].replace("not checked", "")


@LOSSES
def test_a_passed_claim_stays_accepted_when_its_ledger_is_lost(lose):
    fake = rescore(evidenced(*handbook.verdicts()))
    lose(fake, handbook.NS, "handbook.md")
    for _ in range(2):
        rescore(fake)
        status, note = gate_and_note(fake)
        assert status == "auto-accepted" and note.endswith("Its check can't be found") and "evidenceGate" not in assessed(fake, ACTION)[0]


@LOSSES
def test_nothing_new_is_accepted_while_a_ledger_is_lost(lose):
    fake = rescore(evidenced(*handbook.verdicts()))
    added(added(added(fake, "new"), "bare", claim=None), "elsewhere", claim="s09-c01")
    fake.get(CTX_API, handbook.NS, "Statement", "elsewhere")["metadata"]["annotations"]["context.chthonios.org/source"] = "no member"
    lose(fake, handbook.NS, "handbook.md")
    rescore(fake)
    for name in ("new", ACTION):        # a claim is accepted whole
        assert gate_and_note(fake, name)[0] == "insufficient" and gate_and_note(fake, name)[1].endswith(NOT_FOUND)
    for name in ("bare", "elsewhere"):
        assert gate_and_note(fake, name)[0] == "auto-accepted" and "check" not in gate_and_note(fake, name)[1].replace("not checked", "")


@LOSSES
def test_without_a_verdict_a_lost_ledger_changes_nothing(lose):
    fake = evidenced()
    lose(fake, handbook.NS, "handbook.md")
    rescore(fake)
    status, note = gate_and_note(fake)
    assert status == "auto-accepted" and "checks" not in note


def test_a_new_ledger_after_a_lost_one_makes_the_verdict_stale():
    fake = rescore(evidenced(*handbook.verdicts()))
    text = fake.documents[(handbook.NS, "handbook.md")] + b"\nMore.\n"
    old = json.loads(next(v for k, v in fake.documents.items() if is_ledger(*k)))
    _gone(fake, handbook.NS, "handbook.md")
    fake.documents[(handbook.NS, "handbook.md")] = text
    rescore(fake)
    assert gate_and_note(fake) == ("auto-accepted", "Its check can't be found")
    sha = hashlib.sha256(text).hexdigest()
    fake.documents[(handbook.NS, f"handbook.md.{sha[:8]}.ledger.json")] = json.dumps(
        {**old, "source": {**old["source"], "sha256": sha}}).encode()
    rescore(fake)
    assert gate_and_note(fake) == ("insufficient", STALE_NOTE)


def members(names, *docs):
    """A corpus with a claim c1 in each member, and evidence for it."""
    fake = small({m: "Pay." for m in names}, [unit("u1", 0, 4, "captured", claims=["c1"])], *docs)
    e = evidence("e1", "corpus-verbatim", "s1")
    e["metadata"]["namespace"] = "n"
    e["spec"]["eval"]["quote"] = "Pay."
    fake._put(e)
    for m in names:
        fake._put(stmt(f"{m}-e", ref(EV_API, "n", "Evidence", "e1"), SUPPORTS, ref(CTX_API, "n", "Statement", f"{m}-s"), ns="n"))
    return fake


def member_gates(fake, names):
    Rescorer(fake, Method.default()).rescore_namespace("n")
    return [fake.get(CTX_API, "n", "Statement", f"{m}-s-status")["spec"]["object"]["name"] for m in names]


def failed_verdict(member, question="faithful", id="c1"):
    v = small_verdict(member, "Pay.", None, f"{question}-{member}-{id}")
    v["spec"]["eval"]["answer"] = "unsupported"
    return v


@LOSSES
def test_a_lost_ledger_touches_no_other_member(lose):
    fake = members("ab", failed_verdict("a"), small_verdict("b", "Pay.", None))
    assert member_gates(fake, "ab") == ["insufficient", "auto-accepted"]
    lose(fake, "n", "a.md")
    assert member_gates(fake, "ab") == ["insufficient", "auto-accepted"]
    assert "rdfs" not in fake.get(EV_API, "n", "Assessment", "b-s-assessment")["spec"] or lose is _refused
    fake._put(failed_verdict("b"))
    assert member_gates(fake, "ab") == ["insufficient", "insufficient"]


def test_a_verdict_on_a_unit_counts_as_one_about_its_member():
    fake = members("a", failed_verdict("A", "complete", "u1"))
    _gone(fake, "n", "a.md")
    assert member_gates(fake, "a") == ["insufficient"]


@pytest.mark.parametrize("judged, expected", [("a", ["insufficient", "auto-accepted"]), ("a-b", ["auto-accepted", "insufficient"])])
def test_a_verdict_is_about_one_member_though_another_name_begins_the_same(judged, expected):
    fake = members(["a", "a-b"], failed_verdict(judged))
    for m in ("a", "a-b"):
        _gone(fake, "n", f"{m}.md")
    assert member_gates(fake, ["a", "a-b"]) == expected


# Nothing new is accepted from held checks

def one_by_one(fake):
    """Evidence links scored one after another, by the same eval."""
    r = Rescorer(fake, Method.default())
    return lambda name: r.rescore(ref(CTX_API, handbook.NS, "Statement", name))


def without_the_claim(fake, claim="s02-c01"):
    """A ledger that doesn't list the claim."""
    key = next(k for k in fake.documents if is_ledger(*k))
    doc = json.loads(fake.documents[key])
    for u in doc["units"]:
        u["claims"] = [c for c in u.get("claims") or [] if c != claim]
    fake.documents = {**fake.documents, key: json.dumps(doc).encode()}


@pytest.mark.parametrize("before", [lambda fake: _gone(fake, handbook.NS, "handbook.md"), without_the_claim])
def test_a_ledger_that_arrives_while_the_checks_are_held_counts(before):
    fake = evidenced()
    ledgers = fake.documents
    before(fake)
    score = one_by_one(fake)
    score(TYPE)
    score(OTHER)
    fake.documents = ledgers
    score(ACTION)
    assert gate_and_note(fake) == ("insufficient", NEVER_NOTE)
    rescore(fake)
    assert gate_and_note(fake) == ("insufficient", NEVER_NOTE)


def test_a_corpus_that_arrives_while_none_is_held_counts():
    fake = evidenced()
    (key, corpus), = [(k, d) for k, d in fake.docs.items() if k[2] == "Corpus"]
    del fake.docs[key]
    score = one_by_one(fake)
    score(OTHER)
    fake.docs[key] = corpus
    score(ACTION)
    assert gate_and_note(fake) == ("insufficient", NEVER_NOTE)


def test_links_to_accepted_statements_do_not_load_the_checks_again(monkeypatch):
    fake, listed = accepted_before(evidenced()), []
    whole = fake.list
    monkeypatch.setattr(fake, "list", lambda api, ns, kind: listed.append(kind) or whole(api, ns, kind))
    score = one_by_one(fake)
    for name in (ACTION, SIBLING, OTHER, TYPE, ACTION):
        score(name)
        assert gate_and_note(fake, name) == ("auto-accepted", "")
    assert (listed.count("Corpus"), listed.count("Verdict")) == (1, 1)


def test_the_checks_expire_with_the_text_they_rest_on(monkeypatch):
    fake, clock, listed = accepted_before(evidenced()), [100.0], []
    whole = fake.list
    monkeypatch.setattr(fake, "list", lambda api, ns, kind: listed.append(kind) or whole(api, ns, kind))
    monkeypatch.setattr(rescoring, "time", SimpleNamespace(monotonic=lambda: clock[0]))
    score = one_by_one(fake)
    score(TYPE)         # reads the corpus, but no checks
    clock[0] += rescoring.CORPUS_TTL - 1
    score(ACTION)
    assert (listed.count("Corpus"), listed.count("Verdict")) == (1, 1)
    clock[0] += 2
    score(ACTION)
    assert (listed.count("Corpus"), listed.count("Verdict")) == (2, 2)


# Eval's own writes make no verdict stale

class Merging(FakeChthonios):
    """Keeps the annotations a resource has when a write leaves them out, and raises its revision, as Chthonios does."""

    def apply(self, docs):
        for d in docs:
            m = d["metadata"]
            old = self.get(d["apiVersion"], m.get("namespace"), d["kind"], m["name"])
            kept = (old["metadata"].get("annotations") or {}) if old else {}
            merged = {**kept, **(m.get("annotations") or {}), "iac.chthonios.org/revision": kept.get("iac.chthonios.org/revision", 0) + 1}
            super().apply([{**d, "metadata": {**m, "annotations": merged}}])


@pytest.mark.parametrize("old_toolkit", [False, True])
def test_a_status_that_was_loaded_with_its_claim_does_not_undo_the_check(old_toolkit):
    fake = evidenced(*handbook.verdicts())
    fake.__class__ = Merging
    statuses = {}
    for s in fake.list(CTX_API, handbook.NS, "Statement"):
        told = {k: v for k, v in (s["metadata"].get("annotations") or {}).items() if k in (CLAIM, "context.chthonios.org/source")}
        if told:
            name = s["metadata"]["name"]
            d = stmt(f"{name}-status", ref(CTX_API, handbook.NS, "Statement", name), STATUS,
                     ref("skos.chthonios.org/v1", "context", "Concept", "candidate"), ns=handbook.NS)
            d["metadata"]["annotations"] = told
            statuses[name] = d
    fake.apply(statuses.values())
    if old_toolkit:
        for v in fake.list(EV_API, handbook.NS, "Verdict"):
            held = json.loads(v["spec"]["eval"]["revisions"])
            v["spec"]["eval"]["revisions"] = json.dumps(held + [{"name": f"{h['name']}-status", "revision": "1"} for h in held])
    for _ in range(3):
        rescore(fake)
        assert gate_and_note(fake) == ("auto-accepted", "")
        assert corpus_assessment(fake)[0]["claimsFaithful"] == 24
    kept = fake.get(CTX_API, handbook.NS, "Statement", f"{ACTION}-status")["metadata"]["annotations"]
    assert kept[CLAIM] == "s02-c01" and kept["iac.chthonios.org/revision"] == 2


# A claim is one member's

def together(names, *docs):
    """As `members`, with each member's claim c1 in one graph."""
    fake = members(names, *docs)
    for m in names:
        fake.get(CTX_API, "n", "Statement", f"{m}-s")["spec"]["context"] = GRAPH
    return fake


def member_note(fake, name):
    return fake.get(EV_API, "n", "Assessment", f"{name}-s-assessment")["spec"].get("rdfs", {}).get("comment", {}).get("value", "")


def test_one_members_failed_check_holds_back_no_other_members_claim():
    fake = together("ab", failed_verdict("a"), small_verdict("b", "Pay.", None))
    for _ in range(2):
        assert member_gates(fake, "ab") == ["insufficient", "auto-accepted"]
        assert member_note(fake, "a").endswith("claim c1 was found unsupported") and member_note(fake, "b") == ""


@LOSSES
def test_one_members_lost_ledger_holds_back_no_other_members_claim(lose):
    fake = together("ab", failed_verdict("a"), small_verdict("b", "Pay.", None))
    member_gates(fake, "ab")
    lose(fake, "n", "a.md")
    for _ in range(2):
        assert member_gates(fake, "ab") == ["insufficient", "auto-accepted"]


def _two_corpora(fake, ns):
    fake._put({"apiVersion": EV_API, "kind": "Corpus", "metadata": {"name": "other", "namespace": ns}, "spec": {}})


def _no_corpus(fake, ns):
    fake.docs = {k: d for k, d in fake.docs.items() if k[2] != "Corpus"}


@pytest.mark.parametrize("change", [_two_corpora, _no_corpus, None])
def test_members_are_told_apart_without_their_checks(monkeypatch, change):
    fake = together("ab", failed_verdict("a"), small_verdict("b", "Pay.", None))
    member_gates(fake, "ab")
    change(fake, "n") if change else failing(monkeypatch, fake, "list", is_verdict)
    for _ in range(2):
        assert member_gates(fake, "ab") == ["insufficient", "auto-accepted"]


@pytest.mark.parametrize("unread, note", [(False, NEVER_NOTE), (True, HELD_UNREAD)])
def test_the_parts_of_one_member_are_one_claim(monkeypatch, unread, note):
    fake = added(accepted_before(evidenced()), "new")
    fake.get(CTX_API, handbook.NS, "Statement", "new")["metadata"]["annotations"]["context.chthonios.org/source"] = \
        f"bibo.chthonios.org/v1/{handbook.NS}/DocumentPart/s03"
    if unread:
        failing(monkeypatch, fake, "list", is_verdict)
    rescore(fake)
    assert [gate_and_note(fake, n) for n in ("new", ACTION)] == [("insufficient", note)] * 2


def test_a_statement_that_names_no_source_goes_with_the_whole_group(monkeypatch):
    fake = together("ab", failed_verdict("a"), small_verdict("b", "Pay.", None))
    loose = json.loads(json.dumps(fake.get(CTX_API, "n", "Statement", "a-s")))
    loose["metadata"]["name"] = "loose-s"
    del loose["metadata"]["annotations"]["context.chthonios.org/source"]
    fake._put(loose)
    fake._put(stmt("loose-e", ref(EV_API, "n", "Evidence", "e1"), SUPPORTS, ref(CTX_API, "n", "Statement", "loose-s"), ns="n"))
    names = ("a", "b", "loose")
    for _ in range(2):
        assert member_gates(fake, names) == ["insufficient", "auto-accepted", "insufficient"]
        assert member_note(fake, "loose") == "Held back by the checks: claim c1 was found unsupported"
    with monkeypatch.context() as m:
        failing(m, fake, "list", is_verdict)
        assert member_gates(fake, names) == ["insufficient", "auto-accepted", "insufficient"]
    fake._put(small_verdict("a", "Pay.", None))         # a pass releases it, though it has no check of its own
    assert member_gates(fake, names) == ["auto-accepted"] * 3


# What was held back stays held back when its check can't be found

def _no_ledger(fake):
    _gone(fake, handbook.NS, "handbook.md")


def _part_deleted(fake):
    fake.docs = {k: d for k, d in fake.docs.items() if k[2:] != ("DocumentPart", "s02")}


@pytest.mark.parametrize("docs, back", [
    ([], NEVER_NOTE), ([handbook.verdict("faithful", "s02-c01", answer="overstated")], "Held back by the checks: claim s02-c01 was found overstated")])
@pytest.mark.parametrize("change", [_no_ledger, lambda fake: _two_corpora(fake, handbook.NS), lambda fake: _no_corpus(fake, handbook.NS),
                                    without_the_claim, _part_deleted])
def test_a_check_that_disappears_releases_nothing(change, docs, back):
    fake = rescore(evidenced(*docs))
    assert gate_and_note(fake) == ("insufficient", back)
    held, documents = dict(fake.docs), fake.documents
    change(fake)
    for _ in range(2):
        rescore(fake)
        for name in (ACTION, SIBLING):
            assert gate_and_note(fake, name) == ("insufficient", NOT_FOUND)
            assert assessed(fake, name)[0]["evidenceGate"] == gate_ref("auto-accepted")
        assert gate_and_note(fake, TYPE) == ("auto-accepted", "")
    fake.docs = {k: d for k, d in {**held, **fake.docs}.items() if k[3] != "other"}
    fake.documents = documents
    rescore(fake)
    assert gate_and_note(fake) == ("insufficient", back)
    for v in handbook.verdicts():
        fake._put(v)
    rescore(fake)
    assert gate_and_note(fake) == ("auto-accepted", "")


def test_what_a_fault_held_back_waits_for_a_check_or_a_person(monkeypatch):
    fake = added(evidenced(), "new", claim="s09-c01")       # no ledger has its claim, but there is a ledger
    with monkeypatch.context() as m:
        failing(m, fake, "list", is_verdict)
        rescore(fake)
    assert gate_and_note(fake, "new") == ("insufficient", HELD_UNREAD)
    rescore(fake)
    assert gate_and_note(fake, "new") == ("insufficient", NOT_FOUND)


def test_without_any_ledger_a_failed_list_of_verdicts_is_no_fault_of_the_checks(monkeypatch):
    fake = without_a_ledger(evidenced())
    with monkeypatch.context() as m:
        failed = failing(m, fake, "list", is_verdict)
        rescore(fake)
        assert len(failed) == 1 and gate_and_note(fake) == ("auto-accepted", "")
        assert "has no ledger for its current version" in corpus_assessment(fake)[1]
    rescore(fake)
    assert gate_and_note(fake) == ("auto-accepted", "")


def test_without_any_ledger_a_failed_list_of_verdicts_releases_nothing(monkeypatch):
    fake = rescore(evidenced())
    _no_ledger(fake)
    failing(monkeypatch, fake, "list", is_verdict)
    for _ in range(2):
        rescore(fake)
        assert gate_and_note(fake) == ("insufficient", NOT_FOUND)


def _ledger_refused(fake, ns, file):
    """Chthonios answers 403 for the ledger, which `document` gives as None, as it does a missing one."""
    _gone(fake, ns, file)
    fake.refused.add((ns, f"{file}.{hashlib.sha256(fake.documents[(ns, file)]).hexdigest()[:8]}.ledger.json"))


@pytest.mark.parametrize("change", [_malformed, _refused, _ledger_refused, lambda *given: None])
def test_one_ledger_that_is_not_absent_keeps_the_checks_unread(monkeypatch, change):
    fake = members("ab")
    _gone(fake, "n", "a.md")
    change(fake, "n", "b.md")
    failing(monkeypatch, fake, "list", is_verdict)
    assert member_gates(fake, "ab") == ["insufficient", "insufficient"]
    assert member_note(fake, "a").endswith(HELD_UNREAD)


def test_a_ledger_that_cannot_be_looked_for_again_keeps_the_checks_unread(monkeypatch):
    fake = without_a_ledger(evidenced())
    failing(monkeypatch, fake, "list", is_verdict)
    failing(monkeypatch, fake, "absent", is_ledger)
    rescore(fake)
    assert gate_and_note(fake) == ("insufficient", HELD_UNREAD)


def test_a_statement_changed_in_a_claim_never_checked_keeps_its_acceptance():
    fake = accepted_before(evidenced())
    edited(fake, ACTION, 2)
    fake.get(CTX_API, handbook.NS, "Statement", ACTION)["spec"]["object"] = "something else"
    rescore(fake)
    assert gate_and_note(fake) == ("auto-accepted", "")


@pytest.mark.parametrize("status, others", [("rejected", "insufficient"), ("draft", "insufficient"), ("accepted", "auto-accepted")])
def test_a_new_statement_that_a_person_did_not_accept_holds_back_its_unchecked_claim(status, others):
    fake = added(accepted_before(evidenced()), "new")
    decide(fake, "new", status)
    rescore(fake)
    assert gate_and_note(fake)[0] == others and assessed(fake, "new")[2] == status


def test_a_ledger_removed_on_purpose_has_a_way_out():
    fake = rescore(evidenced())
    _no_ledger(fake)
    rescore(fake)
    assert gate_and_note(fake) == ("insufficient", NOT_FOUND)
    for d in fake.list(EV_API, handbook.NS, "Assessment"):
        fake.delete(EV_API, handbook.NS, "Assessment", d["metadata"]["name"])
    rescore(fake)
    assert gate_and_note(fake) == ("auto-accepted", "")


def test_a_ledger_removed_on_purpose_after_a_check_is_released_in_one_order():
    fake = rescore(evidenced(*handbook.verdicts("contradicted", "incomplete")))
    _no_ledger(fake)

    def without(kind):
        for d in fake.list(EV_API, handbook.NS, kind):
            fake.delete(EV_API, handbook.NS, kind, d["metadata"]["name"])
        return gate_and_note(rescore(fake))
    assert without("Assessment") == ("insufficient", NOT_FOUND)     # the Verdicts still tell that the ledger is lost
    assert without("Verdict") == ("insufficient", NOT_FOUND)        # and that rescore left an evidenceGate
    assert without("Assessment") == ("auto-accepted", "")


def test_a_rescore_while_a_claims_assessments_are_deleted_holds_it_back_again():
    fake = rescore(evidenced(*handbook.verdicts("contradicted", "incomplete")))
    _no_ledger(fake)
    for v in fake.list(EV_API, handbook.NS, "Verdict"):
        fake.delete(EV_API, handbook.NS, "Verdict", v["metadata"]["name"])
    fake.delete(EV_API, handbook.NS, "Assessment", f"{ACTION}-assessment")
    rescore(fake)               # the one that deleting the Verdicts starts
    for name in (ACTION, SIBLING):
        assert gate_and_note(fake, name) == ("insufficient", NOT_FOUND)
        assert assessed(fake, name)[0]["evidenceGate"] == gate_ref("auto-accepted")
    for a in fake.list(EV_API, handbook.NS, "Assessment"):
        fake.delete(EV_API, handbook.NS, "Assessment", a["metadata"]["name"])
    rescore(fake)
    assert gate_and_note(fake) == gate_and_note(fake, SIBLING) == ("auto-accepted", "")


# A verdict's target is its namespace, and one rescore runs at a time

NAMESPACE = {"apiVersion": "iac.chthonios.org/v1", "kind": "Namespace", "name": handbook.NS}


def test_a_namespace_target_rescores_the_namespace():
    fake = evidenced(handbook.verdict("faithful", "s02-c01", answer="overstated"))
    Rescorer(fake, Method.default()).rescore(NAMESPACE)
    assert assessed(fake, ACTION)[0]["gate"]["name"] == "insufficient"
    assert corpus_assessment(fake)[0]["claimsChecked"] == 1


def heard(doc, verb="update"):
    m = doc["metadata"]
    told = {"verb": verb, "kind": doc["kind"], "api-version": doc["apiVersion"], "namespace": m["namespace"], "name": m["name"]}
    return targets(json.dumps(doc), {f"x-chth-iac-event-{k}": v for k, v in told.items()})


def test_a_changed_statement_is_rescored_from_checks_read_after_the_write():
    fake = evidenced(*handbook.verdicts())
    r = Rescorer(fake, Method.default())
    r.rescore(ref(CTX_API, handbook.NS, "Statement", ACTION))
    assert gate_and_note(fake) == ("auto-accepted", "")
    edited(fake, ACTION, 2)
    (target,) = heard(fake.get(CTX_API, handbook.NS, "Statement", ACTION))
    r.rescore(target)
    assert gate_and_note(fake) == gate_and_note(fake, SIBLING) == ("insufficient", STALE_NOTE)


def test_a_new_pair_of_competing_classes_counts_in_the_rescore_that_its_write_starts():
    person, individual = cls("foaf", "Person"), cls("vcard", "Individual")
    fake = FakeChthonios([stmt("alice-person", ALICE, RDF_TYPE, person), stmt("alice-individual", ALICE, RDF_TYPE, individual),
                          evidence("e1", "corpus-verbatim", source="s3"), link("e1", "supports", sref("alice-person")),
                          evidence("e2", "model"), link("e2", "supports", sref("alice-individual"))])
    r = Rescorer(fake, Method.default())

    def margin():
        return fake.get(EV_API, NS, "Assessment", "alice-person-assessment")["spec"]["eval"]["margin"]
    r.rescore(sref("alice-person"))
    assert margin() == pytest.approx(0.9)
    pair = stmt("pair", individual, COMPETES, person)
    pair["metadata"]["annotations"] = {CLAIM: "c1"}
    fake._put(pair)
    (target,) = heard(pair, "create")
    r.rescore(target)
    assert margin() == pytest.approx(0.5)


def test_eval_hears_nothing_that_it_writes():
    """The server merges annotations, so a status that was loaded with a claim keeps it when eval writes the gate."""
    fake = evidenced(handbook.verdict("faithful", "s02-c01", answer="overstated"))
    written, deleted = [], []
    apply, delete = fake.apply, fake.delete

    def applying(docs):
        written.extend(docs)
        apply(docs)

    def deleting(api, ns, kind, name):
        deleted.append(fake.get(api, ns, kind, name))
        delete(api, ns, kind, name)
    fake.apply, fake.delete = applying, deleting
    rescore(fake)
    for v in handbook.verdicts():
        fake._put(v)
    gap = fake.list(EV_API, handbook.NS, "CorpusGap")[0]
    fake._put({**gap, "metadata": {**gap["metadata"], "name": "an-earlier-gap"}})
    rescore(fake)               # the gates change, and a gap closes
    assert {d["kind"] for d in written} == {"Method", "Assessment", "Statement", "CorpusAssessment", "CorpusGap"}
    assert {d["kind"] for d in deleted} == {"CorpusGap"}
    for d in written + deleted:
        merged = {**d, "metadata": {**d["metadata"], "annotations": {CLAIM: "s02-c01"}}}
        for verb in ("create", "update", "patch", "delete"):
            assert heard(d, verb) == heard(merged, verb) == [], (verb, d["kind"], d["metadata"]["name"])


class Overlapping(FakeChthonios):
    """Records which thread each read begins and ends in. The first read waits a moment for another thread to begin one."""

    def __init__(self, docs):
        super().__init__(docs)
        self.log, self.began, self.joined = [], threading.Event(), threading.Event()

    def statements(self, ns=None, **where):
        me = threading.current_thread().name
        self.log.append((me, "in"))
        if self.began.is_set() and me != self.log[0][0]:
            self.joined.set()
        elif not self.began.is_set():
            self.began.set()
            self.joined.wait(0.3)
        found = super().statements(ns, **where)
        self.log.append((me, "out"))
        return found


@pytest.mark.parametrize("second", ["namespace", "statement"])
def test_two_rescores_do_not_overlap(second):
    fake = Overlapping([stmt("t", ALICE, "likes", "tea"), evidence("e1", "corpus-verbatim", source="s3"), link("e1", "supports", sref("t"))])
    r = Rescorer(fake, Method.default())
    calls = {"namespace": lambda: r.rescore_namespace(NS), "statement": lambda: r.rescore(sref("t"))}
    a = threading.Thread(target=calls["namespace"], name="a")
    b = threading.Thread(target=calls[second], name="b")
    a.start()
    assert fake.began.wait(10)
    b.start()
    for t in (a, b):
        t.join(10)
        assert not t.is_alive()
    names = [n for n, _ in fake.log]
    assert set(names) == {"a", "b"} and names == sorted(names)


# One resource that can't be stored or read stops no other

LONG = "l" * 118    # its Assessment's name is 129 characters long, and the server's limit is 128


def backed(*names, **more):
    """Statements that one quotation backs, so each is auto-accepted on its own."""
    return [evidence("e1", "corpus-verbatim", source="s3")] + [d for n in names for d in (
        claimed(stmt(n, ref(OWL, NS, "Thing", n), "likes", "tea"), **more), link("e1", "supports", sref(n)))]


def claimed(doc, claim=None):
    if claim:
        doc["metadata"]["annotations"] = {CLAIM: claim}
    return doc


def names_of(fake, kind="Assessment"):
    return {d["metadata"]["name"] for d in fake.list(EV_API, NS, kind)}


def status_of(fake, name):
    found = fake.get(CTX_API, NS, "Statement", f"{name}-status")
    return found and found["spec"]["object"]["name"]


def gate_status(name, gate, concept_ns="eval"):
    return stmt(f"{name}-status", sref(name), STATUS, ref("skos.chthonios.org/v1", concept_ns, "Concept", gate))


def test_a_statement_that_cant_be_stored_stops_no_other():
    fake, faults = FakeChthonios(backed("a", LONG, "z")), []
    assert Rescorer(fake, Method.default()).rescore_namespace(NS, faults) == 2
    assert names_of(fake) == {"a-assessment", "z-assessment"}
    assert (status_of(fake, "a"), status_of(fake, LONG), status_of(fake, "z")) == ("auto-accepted", None, "auto-accepted")
    (fault,) = faults
    assert (fault["kind"], fault["name"]) == ("Statement", LONG)
    assert "Assessment" in fault["reason"] and "refused by the schema" in fault["reason"]


def test_a_name_of_117_characters_is_stored():
    fake, faults = FakeChthonios(backed("l" * 117)), []
    Rescorer(fake, Method.default()).rescore_namespace(NS, faults)
    assert faults == [] and names_of(fake) == {"l" * 117 + "-assessment"}


def test_the_rest_of_a_claim_waits_for_a_statement_that_cant_be_stored():
    fake = FakeChthonios(backed("a", LONG, claim="c1"))
    docs = Rescorer(fake, Method.default()).rescore(sref("a"))
    assert [d["metadata"]["name"] for d in of_kind(docs, "Assessment")] == ["a-assessment"]
    a = fake.get(EV_API, NS, "Assessment", "a-assessment")["spec"]
    assert a["eval"]["gate"]["name"] == "insufficient" and "evidenceGate" not in a["eval"]
    assert LONG in a["rdfs"]["comment"]["value"] and status_of(fake, "a") == "insufficient"


@pytest.mark.parametrize("concept_ns, gate, after", [("eval", "auto-accepted", "insufficient"), ("context", "accepted", "accepted")])
def test_only_eval_s_own_acceptance_is_withdrawn_from_a_statement_that_cant_be_stored(concept_ns, gate, after):
    fake = FakeChthonios(backed("a", LONG) + [gate_status(LONG, gate, concept_ns)])
    Rescorer(fake, Method.default()).rescore_namespace(NS)
    assert status_of(fake, LONG) == after


def test_a_statement_that_cant_be_read_stops_no_other():
    bad = evidence("e2", "model", strength="strong")
    fake, faults = FakeChthonios(backed("a", "z") + [stmt("m", ALICE, "likes", "tea"), bad, link("e2", "supports", sref("m"))]), []
    assert Rescorer(fake, Method.default()).rescore_namespace(NS, faults) == 2
    assert names_of(fake) == {"a-assessment", "z-assessment"}
    assert [(f["kind"], f["name"], f["statement"]) for f in faults] == [("Evidence", "e2", "m")] and "strong" in faults[0]["reason"]


def test_a_server_that_fails_still_stops_a_rescore(monkeypatch):
    fake = FakeChthonios(backed("a"))

    def fail(docs):
        request = httpx.Request("POST", "http://chthonios/iac/resources")
        raise httpx.HTTPStatusError("down", request=request, response=httpx.Response(503, request=request))
    monkeypatch.setattr(fake, "apply", fail)
    with pytest.raises(httpx.HTTPStatusError):
        Rescorer(fake, Method.default()).rescore_namespace(NS)


def test_a_gap_that_cant_be_stored_stops_no_other_figure():
    fake, faults = evidenced(), []
    Rescorer(fake, Method.default()).rescore_namespace(handbook.NS)
    for d in fake.list(EV_API, handbook.NS, "CorpusAssessment"):
        fake.delete(EV_API, handbook.NS, "CorpusAssessment", d["metadata"]["name"])
    gaps = [d["metadata"]["name"] for d in fake.list(EV_API, handbook.NS, "CorpusGap")]
    fake.refuses = lambda d: d["metadata"]["name"] == gaps[0]
    Rescorer(fake, Method.default()).rescore_namespace(handbook.NS, faults)
    assert len(fake.list(EV_API, handbook.NS, "CorpusAssessment")) == 1
    assert [(f["kind"], f["name"]) for f in faults] == [("CorpusGap", gaps[0])]


# A Statement that is gone leaves nothing of eval's


def vanishing(fake, name, after):
    """Deletes a Statement right after eval has written the first resource of a kind."""
    apply, done = fake.apply, []

    def applying(docs):
        apply(docs)
        if not done and any(d["kind"] == after for d in docs):
            done.append(fake.delete(CTX_API, NS, "Statement", name))
    fake.apply = applying


@pytest.mark.parametrize("after", ["Assessment", "Statement"])
def test_a_statement_deleted_while_it_is_scored_leaves_nothing(after):
    fake = FakeChthonios(backed("a", "gone", claim="c1"))
    vanishing(fake, "gone", after)
    docs = Rescorer(fake, Method.default()).rescore(sref("a"))
    assert names_of(fake) == {"a-assessment"} and status_of(fake, "gone") is None
    assert not [d for d in docs if "gone" in d["metadata"]["name"]]


def left_over(name, concept_ns="eval", gate="auto-accepted"):
    """What a Statement that is gone can leave: its Assessment and its status."""
    a = {"apiVersion": EV_API, "kind": "Assessment", "metadata": {"name": f"{name}-assessment", "namespace": NS},
         "spec": {"eval": {"assesses": sref(name), "gate": gate_ref("auto-accepted")}}}
    return [a, gate_status(name, gate, concept_ns)]


def test_a_namespace_rescore_clears_what_gone_statements_left():
    records = [{"apiVersion": EV_API, "kind": k, "metadata": {"name": f"{k.lower()}-gone", "namespace": NS}, "spec": {"eval": {}}}
               for k in ("Verdict", "SpotCheck")]
    fake = FakeChthonios(backed("a") + left_over("gone") + left_over("decided", "context", "accepted")
                         + left_over("loaded", "context", "candidate") + records)
    Rescorer(fake, Method.default()).rescore_namespace(NS)
    assert names_of(fake) == {"a-assessment"}
    assert (status_of(fake, "gone"), status_of(fake, "decided"), status_of(fake, "loaded")) == (None, "accepted", "candidate")
    assert names_of(fake, "Verdict") == {"verdict-gone"} and names_of(fake, "SpotCheck") == {"spotcheck-gone"}
    assert {kind for _, _, kind, _ in fake.deleted} == {"Assessment", "Statement"}
    assert {name for _, _, kind, name in fake.deleted if kind == "Statement"} == {"gone-status"}


def test_a_rescore_of_a_gone_statement_removes_eval_s_status_too():
    fake = FakeChthonios(left_over("gone"))
    assert Rescorer(fake, Method.default()).rescore(sref("gone")) == []
    assert fake.list(EV_API, NS, "Assessment") == [] and status_of(fake, "gone") is None


def test_a_corpus_does_not_count_the_assessment_of_a_gone_statement():
    fake = evidenced()
    r = Rescorer(fake, Method.default())
    r.rescore_namespace(handbook.NS)
    (before,) = fake.list(EV_API, handbook.NS, "CorpusAssessment")
    orphan = left_over("gone")[0]
    orphan["metadata"]["namespace"] = handbook.NS
    orphan["spec"]["eval"]["assesses"] = ref(CTX_API, handbook.NS, "Statement", "gone")
    fake._put(orphan)
    r.rescore_namespace(handbook.NS)
    (after,) = fake.list(EV_API, handbook.NS, "CorpusAssessment")
    for figure in ("statementsAssessed", "statementsAccepted"):
        assert after["spec"]["eval"][figure] == before["spec"]["eval"][figure]


# A failure that affects everything is no fault of one Statement


def all_accepted():
    """Two Statements that eval accepted earlier."""
    return backed("a", "z") + [gate_status("a", "auto-accepted"), gate_status("z", "auto-accepted")]


def unchanged(fake):
    return (status_of(fake, "a"), status_of(fake, "z")) == ("auto-accepted", "auto-accepted")


@pytest.mark.parametrize("status", [401, 403, 404, 409, 500, 503])
def test_writes_that_the_server_fails_or_forbids_raise(status):
    fake, faults = FakeChthonios(all_accepted()), []
    fake.refuses, fake.refusal = lambda d: True, status
    with pytest.raises(httpx.HTTPStatusError):
        Rescorer(fake, Method.default()).rescore_namespace(NS, faults)
    assert faults == [] and unchanged(fake)


@pytest.mark.parametrize("status", [400, 413, 422])
def test_when_every_assessment_is_refused_the_rescore_raises_and_withdraws_nothing(status):
    fake, faults = FakeChthonios(all_accepted()), []
    fake.refuses, fake.refusal = lambda d: d["kind"] == "Assessment", status
    with pytest.raises(rescoring.Unusable, match="every Assessment"):
        Rescorer(fake, Method.default()).rescore_namespace(NS, faults)
    assert unchanged(fake) and fake.deleted == []


@pytest.mark.parametrize("status", [400, 403])
def test_a_shared_listing_that_is_refused_raises(monkeypatch, status):
    fake, faults = FakeChthonios(all_accepted()), []
    failing(monkeypatch, fake, "list", lambda api, ns, kind: kind == "Heuristic", status)
    with pytest.raises(httpx.HTTPStatusError):
        Rescorer(fake, Method.default()).rescore_namespace(NS, faults)
    assert faults == [] and unchanged(fake)


def test_one_heuristic_that_cant_be_read_raises_and_is_named():
    bad = {"apiVersion": EV_API, "kind": "Heuristic", "metadata": {"name": "bad-one", "namespace": "eval"}, "spec": {"eval": {"weight": "heavy"}}}
    fake = FakeChthonios(all_accepted() + [bad])
    with pytest.raises(rescoring.Unusable, match="Heuristic eval/bad-one"):
        Rescorer(fake, Method.default()).rescore_namespace(NS)
    assert unchanged(fake)


def test_a_reply_that_isnt_json_raises():
    def page(request):
        return httpx.Response(200, text="<html>Sign in</html>", headers={"Content-Type": "text/html"})
    client = Chthonios("http://iac.test/iac", http=httpx.Client(transport=httpx.MockTransport(page)))
    with pytest.raises(NotChthonios):
        Rescorer(client, Method.default()).rescore_namespace(NS)


# What a Statement at fault leaves in the figures


def test_the_corpus_leaves_out_of_the_accepted_a_statement_that_is_at_fault():
    fake, faults = evidenced(*handbook.verdicts()), []
    r = Rescorer(fake, Method.default())
    r.rescore_namespace(handbook.NS)
    (before,) = fake.list(EV_API, handbook.NS, "CorpusAssessment")
    name = f"{ACTION}-assessment"
    assert fake.get(EV_API, handbook.NS, "Assessment", name)["spec"]["eval"]["gate"]["name"] == "auto-accepted"
    fake.refuses = lambda d: d["kind"] == "Assessment" and d["metadata"]["name"] == name
    r.rescore_namespace(handbook.NS, faults)
    (after,) = fake.list(EV_API, handbook.NS, "CorpusAssessment")
    held = [d for d in fake.list(EV_API, handbook.NS, "Assessment") if d["spec"]["eval"]["gate"]["name"] == "auto-accepted"]
    assert fake.get(EV_API, handbook.NS, "Assessment", name) is not None      # the old record stays
    assert after["spec"]["eval"]["statementsAccepted"] == len(held) - 1 < before["spec"]["eval"]["statementsAccepted"]
    assert "1 Statement" in after["spec"]["rdfs"]["comment"]["value"]


def test_a_refused_rewrite_of_a_held_statement_is_a_fault():
    fake, faults, seen = FakeChthonios(backed("a", LONG, claim="c1") + backed("z")[1:]), [], []

    def refuses(d):
        if d["kind"] != "Assessment":
            return False
        seen.append(d["metadata"]["name"])
        name = d["metadata"]["name"]
        return len(name) > 128 or (name == "a-assessment" and seen.count(name) > 2)
    fake.refuses = refuses
    assert Rescorer(fake, Method.default()).rescore_namespace(NS, faults) == 1
    assert ("Statement", "a") in [(f["kind"], f["name"]) for f in faults]


def test_a_corpus_fault_names_the_corpus():
    fake, faults = evidenced(), []
    (corpus,) = fake.list(EV_API, handbook.NS, "Corpus")
    odd = {"apiVersion": EV_API, "kind": "Assessment", "metadata": {"name": "odd-assessment", "namespace": handbook.NS}, "spec": {}}
    fake._put(odd)      # no figures can be made of this
    Rescorer(fake, Method.default()).rescore_namespace(handbook.NS, faults)
    assert [(f["kind"], f["name"]) for f in faults] == [("Corpus", corpus["metadata"]["name"])]


# Which resource is at fault


@pytest.mark.parametrize("break_it", [lambda d: d["metadata"].update(annotations=["not", "a", "map"]),
                                      lambda d: d["spec"]["subject"].update(name=5)])
def test_a_statement_whose_own_data_is_wrong_is_named(break_it):
    bad = stmt("m", ALICE, RDF_TYPE, cls("foaf", "Person"))
    bad = json.loads(json.dumps(bad))
    break_it(bad)
    fake, faults = FakeChthonios(backed("a") + [bad, evidence("e2", "model"), link("e2", "supports", sref("m"))]), []
    assert Rescorer(fake, Method.default()).rescore_namespace(NS, faults) == 1
    assert [(f["kind"], f["name"]) for f in faults] == [("Statement", "m")] and names_of(fake) == {"a-assessment"}


@pytest.mark.parametrize("spec", [{"eval": "text"}, {"eval": {"strength": [1, 2], "basedOn": ref(EV_API, "eval", "Basis", "model")}}])
def test_evidence_that_cant_be_read_is_named_with_the_statement_it_holds_back(spec):
    bad = {"apiVersion": EV_API, "kind": "Evidence", "metadata": {"name": "e2", "namespace": NS}, "spec": spec}
    fake, faults = FakeChthonios(backed("a") + [stmt("m", ALICE, "likes", "tea"), bad, link("e2", "supports", sref("m"))]), []
    Rescorer(fake, Method.default()).rescore_namespace(NS, faults)
    assert [(f["kind"], f["name"], f["statement"]) for f in faults] == [("Evidence", "e2", "m")]


# Gone needs two reads that agree


def test_one_missing_reply_deletes_nothing(monkeypatch):
    fake, missed = FakeChthonios(all_accepted()), set()
    r = Rescorer(fake, Method.default())
    r.rescore_namespace(NS)
    read = fake.get

    def flaky(api, ns, kind, name):
        if api == CTX_API and name in ("a", "z") and name not in missed:
            missed.add(name)
            return None
        return read(api, ns, kind, name)
    monkeypatch.setattr(fake, "get", flaky)
    assert r.rescore_namespace(NS) == 2
    assert fake.deleted == [] and missed == {"a", "z"}


def test_a_statement_that_is_gone_is_not_counted_as_rescored():
    fake = FakeChthonios(backed("a") + [link("e1", "supports", sref("gone"))])
    assert Rescorer(fake, Method.default()).rescore_namespace(NS) == 1


# A status is read just before it is written


@pytest.mark.parametrize("names", [(LONG, "z"), ("a", "z")])
def test_a_status_that_a_person_sets_during_a_rescore_stays(monkeypatch, names):
    first, other = names
    old = [gate_status(first, "auto-accepted")] if first == LONG else []
    fake = FakeChthonios(backed(*names) + old)
    apply = fake.apply

    def meanwhile(docs):
        apply([d for d in docs if d["metadata"]["name"] != f"{LONG}-assessment"])
        # Long names: while the other is scored. Otherwise: after the status was read, as its Assessment is stored.
        if any(d["metadata"]["name"] == f"{other if first == LONG else first}-assessment" for d in docs):
            fake._put(gate_status(first, "accepted", "context"))
        apply([d for d in docs if d["metadata"]["name"] == f"{LONG}-assessment"])
    monkeypatch.setattr(fake, "apply", meanwhile)
    Rescorer(fake, Method.default()).rescore_namespace(NS, [])
    assert status_of(fake, first) == "accepted"


# A rescore that stops says why, and still clears what is gone


def test_when_every_assessment_is_refused_the_leftovers_are_still_cleared():
    fake = FakeChthonios(backed(LONG) + left_over("gone"))
    with pytest.raises(rescoring.Unusable) as stopped:
        Rescorer(fake, Method.default()).rescore_namespace(NS)
    assert fake.get(EV_API, NS, "Assessment", "gone-assessment") is None
    assert [(f["kind"], f["name"]) for f in stopped.value.faults] == [("Statement", LONG)]

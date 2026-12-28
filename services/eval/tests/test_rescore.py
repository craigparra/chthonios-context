import threading
from types import SimpleNamespace

import httpx
import pytest

import handbook
from eval_service import rescore as rescoring
from eval_service.model import Method
from eval_service.refs import COMPETES, CTX_API, EV_API, REFUTES, RDF_TYPE, STATUS, SUPPORTS
from eval_service.rescore import Rescorer
from fake_client import FakeChthonios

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
    assert m["spec"]["eval"]["version"] == "2.1.0" and '"max_depth": 5' in m["spec"]["eval"]["parameters"]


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
    assert fake.get(EV_API, "eval", "Method", "default")["spec"]["eval"]["version"] == "2.1.0"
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


# Method 2.1.0: the gate the checks would give is reported, and changes nothing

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


def assessed(fake, name):
    s = fake.get(EV_API, handbook.NS, "Assessment", f"{name}-assessment")["spec"]
    status = fake.get(CTX_API, handbook.NS, "Statement", f"{name}-status")["spec"]["object"]["name"]
    return s["eval"], s.get("rdfs", {}).get("comment", {}).get("value", ""), status


def test_a_failed_claim_keeps_its_gate_and_has_a_checked_gate():
    fake = evidenced(handbook.verdict("faithful", "s02-c01", answer="overstated"))
    r = Rescorer(fake, Method.default())
    r.rescore_namespace(handbook.NS)
    e, note, status = assessed(fake, ACTION)
    assert (e["gate"]["name"], status) == ("auto-accepted", "auto-accepted")
    assert e["checkedGate"] == ref("skos.chthonios.org/v1", "eval", "Concept", "insufficient")
    assert note == "The checks would make it insufficient: claim s02-c01 was found overstated"
    (a,) = fake.list(EV_API, handbook.NS, "CorpusAssessment")
    differing = [d for d in fake.list(EV_API, handbook.NS, "Assessment") if "checkedGate" in d["spec"]["eval"]]
    assert a["spec"]["eval"]["gatesDiffering"] == len(differing) > 1

    for v in handbook.verdicts():
        fake._put(v)
    r.rescore_namespace(handbook.NS)
    e, note, status = assessed(fake, ACTION)
    assert (e["gate"]["name"], status, note) == ("auto-accepted", "auto-accepted", "")
    assert "checkedGate" not in e
    (a,) = fake.list(EV_API, handbook.NS, "CorpusAssessment")
    assert a["spec"]["eval"]["gatesDiffering"] == 3     # the Statements of s03-c10, which has a gap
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
                                         "The checks would make it insufficient: claim s02-c01 was found overstated")


def test_a_statement_held_back_with_its_claim_has_no_checked_gate():
    fake = evidenced(handbook.verdict("faithful", "s02-c01", answer="overstated"))
    weak = "provision-notify-trust-sh-bearer-supplier"
    fake.get(EV_API, handbook.NS, "Evidence", f"e-{weak}")["spec"]["eval"].update(basedOn=ref(EV_API, "eval", "Basis", "corpus-inferred"))
    Rescorer(fake, Method.default()).rescore_namespace(handbook.NS)
    e, note, status = assessed(fake, ACTION)
    assert (e["gate"]["name"], status) == ("insufficient", "insufficient")
    assert "checkedGate" not in e
    assert note == f"Held back with the rest of its claim, because these are not accepted: {weak}"


def test_the_checks_change_no_gate():
    def results(*verdicts):
        fake = evidenced(*verdicts, inferred=("s02-c01", "s02-c02"))
        Rescorer(fake, Method.default()).rescore_namespace(handbook.NS)
        found = {d["metadata"]["name"]: dict(d["spec"]["eval"]) for d in fake.list(EV_API, handbook.NS, "Assessment")}
        differing = [e.pop("checkedGate", None) for e in found.values()]
        statuses = {d["metadata"]["name"]: d for d in fake.list(CTX_API, handbook.NS, "Statement") if d["metadata"]["name"].endswith("-status")}
        return found, statuses, sum(d is not None for d in differing)
    before, statuses, none = results()
    after, statuses_after, some = results(*handbook.verdicts("contradicted", "incomplete"))
    assert (before, statuses) == (after, statuses_after)
    assert {e["gate"]["name"] for e in before.values()} == {"auto-accepted", "escalated", "insufficient"}
    assert none == 0 and some > 50


def test_a_type_has_no_checked_gate():
    fake = evidenced(*handbook.verdicts("contradicted", "incomplete"))
    Rescorer(fake, Method.default()).rescore_namespace(handbook.NS)
    e, note, _ = assessed(fake, TYPE)
    assert e["gate"]["name"] == "auto-accepted" and "checkedGate" not in e and note == ""
    assert "checkedGate" in assessed(fake, ACTION)[0]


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


def test_verdicts_that_cannot_be_listed_change_no_gate(monkeypatch, caplog):
    weak = ("s02-c01", "s02-c02")
    plain = evidenced(inferred=weak)
    expected, comments, statuses = rescored(plain)
    fake = evidenced(*handbook.verdicts("contradicted", "incomplete"), inferred=weak)
    failed = failing(monkeypatch, fake, "list", is_verdict)
    evals, said, after = rescored(fake)
    assert (evals, after) == (expected, statuses)
    for name, comment in said.items():
        ends = "" if "-rdf-type-" in name else UNREAD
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
    fake = evidenced(*handbook.verdicts())
    failed = failing(monkeypatch, fake, "list", is_verdict)
    r, target = Rescorer(fake, Method.default()), ref(CTX_API, handbook.NS, "Statement", ACTION)
    r.rescore(target)
    r.rescore(target)
    assert len(failed) == 1 and assessed(fake, ACTION)[1:] == (UNREAD, "auto-accepted")
    monkeypatch.setattr(rescoring, "CORPUS_TTL", 0.0)
    r.rescore(target)
    assert len(failed) == 2


def test_a_source_that_cannot_be_read_touches_only_its_own_statement(monkeypatch, caplog):
    expected, comments, statuses = rescored(evidenced(odd()))
    plain = evidenced(odd())
    failed = failing(monkeypatch, plain, "get", is_odd_source, 403)
    evals, said, after = rescored(plain)
    assert (evals, after) == (expected, statuses)
    assert said == comments | {"odd-assessment": UNREAD} and comments["odd-assessment"] == ""
    assert len(failed) == 1 and len([r for r in caplog.records if r.exc_info]) == 1
    e, note = corpus_assessment(plain)
    assert e["unitsClaimed"] == 21 and "checks have not run" in note


def test_a_source_that_cannot_be_read_beside_verdicts_changes_no_gate(monkeypatch):
    expected, _, statuses = rescored(evidenced(odd()))
    fake = evidenced(odd(), *handbook.verdicts("contradicted", "incomplete"))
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
    fake = bare(*handbook.verdicts("contradicted", "incomplete"))
    listed, got = failing(monkeypatch, fake, "list", is_verdict), failing(monkeypatch, fake, "get", is_odd_source, 403)
    assert rescored(fake) == expected
    assert (listed, got) == ([], []) and not any(UNREAD in c for c in expected[1].values())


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
    assert not any("checkedGate" in e for e in evals.values()) and set(comments.values()) == {""}
    assert evals[f"{ACTION}-assessment"]["gate"]["name"] == "auto-accepted"
    assert fake.list(EV_API, handbook.NS, "CorpusAssessment") == []


def test_a_corpus_that_lapses_before_the_checks_is_not_read_again(monkeypatch):
    target = ref(CTX_API, handbook.NS, "Statement", ACTION)

    def written(fake):
        docs = Rescorer(fake, Method.default()).rescore(target)
        measured = [{k: v for k, v in d["spec"]["eval"].items() if k != "checkedGate"} for d in of_kind(docs, "Assessment")]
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
    assert "checkedGate" in assessed(fake, ACTION)[0]


# A verdict's target is its namespace, and one rescore runs at a time

NAMESPACE = {"apiVersion": "iac.chthonios.org/v1", "kind": "Namespace", "name": handbook.NS}


def test_a_namespace_target_rescores_the_namespace():
    fake = evidenced(handbook.verdict("faithful", "s02-c01", answer="overstated"))
    Rescorer(fake, Method.default()).rescore(NAMESPACE)
    assert assessed(fake, ACTION)[0]["checkedGate"]["name"] == "insufficient"
    assert corpus_assessment(fake)[0]["claimsChecked"] == 1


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

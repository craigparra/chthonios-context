import pytest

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
    assert m["spec"]["eval"]["version"] == "2.0.0" and '"max_depth": 5' in m["spec"]["eval"]["parameters"]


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
    assert fake.get(EV_API, "eval", "Method", "default")["spec"]["eval"]["version"] == "2.0.0"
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

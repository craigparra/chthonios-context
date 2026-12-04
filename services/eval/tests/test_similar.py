from fastapi.testclient import TestClient

from eval_service.app import create_app
from eval_service.refs import CTX_API, EV_API, RDF_TYPE, SUPPORTS, ref, ref_key
from eval_service.similar import SAME_AS, Similar
from eval_service.worker import Debouncer
from fake_client import FakeChthonios

OWL = "owl.chthonios.org/v1"
PERSON = ref(OWL, "foaf", "Class", "Person")


def thing(ns, name):
    return ref(OWL, ns, "Thing", name)


def stmt(ns, name, s, p, o):
    return {"apiVersion": CTX_API, "kind": "Statement", "metadata": {"name": name, "namespace": ns},
            "spec": {"subject": s, "predicate": p, "object": o}}


def ev(ns, name, basis, comment="c"):
    return {"apiVersion": EV_API, "kind": "Evidence", "metadata": {"name": name, "namespace": ns},
            "spec": {"rdfs": {"comment": {"value": comment, "language": "en"}},
                     "eval": {"basedOn": ref(EV_API, "eval", "Basis", basis), "sourceKey": f"{ns}-src"}}}


def link(ns, e, target_ns, target):
    return stmt(ns, f"{e}-supports-{target}", ref(EV_API, ns, "Evidence", e), SUPPORTS, ref(CTX_API, target_ns, "Statement", target))


def assessment(ns, target, gate):
    return {"apiVersion": EV_API, "kind": "Assessment", "metadata": {"name": f"{target}-assessment", "namespace": ns},
            "spec": {"eval": {"gate": ref("skos.chthonios.org/v1", "eval", "Concept", gate)}}}


T = stmt("acme", "t", thing("acme", "alice"), RDF_TYPE, PERSON)
TREF = ref(CTX_API, "acme", "Statement", "t")


def find(*docs):
    return Similar(FakeChthonios([T, *docs])).find(TREF)


def test_same_claim_elsewhere():
    (c,) = find(stmt("hr", "u", thing("acme", "alice"), RDF_TYPE, PERSON), ev("hr", "e9", "corpus-verbatim", "Alice is staff"), link("hr", "e9", "hr", "u"))
    assert c["via"] == "same-claim" and c["evidence"] == ref(EV_API, "hr", "Evidence", "e9")
    assert c["statement"] == ref(CTX_API, "hr", "Statement", "u") and c["link"] == "supports"
    assert c["suggestedStrength"] == 1.0 and c["basis"] == "corpus-verbatim" and c["comment"] == "Alice is staff"


def test_same_entity_via_same_as():
    (c,) = find(stmt("hr", "alias", thing("hr", "alice2"), SAME_AS, thing("acme", "alice")),
                stmt("hr", "u", thing("hr", "alice2"), RDF_TYPE, PERSON), ev("hr", "e9", "web"), link("hr", "e9", "hr", "u"))
    assert c["via"] == "same-entity" and c["suggestedStrength"] == 1.0


def test_pattern_needs_an_auto_accepted_statement():
    cands = find(stmt("acme", "b", thing("acme", "bob"), RDF_TYPE, PERSON), assessment("acme", "b", "auto-accepted"),
                 ev("acme", "e1", "heuristic-basis"), link("acme", "e1", "acme", "b"),
                 ev("acme", "e2", "model"), link("acme", "e2", "acme", "b"),
                 stmt("acme", "c", thing("acme", "carol"), RDF_TYPE, PERSON), assessment("acme", "c", "insufficient"),
                 ev("acme", "e3", "corpus-verbatim"), link("acme", "e3", "acme", "c"))
    assert [(c["via"], c["evidence"]["name"], c["suggestedStrength"]) for c in cands] == [("pattern", "e1", 0.4)]


def test_already_linked_evidence_excluded():
    cands = find(stmt("hr", "u", thing("acme", "alice"), RDF_TYPE, PERSON), ev("hr", "e9", "corpus-verbatim"),
                 link("hr", "e9", "hr", "u"),
                 stmt("acme", "e9-supports-t", ref(EV_API, "hr", "Evidence", "e9"), SUPPORTS, TREF))
    assert cands == []


def test_missing_target_is_empty():
    assert Similar(FakeChthonios([])).find(TREF) == []


def test_similar_endpoint():
    class S:
        def find(self, target):
            return [{"via": "same-claim", "target": ref_key(target)}]

    client = TestClient(create_app(None, Debouncer(60, lambda t: None), similar=S()))
    r = client.get("/similar", params={"namespace": "acme", "statement": "t"})
    assert r.status_code == 200
    assert r.json() == {"statement": TREF, "candidates": [{"via": "same-claim", "target": ref_key(TREF)}]}

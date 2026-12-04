import json

from eval_service.events import targets
from eval_service.refs import CTX_API, EV_API, SUPPORTS

T = {"namespace": "acme", "apiVersion": CTX_API, "kind": "Statement", "name": "t"}
LINK = {"apiVersion": CTX_API, "kind": "Statement", "metadata": {"name": "l", "namespace": "acme"},
        "spec": {"subject": {"namespace": "acme", "apiVersion": EV_API, "kind": "Evidence", "name": "e1"},
                 "predicate": SUPPORTS, "object": T}}
H = {"x-chth-iac-event-kind": "Statement", "x-chth-iac-event-verb": "create"}


def test_plain_and_wrapped_bodies():
    assert targets(LINK, H) == [T]
    assert targets({"body": LINK, "headers": {}}, H) == [T]
    assert targets(json.dumps(LINK), H) == [T]
    assert targets(json.dumps(LINK).encode(), H) == [T]


def test_non_eval_ignored():
    other = json.loads(json.dumps(LINK))
    other["spec"]["predicate"] = {"namespace": "foaf", "apiVersion": "rdf.chthonios.org/v1", "kind": "Property", "name": "knows"}
    assert targets(other, H) == []
    assert targets({"kind": "Person", "spec": {}}, H) == []
    assert targets("not json", H) == []
    assert targets(None, H) == []


def test_evidence_chain_target():
    chain = json.loads(json.dumps(LINK))
    chain["spec"]["object"] = {"namespace": "acme", "apiVersion": EV_API, "kind": "Evidence", "name": "e0"}
    assert targets(chain, H) == [chain["spec"]["object"]]


def test_object_namespace_defaults_to_the_link():
    bare = json.loads(json.dumps(LINK))
    del bare["spec"]["object"]["namespace"]
    assert targets(bare, H) == [T]

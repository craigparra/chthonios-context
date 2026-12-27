import json

import pytest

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


def test_reads_are_ignored():
    for verb in ("list", "get", "execute"):
        assert targets(LINK, {**H, "x-chth-iac-event-verb": verb}) == [], verb


def test_writes_count():
    for verb in ("create", "update", "patch", "delete", "CREATE"):
        assert targets(LINK, {**H, "x-chth-iac-event-verb": verb}) == [T], verb


def test_missing_verb_counts():
    assert targets(LINK, {}) == [T]


CORPUS = {"apiVersion": "iac.chthonios.org/v1", "kind": "Namespace", "name": "acme"}


def resource(kind, ns="acme", api=EV_API):
    return {"apiVersion": api, "kind": kind, "metadata": {"name": "r", **({"namespace": ns} if ns else {})}, "spec": {"eval": {}}}


def headers(kind="Verdict", verb="create", ns="acme", api=EV_API):
    h = {"kind": kind, "verb": verb, "api-version": api, "namespace": ns, "name": "r"}
    return {f"x-chth-iac-event-{k}": v for k, v in h.items() if v}


@pytest.mark.parametrize("verb", ["create", "update", "patch", "delete", "DELETE"])
def test_a_verdict_written_gives_its_namespace(verb):
    v, h = resource("Verdict"), headers(verb=verb)
    for body in (v, {"body": v, "headers": {}}, json.dumps(v), json.dumps({"body": v}).encode()):
        assert targets(body, h) == [CORPUS]


@pytest.mark.parametrize("body", [None, b"", "null", "not json", {}, {"body": None}])
def test_a_verdict_told_only_by_headers(body):
    assert targets(body, headers(verb="delete")) == [CORPUS]
    for verb in ("get", "list", None):      # only for a write
        assert targets(body, headers(verb=verb)) == [], verb
    assert targets(body, headers(verb="delete", api="other.example.org/v1")) == []
    assert targets(body, headers("Assessment", verb="delete")) == []


def test_a_verdict_read_is_ignored():
    for verb in ("list", "get"):
        assert targets(resource("Verdict"), headers(verb=verb)) == [], verb


def test_a_verdict_of_another_group_is_ignored():
    other = "other.example.org/v1"
    assert targets(resource("Verdict", api=other), headers(api=other)) == []


def test_a_verdict_without_a_namespace_is_ignored():
    assert targets(resource("Verdict", ns=None), headers(ns=None)) == []
    assert targets(None, headers(verb="delete", ns=None)) == []


@pytest.mark.parametrize("metadata", ["acme", ["acme"], 1, None])
def test_a_verdict_whose_metadata_is_not_a_mapping_is_ignored(metadata):
    assert targets({**resource("Verdict"), "metadata": metadata}, headers()) == []


@pytest.mark.parametrize("kind", ["Assessment", "CorpusAssessment", "CorpusGap"])
def test_what_eval_writes_is_ignored(kind):
    for verb in ("create", "update", "delete"):
        assert targets(resource(kind), headers(kind, verb)) == []

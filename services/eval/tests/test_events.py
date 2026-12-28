import json

import pytest

from eval_service.events import targets
from eval_service.refs import CLAIM, CTX_API, EV_API, REFUTES, STATUS, SUPPORTS, gate_ref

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


def claimed(claim="s01-c01", predicate="likes", obj="tea", **metadata):
    """A Statement with this claim, or with none."""
    annotations = {"context.chthonios.org/evidence": "Alice likes tea.", **({} if claim is None else {CLAIM: claim})}
    return {"apiVersion": CTX_API, "kind": "Statement", "metadata": {"name": "r", "namespace": "acme", "annotations": annotations, **metadata},
            "spec": {"subject": T, "predicate": predicate, "object": obj}}


def written(verb="update"):
    return headers("Statement", verb, api=CTX_API)


@pytest.mark.parametrize("verb", ["create", "update", "patch", "delete", "DELETE"])
def test_a_statement_with_a_claim_gives_its_namespace(verb):
    st = claimed()
    for body in (st, {"body": st, "headers": {}}, json.dumps(st), json.dumps({"body": st}).encode()):
        assert targets(body, written(verb)) == [CORPUS]


def test_a_read_of_a_statement_with_a_claim_is_ignored():
    for verb in ("list", "get", "execute"):
        assert targets(claimed(), written(verb)) == [], verb


@pytest.mark.parametrize("claim", [None, "", 1, ["s01-c01"]])
def test_a_statement_without_a_claim_is_ignored(claim):
    assert targets(claimed(claim), written()) == []


def test_only_an_annotation_is_a_claim():
    elsewhere = claimed(None, obj={CLAIM: "s01-c01"}, labels={CLAIM: "s01-c01"})
    elsewhere["metadata"]["annotations"]["context.chthonios.org/evidence"] = f'"{CLAIM}"'
    assert targets({**elsewhere, CLAIM: "s01-c01"}, written()) == []


def test_a_status_is_ignored_though_it_has_a_claim():
    """The server merges annotations, so a status that was loaded with a claim keeps it when eval writes the gate."""
    for verb in ("create", "update", "patch", "delete"):
        assert targets(claimed(predicate=STATUS, obj=gate_ref("insufficient"), name="r-status"), written(verb)) == [], verb


def test_a_name_that_ends_like_a_status_is_no_status():
    assert targets(claimed(name="marital-status"), written()) == [CORPUS]


@pytest.mark.parametrize("predicate", [SUPPORTS, REFUTES])
def test_an_eval_link_with_a_claim_gives_only_its_own_target(predicate):
    assert targets(claimed(predicate=predicate, obj=T), written()) == [T]
    assert targets(claimed(predicate=predicate, obj="yes"), written()) == []


@pytest.mark.parametrize("body", [None, b"", "not json", {}, {"body": None}, {k: v for k, v in claimed().items() if k != "spec"}])
def test_a_deleted_statement_told_only_by_headers_is_ignored(body):
    assert targets(body, written("delete")) == []


@pytest.mark.parametrize("metadata", ["acme", ["acme"], None, {"namespace": "acme"}, {"namespace": "acme", "annotations": None},
                                      {"namespace": "acme", "annotations": CLAIM}, {"namespace": "acme", "annotations": [CLAIM]},
                                      {"annotations": {CLAIM: "s01-c01"}}])
def test_a_statement_whose_metadata_tells_no_claim_or_namespace_is_ignored(metadata):
    assert targets({**claimed(), "metadata": metadata}, written()) == []


def test_a_statement_of_another_group_is_ignored():
    other = "rdf.chthonios.org/v1"
    assert targets({**claimed(), "apiVersion": other}, headers("Statement", api=other)) == []

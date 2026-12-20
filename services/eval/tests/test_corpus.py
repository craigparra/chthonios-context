import pytest

from eval_service.model import Method
from eval_service.refs import EV_API, SKOS_API
from eval_service.rescore import Rescorer
from fake_client import FakeChthonios
from test_rescore import NS, evidence, gates, link, ref, sref, stmt, ALICE

BIBO = "bibo.chthonios.org/v1"
TEXT = "# Duties\n\nSuppliers must tell the Trust when\n  the contact changes.\n"


def member(name="handbook", access=None, uri=f"/iac/documents/{NS}/handbook.md"):
    d = {"apiVersion": BIBO, "kind": "Manual", "metadata": {"name": name, "namespace": NS},
         "spec": {"bibo": {"uri": {"value": uri, "datatype": "xsd:anyURI"}}}}
    if access:
        d["spec"]["dcterms"] = {"accessRights": ref(SKOS_API, "eval", "Concept", access)}
    return d


def corpus(name="corpus", parts=("handbook",), of=None):
    parts = [ref(BIBO, NS, "Manual", p) for p in parts]
    d = {"hasPart": parts[0] if len(parts) == 1 else parts}
    if of:
        d["isVersionOf"] = ref(EV_API, NS, "Corpus", of)
    return {"apiVersion": EV_API, "kind": "Corpus", "metadata": {"name": name, "namespace": NS}, "spec": {"dcterms": d}}


def quoted(name, quote, basis="corpus-verbatim", source="s1"):
    d = evidence(name, basis, source)
    if quote:
        d["spec"]["eval"]["quote"] = quote
    return d


def assess(*docs, text=TEXT):
    fake = FakeChthonios([stmt("t", ALICE, "likes", "tea"), *docs])
    if text is not None:
        fake.documents[(NS, "handbook.md")] = text.encode()
    Rescorer(fake, Method.default()).rescore(sref("t"))
    a = fake.get(EV_API, NS, "Assessment", "t-assessment")["spec"]
    return a["eval"], a.get("rdfs", {}).get("comment", {}).get("value", ""), gates(fake, "t")[0]


def test_a_quotation_in_the_source_counts_whatever_its_spacing_and_case():
    e, note, g = assess(corpus(), member(), quoted("e", "tell the trust when the contact changes"), link("e", "supports", sref("t")))
    assert (e["fidelity"], note, g) == (0.9, "", "auto-accepted")
    assert e["againstCorpus"] == ref(EV_API, NS, "Corpus", "corpus")


@pytest.mark.parametrize("quote", ["Suppliers must tell the Trust at once", None])
def test_a_quotation_that_is_not_in_the_source_counts_as_inferred(quote):
    e, note, g = assess(corpus(), member(), quoted("e", quote), link("e", "supports", sref("t")))
    assert (e["fidelity"], g) == (0.6, "insufficient")
    assert "e" in note.split() and "inferred" in note


def test_a_source_that_cannot_be_read_downgrades_nothing():
    for docs, text in (((corpus(), member()), None), ((corpus(), member(uri="https://example.org/handbook")), TEXT)):
        e, note, g = assess(*docs, quoted("e", "something else"), link("e", "supports", sref("t")), text=text)
        assert (e["fidelity"], g) == (0.9, "auto-accepted")
        assert "not checked" in note and "handbook" in note


def test_web_evidence_on_a_closed_corpus_counts_for_nothing():
    docs = (quoted("w", "x", "web", "http://a"), link("w", "supports", sref("t")))
    e, note, _ = assess(corpus(), member(access="closed"), *docs)
    assert e["score"] == 0 and "veracity" not in e
    assert "closed" in note and "w" in note.split()
    assert assess(corpus(), member(), *docs)[0]["veracity"] == 0.6


def test_the_current_corpus_version_is_recorded():
    link_ = link("e", "supports", sref("t"))
    ev = quoted("e", "the contact changes")
    newest = assess(corpus(), corpus("corpus-v2", of="corpus"), member(), ev, link_)[0]
    assert newest["againstCorpus"]["name"] == "corpus-v2"
    assert "againstCorpus" not in assess(corpus(), corpus("other"), member(), ev, link_)[0]
    assert "againstCorpus" not in assess(ev, link_)[0]


def test_a_namespace_reads_its_corpus_once():
    fake = FakeChthonios([corpus(), member()] + [d for i in range(5) for d in (
        stmt(f"t{i}", ALICE, "likes", f"tea{i}"), quoted(f"e{i}", "the contact changes"), link(f"e{i}", "supports", sref(f"t{i}")))])
    fake.documents[(NS, "handbook.md")] = TEXT.encode()
    Rescorer(fake, Method.default()).rescore_namespace(NS)
    assert fake.reads == [(NS, "handbook.md")]

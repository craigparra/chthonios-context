import hashlib
import json

import pytest

import handbook
from eval_service.model import Method
from eval_service.refs import EV_API, SKOS_API
from eval_service.rescore import Rescorer
from fake_client import FakeChthonios
from test_checks import small, small_verdict, unit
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
    assert fake.reads.count((NS, "handbook.md")) == 1


# The corpus assessment

def ledger(states, text=TEXT, file="handbook.md", **over):
    sha = hashlib.sha256(text.encode()).hexdigest()
    units = [{"id": f"u{i}", "kind": "sentence", "lines": [i, i + 1], "state": s, **({"reason": f"reason {i}"} if s == "gap" else {})}
             for i, s in enumerate(states)]
    doc = {"format": "chthonios-ledger/1", "splitter": "units/1", "source": {"name": file, "sha256": sha}, "units": units, **over}
    return f"{file}.{sha[:8]}.ledger.json", json.dumps(doc).encode()


def assess_corpus(*ledgers, docs=(), text=TEXT):
    fake = FakeChthonios([corpus(), member(), *docs])
    if text is not None:
        fake.documents[(NS, "handbook.md")] = text.encode()
    fake.documents |= {(NS, name): data for name, data in ledgers}
    r = Rescorer(fake, Method.default())
    r.rescore_namespace(NS)
    return fake, r


def result(fake):
    s = fake.get(EV_API, NS, "CorpusAssessment", "corpus-assessment")["spec"]
    return s["eval"], s.get("rdfs", {}).get("comment", {}).get("value", "")


HANDBOOK = ["structure"] * 6 + ["claimed"] * 19 + ["gap"] * 4
FIGURES = {"unitsClaimed", "unitsGap", "accountedFor", "completeness", "skipRate"}


def test_the_ledger_is_counted_and_completeness_stays_unknown():
    fake, _ = assess_corpus(ledger(HANDBOOK))
    e, note = result(fake)
    assert (e["unitsClaimed"], e["unitsGap"], e["unitsSkipped"], e["unitsUnexamined"], e["unitsCaptured"]) == (19, 4, 0, 0, 0)
    assert e["accountedFor"] == pytest.approx(19 / 23, abs=1e-6) and e["skipRate"] == 0
    assert "completeness" not in e and e["agentChecks"] == "not-run" and "checks have not run" in note
    assert e["againstCorpus"]["name"] == "corpus" and e["computedBy"]["name"] == "default"


def test_checked_units_give_completeness():
    e, _ = result(assess_corpus(ledger(["captured"] * 3 + ["claimed"] + ["skipped"]))[0])
    assert (e["completeness"], e["accountedFor"], e["skipRate"], e["agentChecks"]) == (0.75, 1, 0.2, "partial")
    e, _ = result(assess_corpus(ledger(["captured"] * 3 + ["gap"]))[0])
    assert (e["completeness"], e["agentChecks"]) == (0.75, "complete")


@pytest.mark.parametrize("ledgers, text", [
    ([], TEXT),
    ([ledger(HANDBOOK, text="an older version")], TEXT),
    ([(ledger(HANDBOOK)[0], ledger(HANDBOOK, text="an older version")[1])], TEXT),
    ([(ledger(HANDBOOK)[0], b"not json")], TEXT),
    ([ledger(["claimed", "mislaid"])], TEXT),
    ([ledger(HANDBOOK, format="chthonios-ledger/9")], TEXT),
    ([ledger(HANDBOOK)], None),
])
def test_without_a_usable_ledger_there_are_no_figures(ledgers, text):
    e, note = result(assess_corpus(*ledgers, text=text)[0])
    assert not FIGURES & set(e)
    assert "handbook" in note


def test_every_source_needs_a_ledger():
    fake = FakeChthonios([corpus(parts=("handbook", "annex")), member(), member("annex", uri=f"/iac/documents/{NS}/annex.md")])
    name, data = ledger(HANDBOOK)
    fake.documents = {(NS, "handbook.md"): TEXT.encode(), (NS, "annex.md"): b"Annex.", (NS, name): data}
    Rescorer(fake, Method.default()).rescore_namespace(NS)
    e, note = result(fake)
    assert not FIGURES & set(e) and "annex" in note and "handbook" not in note


def test_each_gap_is_recorded_and_removed_once_closed():
    fake, r = assess_corpus(ledger(["claimed", "gap"]))
    (gap,) = fake.list(EV_API, NS, "CorpusGap")
    assert gap["spec"]["eval"]["unit"] == "u1" and gap["spec"]["eval"]["lines"] == "1-2"
    assert gap["spec"]["eval"]["gapIn"]["name"] == "handbook" and gap["spec"]["rdfs"]["comment"]["value"] == "reason 1"
    name, data = ledger(["claimed", "claimed"])
    fake.documents[(NS, name)] = data
    r.rescore_namespace(NS)
    assert fake.list(EV_API, NS, "CorpusGap") == []


def test_statements_are_counted_and_the_result_repeats():
    docs = (stmt("a", ALICE, "likes", "tea"), quoted("ea", "the contact changes"), link("ea", "supports", sref("a")),
            stmt("b", ALICE, "likes", "gin"), quoted("eb", "the contact changes", "corpus-inferred"), link("eb", "supports", sref("b")))
    fake, r = assess_corpus(ledger(HANDBOOK), docs=docs)
    first = result(fake)
    assert (first[0]["statementsAssessed"], first[0]["statementsAccepted"]) == (2, 1)
    r.rescore_namespace(NS)
    assert result(fake) == first


def test_no_corpus_means_no_corpus_assessment():
    fake = FakeChthonios([])
    Rescorer(fake, Method.default()).rescore_namespace(NS)
    assert fake.list(EV_API, NS, "CorpusAssessment") == []


# The figures a check of the corpus gives. The handbook's ledger has 21 claimed units and 2 gaps, and 24
# of its claims have a Statement that isn't a type.

def checked(*docs, change=None):
    fake = handbook.served(*docs)
    if change:
        name = next(n for _, n in fake.documents if n.endswith(".ledger.json"))
        doc = json.loads(fake.documents[(handbook.NS, name)])
        change(doc["units"])
        fake.documents[(handbook.NS, name)] = json.dumps(doc).encode()
    Rescorer(fake, Method.default()).rescore_namespace(handbook.NS)
    (a,) = fake.list(EV_API, handbook.NS, "CorpusAssessment")
    return a["spec"]["eval"], a["spec"].get("rdfs", {}).get("comment", {}).get("value", "")


def without(name, docs):
    kept = [d for d in docs if d["metadata"]["name"] != f"{name[0]}-{handbook.MEMBER}-{name[1]}"]
    assert len(kept) == len(docs) - 1
    return kept


def test_a_corpus_whose_checks_all_pass():
    e, note = checked(*handbook.verdicts())
    assert (e["unitsCaptured"], e["unitsClaimed"], e["unitsGap"]) == (21, 0, 2)
    assert e["completeness"] == pytest.approx(21 / 23, abs=1e-6) == e["accountedFor"]
    assert (e["agentChecks"], note) == ("complete", "")
    assert (e["claimsChecked"], e["claimsFaithful"], e["gatesDiffering"]) == (24, 24, 0)


def test_a_check_that_found_every_unit_incomplete():
    e, note = checked(*handbook.verdicts(complete="incomplete"))
    assert (e["completeness"], e["agentChecks"], note) == (0, "complete", "")
    assert (e["unitsCaptured"], e["unitsClaimed"]) == (0, 21)


def test_claims_that_are_not_faithful_are_counted_as_checked():
    e, _ = checked(*without(("faithful", "s02-c01"), handbook.verdicts()), handbook.verdict("faithful", "s02-c01", answer="overstated"))
    assert (e["claimsChecked"], e["claimsFaithful"], e["agentChecks"]) == (24, 23, "complete")


def test_a_claim_nobody_checked_is_said():
    e, note = checked(*without(("faithful", "s02-c01"), handbook.verdicts()))
    assert (e["agentChecks"], note) == ("partial", "0 units and 1 claims have not been checked")
    assert (e["claimsChecked"], e["claimsFaithful"]) == (23, 23)
    assert e["completeness"] == pytest.approx(21 / 23, abs=1e-6)


def test_a_verdict_that_is_no_longer_current_checks_nothing():
    old = [handbook.verdict("faithful", "s02-c01", sourceDigest="0"), handbook.verdict("complete", "u5-fe1a", sourceDigest="0")]
    e, note = checked(*without(("complete", "u5-fe1a"), without(("faithful", "s02-c01"), handbook.verdicts())), *old)
    assert (e["agentChecks"], note) == ("partial", "1 units and 1 claims have not been checked")
    assert (e["unitsCaptured"], e["unitsClaimed"], e["claimsChecked"], e["claimsFaithful"]) == (20, 1, 23, 23)
    e, note = checked(*old)
    assert "completeness" not in e and e["agentChecks"] == "not-run" and "checks have not run" in note


def test_a_unit_nobody_examined_has_not_been_checked():
    def forget(units):
        next(u for u in units if u["state"] == "gap")["state"] = "unexamined"
    e, note = checked(*handbook.verdicts(), change=forget)
    assert (e["agentChecks"], e["unitsUnexamined"], note) == ("partial", 1, "1 units and 0 claims have not been checked")


@pytest.mark.parametrize("one", [handbook.verdict("faithful", "s02-c01"), handbook.verdict("complete", "u5-fe1a", answer="incomplete")])
def test_one_current_verdict_means_the_checks_have_begun(one):
    e, _ = checked(one)
    assert (e["agentChecks"], e["completeness"]) == ("partial", 0)


def test_a_corpus_nobody_checked_has_no_completeness():
    e, note = checked()
    assert "completeness" not in e and e["agentChecks"] == "not-run" and "checks have not run" in note
    assert (e["unitsClaimed"], e["claimsChecked"], e["claimsFaithful"], e["gatesDiffering"]) == (21, 0, 0, 0)


def test_without_a_ledger_the_verdicts_give_no_figures():
    fake = handbook.served(*handbook.verdicts())
    fake.documents = {k: v for k, v in fake.documents.items() if not k[1].endswith(".ledger.json")}
    Rescorer(fake, Method.default()).rescore_namespace(handbook.NS)
    (a,) = fake.list(EV_API, handbook.NS, "CorpusAssessment")
    assert not (FIGURES | {"claimsChecked", "claimsFaithful", "gatesDiffering"}) & set(a["spec"]["eval"])


def test_a_corpus_of_two_members_of_which_one_was_checked():
    whole = small_verdict("a", "Pay.", None, "complete-a-u1")
    whole["spec"]["eval"]["answer"] = "complete"
    fake = small({"a": "Pay.", "b": "Rest."}, [unit("u1", 0, 4, "claimed", claims=["c1"])], small_verdict("a", "Pay.", None), whole)
    Rescorer(fake, Method.default()).rescore_namespace("n")
    (a,) = fake.list(EV_API, "n", "CorpusAssessment")
    e = a["spec"]["eval"]
    assert (e["unitsCaptured"], e["unitsClaimed"], e["claimsChecked"], e["claimsFaithful"]) == (1, 1, 1, 1)
    assert (e["completeness"], e["agentChecks"]) == (0.5, "partial")
    assert a["spec"]["rdfs"]["comment"]["value"] == "1 units and 1 claims have not been checked"

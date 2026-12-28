import hashlib
import json

import httpx
import pytest

from eval_service import checks, corpus as corpora
from eval_service.checks import FAILED, NEVER, PASSED, STALE, Check
from eval_service.refs import CTX_API, EV_API, STATUS, SUPPORTS
from eval_service.score import final_gate
from fake_client import FakeChthonios
from handbook import MEMBER, NS, read, served, verdict

BIBO = "bibo.chthonios.org/v1"
CLAIM, SOURCE, REVISION = "context.chthonios.org/claim", "context.chthonios.org/source", "iac.chthonios.org/revision"
LEDGER = "handbook.md.3218befe.ledger.json"


def load(fake, ns=NS):
    return checks.load(fake, corpora.load(fake, ns), ns)


def of_claim(fake, claim, ns=NS):
    """The Statements of a claim, types last."""
    found = [d for d in fake.list(CTX_API, ns, "Statement") if d["metadata"]["annotations"].get(CLAIM) == claim]
    return sorted(found, key=lambda d: d["spec"]["predicate"]["name"] == "type")


def whole(fake, claim, ns=NS):
    return load(fake, ns).of(of_claim(fake, claim, ns)[0])


def edit(fake, change):
    doc = json.loads(fake.documents[(NS, LEDGER)])
    change({u["id"]: u for u in doc["units"]})
    fake.documents[(NS, LEDGER)] = json.dumps(doc).encode()


def everything():
    told = read("written")
    return [(q, id) for q, held in (("faithful", "claims"), ("complete", "units")) for id, w in told[held].items() if "text" in w]


# A corpus of one paragraph for each member, for what the handbook doesn't have

def statement(name, claim, source, predicate="likes", revision=1, ns="n"):
    return {"apiVersion": CTX_API, "kind": "Statement",
            "metadata": {"name": name, "namespace": ns, "annotations": {CLAIM: claim, SOURCE: source, REVISION: revision}},
            "spec": {"predicate": {"namespace": "rdf" if predicate == "type" else "n", "kind": "Property", "name": predicate}}}


def small(texts, units, *docs):
    """Members named by `texts`, all with the same units, and one Statement of claim c1 in each."""
    refs = [{"namespace": "n", "apiVersion": BIBO, "kind": "Manual", "name": m} for m in texts]
    fake = FakeChthonios([{"apiVersion": EV_API, "kind": "Corpus", "metadata": {"name": "corpus", "namespace": "n"},
                           "spec": {"dcterms": {"hasPart": refs}}}, *docs])
    for m, text in texts.items():
        fake._put({"apiVersion": BIBO, "kind": "Manual", "metadata": {"name": m, "namespace": "n"},
                   "spec": {"bibo": {"uri": f"/iac/documents/n/{m}.md"}}})
        fake._put(statement(f"{m}-s", "c1", f"{BIBO}/n/Manual/{m}"))
        data = text.encode()
        sha = hashlib.sha256(data).hexdigest()
        fake.documents[("n", f"{m}.md")] = data
        fake.documents[("n", f"{m}.md.{sha[:8]}.ledger.json")] = json.dumps(
            {"format": "chthonios-ledger/1", "source": {"sha256": sha}, "units": units}).encode()
    return fake


def small_verdict(member, text, judged, name=None):
    return {"apiVersion": EV_API, "kind": "Verdict", "metadata": {"name": name or f"faithful-{member}-c1", "namespace": "n"},
            "spec": {"eval": {"sourceDigest": hashlib.sha256(text.encode()).hexdigest(), "judgedText": judged, "answer": "entailed",
                              "revisions": json.dumps([{"name": f"{member}-s", "revision": "1"}])}}}


def unit(id, start, end, state="captured", **more):
    return {"id": id, "kind": "sentence", "range": [start, end], "lines": [1, 1], "state": state, **more}


# Which verdicts are current

def test_every_written_text_is_current():
    fake, items, told = served(), everything(), read("written")
    assert len(items) > 40
    units = json.loads(fake.documents[(NS, LEDGER)])["units"]
    text = fake.documents[(NS, "handbook.md")].decode("utf-8-sig")
    for question, id in items:
        if question == "faithful":
            focus, claims = [u for u in units if id in u.get("claims", [])], {id}
        else:
            focus = [u for u in units if u["id"] == id]
            claims = {c for u in focus for c in u.get("claims", []) + u.get("citedBy", [])}
        shown = checks.passages(units, text, focus, claims)
        statements = [s for c in claims for s in of_claim(fake, c)]
        v = verdict(question, id)
        assert checks.is_current(v, told["claims" if question == "faithful" else "units"][id]["sourceDigest"], statements, shown), id
        fake._put(v)
    found = load(fake)
    assert set(found.faithful) == {(MEMBER, id) for q, id in items if q == "faithful"}
    assert set(found.complete) == {(MEMBER, u["id"]) for u in units if u["state"] == "claimed"}
    assert set(found.faithful.values()) | set(found.complete.values()) == {Check(PASSED, "")}


def _raise(fake):
    of_claim(fake, "s02-c01")[0]["metadata"]["annotations"][REVISION] = 2


def _add(fake):
    new = json.loads(json.dumps(of_claim(fake, "s02-c01")[0]))
    new["metadata"]["name"] = "another"
    fake._put(new)


def _remove(fake):
    fake.delete(CTX_API, NS, "Statement", of_claim(fake, "s02-c01")[-1]["metadata"]["name"])


def _cite(fake):
    edit(fake, lambda units: units["u15-4783"]["citedBy"].append("s02-c01"))


@pytest.mark.parametrize("change, over", [
    (None, {"sourceDigest": "0" * 64}), (_raise, {}), (_add, {}), (_remove, {}), (_cite, {})])
def test_what_makes_a_verdict_stale(change, over):
    fake = served(verdict("faithful", "s02-c01", **over))
    if change:
        assert load(fake).faithful[(MEMBER, "s02-c01")].state == PASSED
        change(fake)
    assert load(fake).faithful[(MEMBER, "s02-c01")] == Check(STALE, "claim s02-c01 has changed since its check")


# Statuses and evidence links are about a claim's Statements, and aren't among them

def about(fake, name, predicate, revision=1, subject=None):
    """A status or a link with the annotations of the claim s02-c01."""
    first = of_claim(fake, "s02-c01")[0]
    told = {k: first["metadata"]["annotations"][k] for k in (CLAIM, SOURCE)}
    fake._put({"apiVersion": CTX_API, "kind": "Statement",
               "metadata": {"name": name, "namespace": NS, "annotations": {**told, REVISION: revision}},
               "spec": {"subject": {"kind": "Statement", "name": subject or first["metadata"]["name"]}, "predicate": predicate, "object": "x"}})


def older(fake, *names, **over):
    """A pass from a toolkit that judged statuses and links too: its revisions and its text hold them."""
    held = [{"name": n, "revision": "1"} for n in names]
    v = verdict("faithful", "s02-c01", **over)
    e = v["spec"]["eval"]
    e["revisions"] = json.dumps(json.loads(e["revisions"]) + held)
    e["judgedText"] += "".join("- Statement 1 | status | candidate\n" for _ in names)
    fake._put(v)
    return load(fake).faithful[(MEMBER, "s02-c01")].state


def own_status(fake):
    return f"{of_claim(fake, 's02-c01')[0]['metadata']['name']}-status"


@pytest.mark.parametrize("predicate", [STATUS, SUPPORTS])
def test_a_status_or_a_link_with_the_claim_is_not_one_of_its_statements(predicate):
    fake = served(verdict("faithful", "s02-c01"), verdict("complete", "u5-fe1a"))
    for revision in (1, 2):
        about(fake, "about", predicate, revision)
        found = load(fake)
        assert found.faithful[(MEMBER, "s02-c01")] == found.complete[(MEMBER, "u5-fe1a")] == Check(PASSED, "")
    _raise(fake)
    assert load(fake).faithful[(MEMBER, "s02-c01")].state == STALE


def test_a_claim_of_types_and_their_statuses_is_not_judged():
    fake = served(verdict("faithful", "s02-c01"))
    kind = of_claim(fake, "s01-c03")[0]
    about(fake, "about", STATUS)
    fake.get(CTX_API, NS, "Statement", "about")["metadata"]["annotations"] |= {
        k: kind["metadata"]["annotations"][k] for k in (CLAIM, SOURCE)}
    assert (MEMBER, "s01-c03") not in load(fake).faithful


@pytest.mark.parametrize("answer, state", [("entailed", PASSED), ("overstated", FAILED)])
def test_an_older_verdict_that_holds_a_status_stays_current(answer, state):
    fake = served()
    for revision in (1, 2, 3):      # eval writes the gate, and the server raises the revision
        about(fake, own_status(fake), STATUS, revision)
        assert older(fake, own_status(fake), answer=answer) == state
    _raise(fake)
    assert older(fake, own_status(fake), answer=answer) == STALE


def test_an_older_verdict_that_holds_a_link_is_current_while_the_link_is_unchanged():
    fake = served()
    about(fake, "link", SUPPORTS)
    assert older(fake, "link") == PASSED
    about(fake, "link", SUPPORTS, 2)        # it may have been an ordinary Statement when it was judged
    assert older(fake, "link") == STALE


def test_a_judged_statement_that_became_a_status_makes_the_verdict_stale():
    fake = served(verdict("faithful", "s02-c01"))
    first = of_claim(fake, "s02-c01")[0]
    first["spec"] = {**first["spec"], "predicate": STATUS}
    first["metadata"]["annotations"][REVISION] = 2
    assert load(fake).faithful[(MEMBER, "s02-c01")].state == STALE


def test_a_name_that_is_gone_makes_an_older_verdict_stale():
    fake = served()
    assert older(fake, own_status(fake)) == STALE


def test_a_context_that_is_dropped_makes_a_verdict_stale():
    fake = served(verdict("faithful", "s01-c04"))
    assert load(fake).faithful[(MEMBER, "s01-c04")].state == PASSED
    edit(fake, lambda units: units["u2-cfa2"].update(citedBy=[]))
    assert load(fake).faithful[(MEMBER, "s01-c04")].state == STALE


def test_a_units_parent_is_context_though_nothing_cites_it():
    text = "Must: pay."
    judged = "Section: (none)\nUnit u2, lines 1-1: pay.\nContext u1, lines 1-1: Must:\nClaim c1:\n- x\n"
    fake = small({"m": text}, [unit("u1", 0, 5), unit("u2", 6, 10, parent="u1", claims=["c1"])], small_verdict("m", text, judged))
    assert load(fake, "n").faithful[("m", "c1")].state == PASSED


def test_context_is_told_in_source_order_whatever_the_ledgers():
    text = "One. Two. Pay."
    judged = ("Section: (none)\nUnit u3, lines 1-1: Pay.\nContext u1, lines 1-1: One.\nContext u2, lines 1-1: Two.\n"
              "Claim c1:\n- x\n")
    units = [unit("u2", 5, 9, citedBy=["c1"]), unit("u3", 10, 14, claims=["c1"]), unit("u1", 0, 4, citedBy=["c1"])]
    fake = small({"m": text}, units, small_verdict("m", text, judged))
    assert load(fake, "n").faithful[("m", "c1")].state == PASSED


def test_a_unit_without_a_kind_is_no_heading():
    units = [unit("u1", 0, 4), unit("u2", 5, 9, claims=["c1"])]
    del units[0]["kind"]
    assert checks.passages(units, "One. Two.", units[1:], {"c1"}) == "Section: (none)\nUnit u2, lines 1-1: Two.\n"


def test_a_units_verdict_goes_stale_with_the_statements_of_a_claim_that_only_cites_it():
    fake = served(verdict("complete", "u5-fe1a"))
    assert load(fake).complete[(MEMBER, "u5-fe1a")].state == PASSED
    _raise(fake)
    assert load(fake).complete[(MEMBER, "u5-fe1a")] == Check(STALE, "unit u5-fe1a has changed since its check")


def test_a_label_or_background_change_does_not():
    text = read("written")["claims"]["s02-c01"]["text"]
    before, after = text.split("Claim ", 1)
    assert "Background" in after
    fake = served(verdict("faithful", "s02-c01", judgedText=before + "Claim s02-c01:\n- something else\n"))
    assert load(fake).faithful[(MEMBER, "s02-c01")].state == PASSED


def test_a_source_line_that_looks_like_a_claim():
    text = "Claim 4:\n- pay early\nThen rest."
    units = [unit("u1", 0, 20, citedBy=["c1"]), unit("u2", 21, 31, claims=["c1"])]
    judged = "Section: (none)\nUnit u2, lines 1-1: Then rest.\nContext u1, lines 1-1: Claim 4:\n- pay {}\nClaim c1:\n- x\n"
    for word, state in (("early", PASSED), ("late", STALE)):
        fake = small({"m": text}, units, small_verdict("m", text, judged.format(word)))
        assert load(fake, "n").faithful[("m", "c1")].state == state


def test_a_range_counts_code_points_after_a_byte_order_mark():
    text = "\ufeff\U0001f600 Pay. Rest."
    judged = "Section: (none)\nUnit u1, lines 1-1: Pay.\nClaim c1:\n- x\n"
    fake = small({"m": text}, [unit("u1", 2, 6, claims=["c1"])], small_verdict("m", text, judged))
    assert load(fake, "n").faithful[("m", "c1")].state == PASSED


def test_a_unit_without_a_range_gives_no_passages():
    units = [unit("u1", 0, 4, claims=["c1"]), {**unit("u2", 0, 0), "range": None}]
    assert checks.passages(units, "Pay.", units[:1], {"c1"}) is None
    judged = "Section: (none)\nUnit u1, lines 1-1: Pay.\nClaim c1:\n- x\n"
    fake = small({"m": "Pay."}, units, small_verdict("m", "Pay.", judged))
    assert load(fake, "n").faithful[("m", "c1")].state == STALE


@pytest.mark.parametrize("over, state, why", [
    ({"revisions": "nonsense"}, STALE, "claim s02-c01 has changed since its check"),
    ({"revisions": "{}"}, STALE, "claim s02-c01 has changed since its check"),
    ({"revisions": "[1]"}, STALE, "claim s02-c01 has changed since its check"),
    ({"revisions": None}, STALE, "claim s02-c01 has changed since its check"),
    ({"answer": "yes"}, FAILED, "claim s02-c01 was found yes"),
    ({"answer": "complete"}, FAILED, "claim s02-c01 was found complete"),
    ({"judgedText": None}, PASSED, ""),
])
def test_a_verdict_that_cannot_be_used(over, state, why):
    assert load(served(verdict("faithful", "s02-c01", **over))).faithful[(MEMBER, "s02-c01")] == Check(state, why)


def test_revisions_that_are_no_list_are_stale_even_without_statements():
    for revisions, current in (("[]", True), ("{}", False)):
        assert checks.is_current({"spec": {"eval": {"sourceDigest": "d", "revisions": revisions}}}, "d", [], "") is current


def test_a_verdict_is_found_whatever_the_case_of_its_name():
    judged = "Section: (none)\nUnit u1, lines 1-1: Pay.\nClaim c1:\n- x\n"
    for name in ("faithful-manual-c1", "FAITHFUL-MANUAL-C1"):
        fake = small({"Manual": "Pay."}, [unit("u1", 0, 4, claims=["c1"])], small_verdict("Manual", "Pay.", judged, name))
        assert load(fake, "n").faithful[("Manual", "c1")].state == PASSED


# What they say of a claim

def test_a_claim_takes_its_worst_check():
    # u11-6e75 holds both s02-c05 and s02-c06.
    good, unit_good = verdict("faithful", "s02-c05"), verdict("complete", "u11-6e75")
    bad, unit_bad = verdict("faithful", "s02-c05", answer="overstated"), verdict("complete", "u11-6e75", answer="incomplete")
    old, unit_old = verdict("faithful", "s02-c05", sourceDigest="0"), verdict("complete", "u11-6e75", sourceDigest="0")
    other = verdict("faithful", "s02-c01")
    for docs, expected in [
        ((good, unit_good), Check(PASSED, "")),
        ((good,), Check(NEVER, "unit u11-6e75 has not been checked")),
        ((unit_good,), Check(NEVER, "claim s02-c05 has not been checked")),
        ((other,), Check(NEVER, "claim s02-c05 has not been checked")),
        ((old,), Check(STALE, "claim s02-c05 has changed since its check")),
        ((unit_old,), Check(STALE, "unit u11-6e75 has changed since its check")),
        ((old, unit_old), Check(STALE, "claim s02-c05 has changed since its check")),
        ((old, unit_bad), Check(FAILED, "unit u11-6e75 was found incomplete")),
        ((bad, unit_old), Check(FAILED, "claim s02-c05 was found overstated")),
        ((bad, unit_bad), Check(FAILED, "claim s02-c05 was found overstated")),
        ((unit_bad,), Check(FAILED, "unit u11-6e75 was found incomplete")),
    ]:
        assert whole(served(*docs), "s02-c05") == expected


def test_a_captured_unit_passes():
    fake = served(verdict("faithful", "s02-c05"))
    edit(fake, lambda units: units["u11-6e75"].update(state="captured"))
    assert whole(fake, "s02-c05") == Check(PASSED, "")


def test_a_structure_unit_passes():
    text = "Fees. Pay."
    judged = "Section: (none)\nUnit u1, lines 1-1: Fees.\nUnit u2, lines 1-1: Pay.\nClaim c1:\n- x\n"
    units = [unit("u1", 0, 5, "structure", claims=["c1"]), unit("u2", 6, 10, "claimed", claims=["c1"])]
    complete = small_verdict("m", text, None, "complete-m-u2")
    complete["spec"]["eval"]["answer"] = "complete"
    fake = small({"m": text}, units, small_verdict("m", text, judged), complete)
    assert whole(fake, "c1", "n") == Check(PASSED, "")


@pytest.mark.parametrize("over", [{}, {"sourceDigest": "0"}])
def test_a_gap_unit_holds_its_claims_back(over):
    assert whole(served(verdict("faithful", "s03-c10", **over)), "s03-c10") == Check(FAILED, "unit u20-998e is a gap")


def test_a_gap_unit_does_not_hold_back_an_unchecked_claim():
    assert whole(served(verdict("faithful", "s02-c01")), "s03-c10") == Check(NEVER, "claim s03-c10 has not been checked")


def test_types_are_left_out():
    fake = served(verdict("faithful", "s02-c01"))
    found = load(fake)
    assert (MEMBER, "s01-c03") not in found.faithful
    first, *_, last = of_claim(fake, "s02-c01")
    assert last["spec"]["predicate"]["name"] == "type"
    assert found.of(first) is not None and found.of(last) is None


def test_a_member_without_a_ledger_is_left_out():
    fake = small({"a": "Pay.", "b": "Rest."}, [unit("u1", 0, 4, "claimed", claims=["c1"])], small_verdict("b", "Rest.", None))
    del fake.documents[("n", f"b.md.{hashlib.sha256(b'Rest.').hexdigest()[:8]}.ledger.json")]
    found = load(fake, "n")
    assert (set(found.faithful), set(found.complete)) == ({("a", "c1")}, {("a", "u1")})
    assert found.of(fake.get(CTX_API, "n", "Statement", "a-s")).state == NEVER
    assert found.of(fake.get(CTX_API, "n", "Statement", "b-s")) is None


def test_a_member_that_is_not_text_is_left_out():
    fake = small({"a": "Pay."}, [unit("u1", 0, 4, claims=["c1"])], small_verdict("a", "Pay.", None))
    data = b"\xff\xfe"
    sha = hashlib.sha256(data).hexdigest()
    fake.documents = {("n", "a.md"): data, ("n", f"a.md.{sha[:8]}.ledger.json"): json.dumps(
        {"format": "chthonios-ledger/1", "source": {"sha256": sha}, "units": [unit("u1", 0, 1, claims=["c1"])]}).encode()}
    found = load(fake, "n")
    assert found.faithful == {} and found.of(fake.get(CTX_API, "n", "Statement", "a-s")) is None


def test_a_statement_whose_claim_no_ledger_has_gives_none():
    fake = served(verdict("faithful", "s02-c01"))
    s = of_claim(fake, "s02-c01")[0]
    found = load(fake)
    for annotations in ({}, {CLAIM: "s02-c01"}, {CLAIM: "s09-c01", SOURCE: s["metadata"]["annotations"][SOURCE]},
                        {CLAIM: "s02-c01", SOURCE: f"{BIBO}/{NS}/Manual/supplier-handbook-2023"}, {CLAIM: "s02-c01", SOURCE: "s02"}):
        assert found.of({**s, "metadata": {**s["metadata"], "annotations": annotations}}) is None
    assert found.of({**s, "metadata": {"name": "bare", "namespace": NS}}) is None


class Refusing(FakeChthonios):
    """Answers a read of an address or a kind it doesn't have with an error, as Chthonios does."""
    status = 400

    def get(self, api, ns, kind, name):
        if not all((*api.split("/"), ns, kind, name)) or kind == "Uninstalled":
            request = httpx.Request("GET", "http://chthonios/iac")
            raise httpx.HTTPStatusError("refused", request=request, response=httpx.Response(self.status, request=request))
        return super().get(api, ns, kind, name)


def refusing(source, *docs, claim="s02-c01"):
    """The handbook with one more Statement, whose annotations are given."""
    fake = served(*docs)
    fake.__class__ = Refusing
    odd = statement("odd", claim, source, ns=NS)
    fake._put(odd)
    return fake, odd


UNINSTALLED = f"nowhere.example.org/v1/{NS}/Uninstalled/s02"


@pytest.mark.parametrize("checked", [True, False])
@pytest.mark.parametrize("source", ["/iac/documents/ns/handbook.md", "https://example.org/ns/handbook.md", UNINSTALLED])
def test_a_source_that_chthonios_refuses_has_no_member(source, checked):
    fake, odd = refusing(source, *([verdict("faithful", "s02-c01")] if checked else []))
    found = load(fake)
    assert found.of(odd) is None
    assert found.of(fake.get(CTX_API, NS, "Statement", "provision-notify-trust-sh-bearer-supplier")).state == NEVER
    assert len(found.complete) == 21
    if checked:
        assert found.faithful[(MEMBER, "s02-c01")] == Check(PASSED, "")


@pytest.mark.parametrize("source", ["/iac/documents/ns/handbook.md", "https://example.org/ns/handbook.md"])
def test_a_source_that_is_no_key_is_not_read(source, monkeypatch):
    monkeypatch.setattr(Refusing, "status", 500)
    fake, odd = refusing(source, verdict("faithful", "s02-c01"))
    assert load(fake).of(odd) is None


def test_any_other_error_stops_the_checks(monkeypatch):
    monkeypatch.setattr(Refusing, "status", 500)
    fake, odd = refusing(UNINSTALLED, verdict("faithful", "s02-c01"))
    with pytest.raises(httpx.HTTPStatusError):
        load(fake)
    fake, odd = refusing(UNINSTALLED)
    with pytest.raises(httpx.HTTPStatusError):
        load(fake).of(odd)


@pytest.mark.parametrize("checked", [True, False])
@pytest.mark.parametrize("value", [2023, {"value": "s02-c01"}])
@pytest.mark.parametrize("which", ["claim", "source"])
def test_an_annotation_that_is_no_string_is_no_annotation(which, value, checked):
    good = {"claim": "s02-c01", "source": f"{BIBO}/{NS}/Manual/{MEMBER}"}
    given = good | {which: value}
    fake, odd = refusing(given["source"], *([verdict("faithful", "s02-c01")] if checked else []), claim=given["claim"])
    found = load(fake)
    assert found.of(odd) is None
    if checked:
        assert found.faithful[(MEMBER, "s02-c01")] == Check(PASSED, "")


def test_two_members_with_the_same_claim_id():
    text = "Pay."
    judged = "Section: (none)\nUnit u1, lines 1-1: Pay.\nClaim c1:\n- x\n"
    fake = small({"a": text, "b": text}, [unit("u1", 0, 4, claims=["c1"])], small_verdict("a", text, judged))
    found = load(fake, "n")
    assert {k: c.state for k, c in found.faithful.items()} == {("a", "c1"): PASSED, ("b", "c1"): NEVER}
    assert [found.of(fake.get(CTX_API, "n", "Statement", f"{m}-s")).state for m in "ab"] == [PASSED, NEVER]


def test_a_type_of_a_member_whose_ledger_is_lost_is_not_lost():
    fake = served(verdict("faithful", "s02-c01"))
    first, *_, last = of_claim(fake, "s02-c01")
    del fake.documents[(NS, LEDGER)]
    found = load(fake)
    assert found.lost == {MEMBER} and found.is_lost(first) and not found.is_lost(last)


def test_a_verdict_on_an_earlier_member_is_not_about_one_whose_name_begins_the_same():
    fake = small({"m": "Pay.", "m-2023": "Pay."}, [unit("u1", 0, 4, claims=["c1"])], small_verdict("m-2023", "Pay.", None))
    now, before = (dict(namespace="n", apiVersion=BIBO, kind="Manual", name=m) for m in ("m", "m-2023"))
    old = {"namespace": "n", "apiVersion": EV_API, "kind": "Corpus", "name": "old"}
    fake._put({"apiVersion": EV_API, "kind": "Corpus", "metadata": {"name": "old", "namespace": "n"}, "spec": {"dcterms": {"hasPart": before}}})
    fake._put({"apiVersion": EV_API, "kind": "Corpus", "metadata": {"name": "corpus", "namespace": "n"},
               "spec": {"dcterms": {"hasPart": now, "isVersionOf": old}}})
    fake.documents = {k: v for k, v in fake.documents.items() if not k[1].endswith(".ledger.json")}
    assert load(fake, "n").lost == frozenset()


# The gate they give

@pytest.mark.parametrize("evidence, check, had, read, expected", [
    ("auto-accepted", None, False, True, "auto-accepted"),
    ("escalated", None, False, True, "escalated"),
    ("auto-accepted", Check(PASSED, ""), False, True, "auto-accepted"),
    ("insufficient", Check(PASSED, ""), True, True, "insufficient"),
    ("auto-accepted", Check(FAILED, "x"), True, True, "insufficient"),
    ("escalated", Check(FAILED, "x"), True, True, "insufficient"),
    ("auto-accepted", Check(STALE, "x"), True, True, "insufficient"),
    ("auto-accepted", Check(NEVER, "x"), True, True, "auto-accepted"),
    ("auto-accepted", Check(NEVER, "x"), False, True, "insufficient"),
    ("escalated", Check(NEVER, "x"), True, True, "insufficient"),
    ("auto-accepted", None, True, False, "auto-accepted"),
    ("auto-accepted", None, False, False, "insufficient"),
])
def test_final_gate(evidence, check, had, read, expected):
    assert final_gate(evidence, check, had, read) == expected


def test_no_check_accepts_what_the_evidence_does_not():
    for evidence in ("escalated", "insufficient"):
        for check in (None, *(Check(state, "") for state in (PASSED, FAILED, STALE, NEVER))):
            for had in (True, False):
                for read in (True, False):
                    assert final_gate(evidence, check, had, read) in (evidence, "insufficient")


# What is read

class Counting(FakeChthonios):
    def __init__(self, fake):
        self.__dict__ = fake.__dict__
        self.listed, self.got = [], []

    def list(self, api, ns, kind):
        self.listed.append(kind)
        return super().list(api, ns, kind)

    def get(self, api, ns, kind, name):
        self.got.append(name)
        return super().get(api, ns, kind, name)


def test_no_verdicts_lists_no_statements():
    fake = Counting(served())
    s = of_claim(fake, "s02-c01")[0]
    fake.listed.clear()
    found = load(fake)
    assert "Verdict" in fake.listed and "Statement" not in fake.listed
    assert found.faithful == {} and len(found.complete) == 21
    assert {c.state for c in found.complete.values()} == {NEVER}
    assert found.of(s) == Check(NEVER, "claim s02-c01 has not been checked")


def test_each_source_is_read_once():
    fake = Counting(served(verdict("faithful", "s02-c01")))
    found = load(fake)
    for s in FakeChthonios.list(fake, CTX_API, NS, "Statement"):
        found.of(s)
    assert [fake.got.count(f"s0{i}") for i in range(1, 6)] == [1] * 5


def test_without_one_current_version_there_are_no_checks():
    fake = served(verdict("faithful", "s02-c01"))
    s = of_claim(fake, "s02-c01")[0]
    fake._put({"apiVersion": EV_API, "kind": "Corpus", "metadata": {"name": "other", "namespace": NS}, "spec": {}})
    found = load(fake)
    assert (found.faithful, found.complete, found.of(s)) == ({}, {}, None)


def test_without_a_usable_ledger_no_source_is_read():
    fake = Counting(served(verdict("faithful", "s02-c01")))
    s = of_claim(fake, "s02-c01")[0]
    del fake.documents[(NS, LEDGER)]
    found = load(fake)
    fake.got.clear()
    assert found.of(s) is None and fake.got == []

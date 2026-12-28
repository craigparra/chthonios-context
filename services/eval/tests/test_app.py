import threading
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from eval_service import app as service, worker
from eval_service.app import create_app
from eval_service.model import Method
from eval_service.refs import EV_API
from eval_service.rescore import Rescorer
from eval_service.worker import Debouncer
from fake_client import FakeChthonios
from test_events import CORPUS, H, LINK, T, claimed, headers, resource, written
from test_rescore import NS, backed


class Recorder:
    def __init__(self):
        self.calls, self.namespaces = [], []

    def rescore(self, target):
        self.calls.append(target)
        return []

    def rescore_namespace(self, ns, faults=None):
        self.namespaces.append(ns)
        return 7

    method_label = "default 1.0.0"


def make(delay=60.0):
    rec = Recorder()
    deb = Debouncer(delay, rec.rescore)
    return rec, deb, TestClient(create_app(rec, deb))


def test_burst_debounced():
    rec, deb, client = make()
    for _ in range(50):
        assert client.post("/events", json=LINK, headers=H).status_code == 200
    assert deb.pending() == 1
    deb.flush()
    assert rec.calls == [T]


def test_non_eval_event_accepted_and_ignored():
    rec, deb, client = make()
    r = client.post("/events", json={"kind": "Person", "spec": {}})
    assert r.status_code == 200 and r.json()["targets"] == 0
    assert deb.pending() == 0


def test_rescore_namespace_endpoint():
    rec, deb, client = make()
    r = client.post("/rescore", params={"namespace": "acme"})
    assert r.json() == {"namespace": "acme", "rescored": 7} and rec.namespaces == ["acme"]


def test_health():
    rec, deb, client = make()
    r = client.get("/health")
    assert r.status_code == 200 and r.json()["status"] == "ok" and r.json()["method"] == "default 1.0.0"


def test_debouncer_runs_due_targets_in_background():
    import time
    rec = Recorder()
    deb = Debouncer(0.05, rec.rescore)
    deb.start()
    try:
        deb.add(T)
        for _ in range(100):
            if rec.calls:
                break
            time.sleep(0.02)
        assert rec.calls == [T]
    finally:
        deb.stop()


def test_handler_error_does_not_stop_worker():
    calls = []

    def boom(target):
        calls.append(target)
        raise RuntimeError("down")

    deb = Debouncer(60, boom)
    deb.add(T)
    deb.flush()
    deb.add(T)
    deb.flush()
    assert len(calls) == 2


def test_a_burst_of_verdicts_causes_one_rescore(monkeypatch):
    clock = [100.0]
    monkeypatch.setattr(worker, "time", SimpleNamespace(monotonic=lambda: clock[0]))
    rec = Recorder()
    deb = Debouncer(2.0, rec.rescore)
    client = TestClient(create_app(rec, deb, check_delay=30.0))

    def pass_time(seconds):
        clock[0] += seconds
        while t := deb._take(everything=False):     # what the debouncer's thread does
            deb._handle(t)

    for _ in range(20):         # each one starts the quiet period again
        assert client.post("/events", json=resource("Verdict"), headers=headers()).json() == {"targets": 1}
        pass_time(10)
    assert rec.calls == [] and deb.pending() == 1
    client.post("/events", json=LINK, headers=H)
    pass_time(2)                # an evidence link waits only for the usual delay
    assert rec.calls == [T]
    pass_time(17)
    assert rec.calls == [T]
    pass_time(1)
    assert rec.calls == [T, CORPUS]
    pass_time(100)
    assert rec.calls == [T, CORPUS] and deb.pending() == 0


def test_three_hundred_changed_statements_cause_one_rescore(monkeypatch):
    clock = [100.0]
    monkeypatch.setattr(worker, "time", SimpleNamespace(monotonic=lambda: clock[0]))
    rec = Recorder()
    deb = Debouncer(2.0, rec.rescore)
    client = TestClient(create_app(rec, deb, check_delay=30.0))

    def run_due():
        while t := deb._take(everything=False):
            deb._handle(t)

    for i in range(300):
        assert client.post("/events", json=claimed(f"c{i}", name=f"s{i}"), headers=written()).json() == {"targets": 1}
        clock[0] += 3           # longer than an evidence link's delay
        run_due()
    assert rec.calls == [] and deb.pending() == 1
    clock[0] += 27
    run_due()
    assert rec.calls == [CORPUS] and deb.pending() == 0


def test_a_flush_runs_namespaces_last():
    rec = Recorder()
    deb = Debouncer(60.0, rec.rescore)
    other, second = {**CORPUS, "name": "other"}, {**T, "name": "a"}
    for t in (CORPUS, T, other, second):
        deb.add(t)
    deb.flush()
    assert rec.calls == [T, second, CORPUS, other]


class Slow:
    """A handler that holds its first target until it is released."""

    def __init__(self):
        self.began, self.release, self.calls, self.finished = threading.Event(), threading.Event(), [], []

    def __call__(self, target):
        self.calls.append(target)
        self.began.set()
        assert self.release.wait(10)
        self.finished.append(target)


def stopping(deb, slow):
    """Tell the debouncer to stop while it is on a target, and only then let that target finish."""
    stopper = threading.Thread(target=deb.stop, kwargs={"timeout": 10})
    stopper.start()
    assert deb._stop.wait(10)
    slow.release.set()
    stopper.join(10)
    assert not stopper.is_alive()


def test_a_running_rescore_finishes_before_stop_returns():
    slow = Slow()
    deb = Debouncer(0.0, slow)
    deb.add(CORPUS)
    deb.start()
    assert slow.began.wait(10) and deb.pending() == 0
    stopping(deb, slow)
    assert slow.finished == [CORPUS]


def test_stop_waits_no_longer_than_it_is_told():
    waited = []
    deb = Debouncer(60.0, Recorder().rescore)
    for given in ({}, {"timeout": 1}):
        deb._thread = SimpleNamespace(join=lambda timeout: waited.append(timeout))
        deb.stop(**given)
    assert waited == [50, 1]


def test_a_link_due_with_a_namespace_goes_first_and_the_rest_waits_for_the_flush():
    slow = Slow()
    deb = Debouncer(0.0, slow)
    deb.add(CORPUS)
    deb.add(T)
    deb.start()
    assert slow.began.wait(10) and deb.pending() == 1
    stopping(deb, slow)
    assert slow.finished == [T] and deb.pending() == 1      # told to stop, it starts nothing new
    deb.flush()
    assert slow.finished == [T, CORPUS] and deb.pending() == 0


def test_due_targets_run_by_kind_and_then_by_due_time():
    rec = Recorder()
    deb = Debouncer(60.0, rec.rescore)
    other, second = {**CORPUS, "name": "other"}, {**T, "name": "a"}
    for t, delay in ((CORPUS, 2), (other, 1), (T, 4), (second, 3)):
        deb.add(t, delay)
    deb.flush()
    assert rec.calls == [second, T, other, CORPUS]


def test_a_handler_that_raises_does_not_stop_the_next_target():
    calls, both = [], threading.Event()

    def boom(target):
        calls.append(target)
        if len(calls) == 2:
            both.set()
        raise RuntimeError("down")

    deb = Debouncer(0.0, boom)
    deb.add(CORPUS)
    deb.add(T)
    deb.start()
    try:
        assert both.wait(10)
    finally:
        deb.stop()
    assert calls == [T, CORPUS]


def test_the_check_delay_comes_from_the_environment(monkeypatch):
    given = []
    monkeypatch.setattr(service, "create_app", lambda *args, **kw: given.append(kw["check_delay"]))
    monkeypatch.delenv("EVAL_CHECK_DEBOUNCE_SECONDS", raising=False)
    service.build()
    monkeypatch.setenv("EVAL_CHECK_DEBOUNCE_SECONDS", "1.5")
    service.build()
    assert given == [30.0, 1.5]


class FakeSimilar:
    def __init__(self, found=None):
        self.found, self.asked = found or [], []

    def find(self, target):
        self.asked.append(target)
        return self.found


def make_verbs(similar=None, rescored=7):
    rec = Recorder()
    rec.rescore_namespace = lambda ns, faults=None: (rec.namespaces.append(ns), rescored)[1]
    deb = Debouncer(60.0, rec.rescore)
    return rec, TestClient(create_app(rec, deb, similar=similar or FakeSimilar([{"name": "e-1"}])))


def verb(v, ns="acme", name="s-1"):
    h = {"x-chth-iac-event-verb": v, "x-chth-iac-event-name": name}
    if ns:
        h["x-chth-iac-event-namespace"] = ns
    return h


def test_verbs_similar_matches_get():
    rec, client = make_verbs()
    r = client.post("/verbs", json={}, headers=verb("similar"))
    g = client.get("/similar", params={"namespace": "acme", "statement": "s-1"})
    assert r.status_code == 200 and r.json() == g.json() and r.json()["candidates"] == [{"name": "e-1"}]


def test_verbs_rescore_matches_post():
    rec, client = make_verbs()
    r = client.post("/verbs", json={}, headers=verb("rescore"))
    assert r.status_code == 200 and r.json() == {"namespace": "acme", "rescored": 7} and rec.namespaces == ["acme"]


def test_verbs_unknown_is_400():
    rec, client = make_verbs()
    r = client.post("/verbs", json={}, headers=verb("explode"))
    assert r.status_code == 400 and r.json() == {"error": "unknown verb explode"}


def test_verbs_missing_namespace_is_400():
    rec, client = make_verbs()
    r = client.post("/verbs", json={}, headers=verb("similar", ns=None))
    assert r.status_code == 400 and "namespace" in r.json()["error"]


def test_verbs_empty_namespace():
    rec, client = make_verbs(similar=FakeSimilar([]), rescored=0)
    assert client.post("/verbs", json={}, headers=verb("similar", ns="empty")).json()["candidates"] == []
    assert client.post("/verbs", json={}, headers=verb("rescore", ns="empty")).json()["rescored"] == 0


@pytest.mark.parametrize("path", ["verbs", "rescore"])
def test_a_rescore_names_what_is_at_fault(path):
    fault = {"kind": "Statement", "name": "long", "reason": "its Assessment can't be stored"}
    rec, client = make_verbs(rescored=3)
    rec.rescore_namespace = lambda ns, faults=None: (faults.append(fault), 3)[1]
    r = client.post("/verbs", json={}, headers=verb("rescore", ns="acme")) if path == "verbs" else client.post("/rescore?namespace=acme")
    assert r.status_code == 200 and r.json() == {"namespace": "acme", "rescored": 3, "faults": [fault]}


@pytest.mark.parametrize("path", ["verbs", "rescore"])
@pytest.mark.parametrize("docs, kind, name", [
    (backed("a") + [{"apiVersion": EV_API, "kind": "Heuristic", "metadata": {"name": "bad-one", "namespace": "eval"},
                     "spec": {"eval": {"weight": "heavy"}}}], "Heuristic", "bad-one"),
    (backed("l" * 118), "Statement", "l" * 118)])
def test_a_rescore_that_stops_says_why(path, docs, kind, name):
    rescorer = Rescorer(FakeChthonios(docs), Method.default())
    client = TestClient(create_app(rescorer, Debouncer(60.0, rescorer.rescore)), raise_server_exceptions=False)
    r = client.post("/verbs", json={}, headers=verb("rescore", ns=NS)) if path == "verbs" else client.post(f"/rescore?namespace={NS}")
    assert r.status_code == 400 and name in r.json()["error"] + r.json()["faults"][0]["name"]
    assert [(f["kind"], f["name"]) for f in r.json()["faults"]] == [(kind, name)]


def debounced(monkeypatch, delay=2.0):
    """A debouncer on a clock that the test moves, the targets it ran, and what its thread does."""
    clock, ran = [100.0], []
    monkeypatch.setattr(worker, "time", SimpleNamespace(monotonic=lambda: clock[0]))
    deb = Debouncer(delay, ran.append)

    def step():
        if t := deb._take(everything=False):
            deb._handle(t)
    return clock, ran, deb, step


def statements(n):
    return [{**T, "name": f"s{i}"} for i in range(n)]


def test_a_namespace_that_has_waited_takes_its_turn_before_more_statements(monkeypatch):
    clock, ran, deb, step = debounced(monkeypatch)
    deb.add(CORPUS, 30.0)
    waiting = statements(40)
    for t in waiting:
        deb.add(t)
    clock[0] += 30
    for _ in range(15):     # 4 s each, so the namespace has been due for less than a minute
        step()
        clock[0] += 4
    assert ran == waiting[:15]
    step()
    step()
    assert ran[15:] == [CORPUS, waiting[15]]


def test_a_namespace_that_is_written_to_again_keeps_its_place(monkeypatch):
    clock, ran, deb, step = debounced(monkeypatch)
    deb.add(CORPUS, 30.0)
    for t in statements(100):
        deb.add(t)
    clock[0] += 30
    for _ in range(4):      # a verdict every 40 s, so it is due again before it has waited a minute
        deb.add(CORPUS, 30.0)
        for _ in range(10):
            step()
            clock[0] += 4
    assert ran.count(CORPUS) == 1


def test_a_namespace_waits_for_its_quiet_period_however_long_it_is_written_to(monkeypatch):
    clock, ran, deb, step = debounced(monkeypatch)
    for t in statements(100):
        deb.add(t)
    for _ in range(50):
        deb.add(CORPUS, 30.0)
        step()
        clock[0] += 4
    assert CORPUS not in ran


def test_a_flush_still_runs_the_statements_before_a_namespace_that_has_waited(monkeypatch):
    clock, ran, deb, step = debounced(monkeypatch)
    deb.add(CORPUS, 30.0)
    deb.add(T)
    clock[0] += 500
    deb.flush()
    assert ran == [T, CORPUS]

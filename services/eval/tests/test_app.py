from fastapi.testclient import TestClient

from eval_service.app import create_app
from eval_service.worker import Debouncer
from test_events import H, LINK, T


class Recorder:
    def __init__(self):
        self.calls, self.namespaces = [], []

    def rescore(self, target):
        self.calls.append(target)
        return []

    def rescore_namespace(self, ns):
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

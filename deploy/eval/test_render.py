"""Tests for the eval Route template and its renderings (deploy/eval/render.sh). Run from the repository root:
.venv/bin/python -I deploy/eval/test_render.py"""
import re
import subprocess
import unittest
from pathlib import Path

import yaml

HERE = Path(__file__).parent
STANDALONE_TOPIC = "disruptor:PRIVILEGED.TOPIC.SERVICE.IAC.V1.EVENT?multipleConsumers=true"
FULL_TOPIC = "master:eval-evidence:jms:topic:PRIVILEGED.TOPIC.SERVICE.IAC.V1.EVENT?concurrentConsumers=1&maxConcurrentConsumers=1"


def render(env):
    return subprocess.run([str(HERE / "render.sh"), str(HERE / env)], check=True, capture_output=True, text=True).stdout


def resources(text):
    return [d for d in yaml.safe_load_all(text) if d]


def routes(text):
    return {r["route"]["id"]: r["route"] for d in resources(text) for r in d["spec"]["definition"]}


def holds(simple, headers, body):
    """Whether one of the template's conditions holds. Only the forms it uses are known."""
    left, op, right = re.fullmatch(r"\$\{(.+?)\} (==|in|contains|regex) '(.*)'", simple, re.S).groups()
    value = body if left == "body" else headers.get(re.fullmatch(r"header\[(.+)\]", left)[1])
    return {"==": lambda: value == right, "in": lambda: value in right.split(","), "contains": lambda: right in value,
            "regex": lambda: re.fullmatch(right, value) is not None}[op]()


def sent(steps, headers, body, removed=()):
    """Where the steps send an event, each with the header patterns removed on the way."""
    out, removed = [], list(removed)
    for step in steps:
        ((name, s),) = step.items()
        if name == "filter":
            out += sent(s["steps"], headers, body, removed) if holds(s["simple"], headers, body) else []
        elif name == "choice":
            chosen = next((w for w in s["when"] if holds(w["simple"], headers, body)), s.get("otherwise", {"steps": []}))
            out += sent(chosen["steps"], headers, body, removed)
        elif name == "removeHeaders":
            removed.append(s["pattern"])
        elif name == "to":
            out.append((s["uri"], removed))
        elif name != "convertBodyTo":
            raise AssertionError(f"unknown step {name}")
    return out


EVAL, CONTEXT = "eval.chthonios.org/v1", "context.chthonios.org/v1"
WRITES = ("create", "update", "patch", "delete")


def link(name):
    return '{"spec":{"predicate":{"namespace":"eval","kind":"ObjectProperty","name":"%s"}}}' % name


def claimed(name, ns="acme"):
    """A Statement with a claim, as the server writes an event's body."""
    return ('{"metadata":{"annotations":{"context.chthonios.org/claim":"s02-c01"}},'
            '"spec":{"predicate":{"namespace":"%s","kind":"ObjectProperty","name":"%s"}}}') % (ns, name)


class RenderTest(unittest.TestCase):
    def setUp(self):
        self.out = {e: render(e) for e in ("standalone.env", "full.env")}

    def test_no_unrendered_variables(self):
        for text in self.out.values():
            self.assertNotIn("$EVAL_", text)
            self.assertNotIn("${EVAL_", text)

    def test_simple_expressions_survive(self):
        for text in self.out.values():
            self.assertIn("${header[x-chth-iac-event-verb]}", text)
            self.assertIn("${body}", text)

    def test_standalone_uris(self):
        r = routes(self.out["standalone.env"])
        self.assertEqual(r["eval-evidence-topic"]["from"]["uri"], STANDALONE_TOPIC)
        self.assertEqual(r["eval-evidence-forward"]["from"]["uri"], "seda:EVAL.EVIDENCE.V1")
        self.assertIn("http://eval:8000/events", self.out["standalone.env"])

    def test_full_uris(self):
        r = routes(self.out["full.env"])
        self.assertEqual(r["eval-evidence-topic"]["from"]["uri"], FULL_TOPIC)
        self.assertEqual(r["eval-evidence-forward"]["from"]["uri"], "jms:queue:EVAL.EVIDENCE.V1?concurrentConsumers=1&maxConcurrentConsumers=2")
        self.assertIn("{{chthonios.eval.uri:http://localhost:8000}}/events?httpMethod=POST", self.out["full.env"])

    def test_safeguards(self):
        for text in self.out.values():
            self.assertIn("${header[x-chth-iac-event-verb]} in 'create,update,patch,delete'", text)
            self.assertIn("(supports|refutes)", text)
            self.assertIn('pattern: "x-chth-iam*"', text)
            self.assertIn("${header[x-chth-iac-event-api-version]} == 'context.chthonios.org/v1'", text)

    def topic(self, kind, api, verb, body="{}"):
        """Where each rendering's topic Route sends an event, and that rendering's queue."""
        h = {"x-chth-iac-event-kind": kind, "x-chth-iac-event-api-version": api, "x-chth-iac-event-verb": verb}
        for text in self.out.values():
            r = routes(text)
            yield sent(r["eval-evidence-topic"]["from"]["steps"], h, body), r["eval-evidence-forward"]["from"]["uri"].split("?")[0]

    def test_topic_passes_evidence_links_and_verdicts(self):
        for verb in WRITES:
            for event in (("Statement", CONTEXT, verb, link("supports")), ("Statement", CONTEXT, verb, link("refutes")),
                          ("Verdict", EVAL, verb), ("Verdict", EVAL, verb, "")):
                for got, queue in self.topic(*event):
                    self.assertEqual([(uri.split("?")[0], removed) for uri, removed in got], [(queue, ["x-chth-iam*"])], event)

    def test_topic_passes_a_statement_with_a_claim_once(self):
        for verb in WRITES:
            for body in (claimed("likes"), claimed("supports", "eval"), claimed("refutes", "eval")):
                for got, queue in self.topic("Statement", CONTEXT, verb, body):
                    self.assertEqual([(uri.split("?")[0], removed) for uri, removed in got], [(queue, ["x-chth-iam*"])], (verb, body))

    def test_topic_passes_no_other_event_that_has_a_claim(self):
        events = [("Statement", CONTEXT, verb, claimed("likes")) for verb in ("get", "list", "execute")]
        events += [("Statement", "rdf.chthonios.org/v1", "create", claimed("likes")), ("Statement", CONTEXT, "delete", ""),
                   ("Statement", CONTEXT, "create", claimed("likes").replace("claim", "evidence"))]
        events += [(k, EVAL, "create", claimed("likes")) for k in ("Assessment", "CorpusAssessment", "CorpusGap", "Evidence")]
        for event in events:
            for got, _ in self.topic(*event):
                self.assertEqual(got, [], event)

    def test_topic_passes_nothing_else(self):
        events = [(k, a, v, b) for v in ("get", "list") for k, a, b in (("Statement", CONTEXT, link("supports")), ("Verdict", EVAL, "{}"))]
        events += [("Statement", CONTEXT, "create", link("status")), ("Statement", "rdf.chthonios.org/v1", "create", link("supports")),
                   ("Verdict", "other.example.org/v1", "create")]
        events += [(k, EVAL, "create", link("supports")) for k in ("Assessment", "CorpusAssessment", "CorpusGap", "Evidence")]
        for event in events:
            for got, _ in self.topic(*event):
                self.assertEqual(got, [], event)

    def test_one_route_per_resource(self):
        # chthonios's RouteOperator finds, replaces and removes a Route's Camel route by spec.id: a resource holding
        # several routes, or a spec.id that isn't its route's id, is reloaded on its own create event (stopping the
        # running consumer) and never removed on delete.
        for text in self.out.values():
            rs = resources(text)
            self.assertEqual(sorted(d["metadata"]["name"] for d in rs), ["evidence-forward", "evidence-topic", "statement-verbs"])
            for d in rs:
                self.assertEqual(d["kind"], "Route")
                self.assertEqual(d["metadata"]["namespace"], "eval")
                self.assertEqual(len(d["spec"]["definition"]), 1)
                self.assertEqual(d["spec"]["id"], d["spec"]["definition"][0]["route"]["id"])

    def test_verbs_route(self):
        for env, text in self.out.items():
            v = routes(text)["eval-statement-verbs"]
            self.assertEqual(v["from"]["uri"], "direct:eval-statement-verbs")
            to = [s["to"]["uri"] for s in v["from"]["steps"] if "to" in s]
            self.assertEqual(len(to), 1)
            self.assertTrue(to[0].endswith("/verbs?httpMethod=POST&bridgeEndpoint=true"), to[0])
            removed = [s["removeHeaders"]["pattern"] for s in v["from"]["steps"] if "removeHeaders" in s]
            self.assertFalse(any(p.startswith("x-chth-iac") for p in removed), removed)


if __name__ == "__main__":
    unittest.main()

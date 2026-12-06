"""Tests for the eval Route template and its renderings (deploy/eval/render.sh). Run from the repository root:
.venv/bin/python -I deploy/eval/test_render.py"""
import subprocess
import unittest
from pathlib import Path

import yaml

HERE = Path(__file__).parent
STANDALONE_TOPIC = "disruptor:PRIVILEGED.TOPIC.SERVICE.IAC.V1.EVENT?multipleConsumers=true"
FULL_TOPIC = "master:eval-evidence:jms:topic:PRIVILEGED.TOPIC.SERVICE.IAC.V1.EVENT?concurrentConsumers=1&maxConcurrentConsumers=1"


def render(env):
    return subprocess.run([str(HERE / "render.sh"), str(HERE / env)], check=True, capture_output=True, text=True).stdout


def routes(text):
    return {r["route"]["id"]: r["route"] for r in yaml.safe_load(text)["spec"]["definition"]}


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

"""Tests that a vocabulary's verbs file gives its kinds their verbs, and each verb a schema for its body.

    .venv/bin/python -I -m unittest discover -s tools -p 'test_verbs.py' -v
"""
import json
import unittest
from pathlib import Path

import yaml
from jsonschema import Draft202012Validator

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "tools" / "testdata" / "verbs"
VOCABS = yaml.safe_load((ROOT / "vocabularies.yaml").read_text())["vocabularies"]
STANDARD = ["create", "update", "delete", "delete-collection", "get", "list"]
ADDED = ["check", "step", "run", "judge", "emit", "outline", "trace"]
PREFIX = "flow-chthonios-org-v1-Flow-"
# A binding's one verb, which the flow service answers too.
BOUND = ["check"]
BOUND_PREFIX = "flow-bind-chthonios-org-v1-Binding-"


def docs(path):
    return [d for d in yaml.load_all(Path(path).read_text(), Loader=yaml.CSafeLoader) if d]


class VerbsTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.kinds = {(v, d["spec"]["kind"]): d["spec"] for v in VOCABS for d in docs(ROOT / v / "CustomResourceDefinitions.yaml")}
        cls.schemas = {d["metadata"]["name"]: d["spec"]["schema"] for v in ("flow", "flow-bind") for d in docs(ROOT / v / "ref-schemas.yaml")}

    def test_flow_has_the_seven_verbs_after_the_standard_ones(self):
        self.assertEqual(self.kinds["flow", "Flow"]["verbs"], STANDARD + ADDED)

    def test_the_advice_sends_those_verbs_to_the_flow_service(self):
        self.assertEqual(self.kinds["flow", "Flow"].get("advice"),
                         [{"advice": "before", "verbs": ADDED, "actions": [{"uri": "direct:flow-verbs?block=false"}]}])

    def test_no_other_generated_kind_has_extra_verbs_or_advice(self):
        extra = [k for k, spec in self.kinds.items() if spec["verbs"] != STANDARD or "advice" in spec]
        self.assertEqual(extra, [("flow", "Flow"), ("flow-bind", "Binding")])

    def test_a_binding_has_check_and_the_flow_service_answers_it(self):
        self.assertEqual(self.kinds["flow-bind", "Binding"]["verbs"], STANDARD + BOUND)
        self.assertEqual(self.kinds["flow-bind", "Binding"].get("advice"),
                         [{"advice": "before", "verbs": BOUND, "actions": [{"uri": "direct:flow-verbs?block=false"}]}])
        schema = self.schemas[BOUND_PREFIX + "check"]
        Draft202012Validator.check_schema(schema)
        self.assertIs(schema["additionalProperties"], False)

    def test_bodies_of_a_binding_s_check(self):
        for folder, refused in (("good", 0), ("refused", 1)):
            files = sorted((DATA / "binding" / folder).glob("*.json"))
            self.assertGreaterEqual(len(files), 2)
            for f in files:
                with self.subTest(f.stem):
                    errors = list(Draft202012Validator(self.schemas[BOUND_PREFIX + "check"]).iter_errors(json.loads(f.read_text())))
                    self.assertEqual(len(errors), refused, [e.message for e in errors])

    def test_each_verb_has_a_schema(self):
        self.assertEqual(sorted(n for n in self.schemas if n.startswith(PREFIX)), sorted(PREFIX + v for v in ADDED))
        for verb in ADDED:
            schema = self.schemas[PREFIX + verb]
            with self.subTest(verb):
                Draft202012Validator.check_schema(schema)
                self.assertEqual(schema["$id"], f"https://iac.chthonios.org/json-schemas/{PREFIX}{verb}")
                self.assertIs(schema["additionalProperties"], False)

    def bodies(self, folder):
        files = sorted((DATA / folder).glob("*.json"))
        self.assertEqual({f.stem.split("-")[0] for f in files}, set(ADDED), f"{folder} covers every verb")
        for f in files:
            schema = self.schemas.get(PREFIX + f.stem.split("-")[0])
            self.assertIsNotNone(schema, f"no schema for {f.stem}")
            yield f.stem, [e.message for e in Draft202012Validator(schema).iter_errors(json.loads(f.read_text()))]

    def test_good_bodies_pass(self):
        for name, errors in self.bodies("good"):
            with self.subTest(name):
                self.assertEqual(errors, [])

    def test_refused_bodies_are_refused_for_one_reason(self):
        for name, errors in self.bodies("refused"):
            with self.subTest(name):
                self.assertEqual(len(errors), 1, errors)


if __name__ == "__main__":
    unittest.main()

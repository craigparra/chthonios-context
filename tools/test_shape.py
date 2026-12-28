"""Tests that a vocabulary's shape file tightens its kinds, and that it agrees with the Turtle.

    .venv/bin/python -I -m unittest discover -s tools -p 'test_shape.py' -v
"""
import subprocess
import unittest
from pathlib import Path

import yaml
from jsonschema import Draft202012Validator
from referencing import Registry, Resource

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "tools" / "testdata" / "shape"
VOCABS = yaml.safe_load((ROOT / "vocabularies.yaml").read_text())["vocabularies"]
SHAPED = [v for v in VOCABS if (ROOT / v / "shape.yaml").exists()]


def docs(path):
    return [d for d in yaml.load_all(Path(path).read_text(), Loader=yaml.CSafeLoader) if d]


def null_types(s):
    """The server's seeds write a nullable as the bare string "null". Read it as a schema."""
    if isinstance(s, dict):
        return {k: ([{"type": "null"} if x == "null" else null_types(x) for x in v] if k in ("anyOf", "oneOf", "allOf") else null_types(v)) for k, v in s.items()}
    if isinstance(s, list):
        return [null_types(x) for x in s]
    return s


def load_schemas():
    shared = []
    for p in ["default/ResourceSchema/index.yaml", "default/ResourceSchema/context.yaml", "rdfs/schemas.yaml"] + [f"{v}/ref-schemas.yaml" for v in VOCABS]:
        if (ROOT / p).exists():
            shared += [null_types(d["spec"]["schema"]) for d in docs(ROOT / p) if d.get("kind") == "ResourceSchema" and "schema" in d["spec"]]
    kinds = {}
    for v in VOCABS:
        p = ROOT / v / "CustomResourceDefinitions.yaml"
        if p.exists():
            for d in docs(p):
                kinds[(d["spec"]["apiVersion"], d["spec"]["kind"])] = d["spec"]["schema"]["schema"]
    registry = Registry().with_resources([(s["$id"], Resource.from_contents(s)) for s in shared + list(kinds.values())])
    return kinds, registry


class ShapeTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.kinds, cls.registry = load_schemas()

    def errors(self, doc):
        schema = self.kinds.get((doc["apiVersion"], doc["kind"]))
        self.assertIsNotNone(schema, f"no kind {doc['apiVersion']}/{doc['kind']}")
        return [f"{e.message[:120]} at {'/'.join(map(str, e.absolute_path))}" for e in Draft202012Validator(schema, registry=self.registry).iter_errors(doc)]

    def test_there_is_a_shaped_vocabulary(self):
        self.assertIn("flow", SHAPED)
        self.assertIn("flow-bind", SHAPED)

    def test_good_documents_pass(self):
        good = docs(DATA / "good.yaml")
        self.assertEqual(len(good), 41)
        for doc in good:
            with self.subTest(doc["kind"] + "/" + doc["metadata"]["name"]):
                self.assertEqual(self.errors(doc), [])

    def test_refused_documents_are_refused(self):
        files = sorted((DATA / "refused").glob("*.yaml"))
        self.assertEqual(len(files), 144)
        for f in files:
            with self.subTest(f.stem):
                self.assertNotEqual(self.errors(docs(f)[0]), [], f"{f.stem} must be refused")

    def test_a_miss_may_name_each_cause(self):
        """The good miss names none, so no cause passes too."""
        miss = next(d for d in docs(DATA / "good.yaml") if d["kind"] == "SpotCheck" and d["spec"]["eval"]["answer"] == "missing")
        self.assertNotIn("cause", miss["spec"]["eval"])
        for cause in ("not-loaded", "not-split", "lost-in-extraction", "lost-context", "lost-in-modelling", "missed-by-checker"):
            miss["spec"]["eval"]["cause"] = cause
            with self.subTest(cause):
                self.assertEqual(self.errors(miss), [])

    def test_each_refused_document_differs_from_a_good_one_in_one_way(self):
        """So a document is refused for its own reason, and not because the fixture is malformed elsewhere."""
        good = {(d["kind"], d["metadata"]["name"]): d for d in docs(DATA / "good.yaml")}
        for f in sorted((DATA / "refused").glob("*.yaml")):
            doc = docs(f)[0]
            base = good[(doc["kind"], doc["metadata"]["name"])]
            with self.subTest(f.stem):
                self.assertEqual(self.errors(base), [])
                self.assertNotEqual(doc, base)

    def test_no_generated_kind_holds_a_yaml_anchor(self):
        """The server stores an alias as text, such as "id001", and that part of the schema then refuses nothing. A shape
        file may use anchors; the generated files must write each use out in full."""
        import re
        for v in VOCABS:
            for name in ("CustomResourceDefinitions.yaml", "ref-schemas.yaml"):
                p = ROOT / v / name
                if p.exists():
                    with self.subTest(f"{v}/{name}"):
                        self.assertEqual(re.findall(r"(?m)(?:^|[\s\[,])[&*]id\d+\b", p.read_text())[:3], [])

    def test_the_shape_names_only_properties_the_turtle_gives_that_kind(self):
        for v in SHAPED:
            shape = yaml.safe_load((ROOT / v / "shape.yaml").read_text())
            for kind, rules in shape.items():
                if kind.startswith("x-"):
                    continue
                group = self.kinds[(f"{v}.chthonios.org/v1", kind)]["properties"]["spec"]["properties"][v]["properties"]
                declared = {d["metadata"]["name"] for d in docs(ROOT / v / "properties.yaml")}
                named = set(rules.get("properties", {})) | set(rules.get("required", []))
                with self.subTest(f"{v}:{kind}"):
                    self.assertEqual(named - set(group), set(), "the shape names a field the kind doesn't have")
                    self.assertEqual(named - declared, set(), "the shape names a property the Turtle doesn't declare")

    def test_a_vocabulary_without_a_shape_is_generated_as_before(self):
        """Apart from a group for each new vocabulary, the committed kinds of an unshaped vocabulary don't change."""
        diff = subprocess.run(["git", "diff", "HEAD", "--unified=0", "--", "claim/CustomResourceDefinitions.yaml"],
                              cwd=ROOT, check=True, capture_output=True, text=True).stdout
        changed = [line[1:].strip() for line in diff.splitlines() if line[:1] in "+-" and line[:3] not in ("+++", "---")]
        allowed = {f"{v}:" for v in SHAPED} | {"type: object", "additionalProperties: false", "properties: {}"}
        other = [c for c in changed if c not in allowed and not any(c.startswith("description:") and f"'{v} properties" in c for v in SHAPED)
                 and "generated-from" not in c]
        self.assertEqual(other, [])


if __name__ == "__main__":
    unittest.main()

"""Tests that the eight BACM vocabularies hold the whole of OMG's file.

    .venv/bin/python -I -m unittest discover -s tools -p 'test_bacm.py' -v
"""
import hashlib
import json
import re
import subprocess
import unittest
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "bacm" / "source" / "dtc-2023-05-06.ttl"
KINDS = {"bacm": 13, "bacm-smm": 4, "bacm-sgy": 20, "bacm-cap": 40, "bacm-prd": 17, "bacm-prc": 5, "bacm-cus": 19, "bacm-org": 20}


def triples(path):
    nt = subprocess.run(["riot", "--output=nt", str(path)], check=True, capture_output=True, text=True).stdout
    return [line for line in nt.splitlines() if line.strip()]


def docs(path):
    return [d for d in yaml.load_all((ROOT / path).read_text(), Loader=yaml.CSafeLoader) if d]


class BacmTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.source = triples(SOURCE)
        cls.split = [t for v in KINDS for t in triples(ROOT / v / "index.ttl")]

    def test_source_is_unchanged(self):
        self.assertEqual(hashlib.sha256(SOURCE.read_bytes()).hexdigest(),
                         "40383c7cb860fd6516767f8f2b356fd46a8ed42d01148ae4225579228e89d2fe")

    def test_nothing_is_lost(self):
        # The two axioms gain names, so they have no blank subject in the split files. Their own triples are left out.
        plain = lambda ts: {t for t in ts if "_:" not in t.split(' "')[0] and "/BACM_Model/disjoint-" not in t}
        self.assertEqual(plain(self.source), plain(self.split))

    def test_triple_count(self):
        self.assertEqual(len(self.source), 3271)
        self.assertEqual(len(self.split), 3271)

    def test_kinds(self):
        self.assertEqual({v: len(docs(f"{v}/CustomResourceDefinitions.yaml")) for v in KINDS}, KINDS)

    def test_target_keeps_both_meanings(self):
        names = lambda path: {d["metadata"]["name"] for d in docs(path)}
        self.assertIn("target", names("bacm-cus/classes.yaml"))
        self.assertIn("target", names("bacm-org/properties.yaml"))

    def test_axioms_are_loaded(self):
        axioms = {d["metadata"]["name"]: d for d in docs("bacm/instances.yaml") if d["kind"] == "AllDisjointClasses"}
        self.assertEqual({n: len(d["spec"]["owl"]["members"]["@list"]) for n, d in axioms.items()},
                         {"disjoint-abstracts": 4, "disjoint-elements": 9})

    def test_pages_name_real_kinds(self):
        for v in KINDS:
            page = (ROOT / v / "index.md").read_text()
            kinds = {d["spec"]["kind"] for d in docs(f"{v}/CustomResourceDefinitions.yaml")}
            row = next(l for l in page.splitlines() if l.startswith("| **Kinds**"))
            listed = set(re.findall(r"`([^`]+)`", row.split("|")[2]))
            relations = {l.split("`")[1] for l in page.splitlines() if re.match(r"\| `[^`]+` \| `", l) and v != "bacm"}
            self.assertEqual(listed | relations, kinds, v)

    def test_text_is_exact(self):
        # OMG's definitions, usage notes and examples reach the Statements unchanged, CRLF line ends included.
        fields = {"definition", "usageNote", "example"}
        want, got = set(), set()
        for v in KINDS:
            for line in (ROOT / v / "index.ttl").read_text().splitlines():
                m = re.match(r'<\S+/([^/>]+)> <\S*[#/](\w+)> (".*") \.$', line)
                if m and m[2] in fields:
                    want.add((m[1], m[2], json.loads(m[3])))
            for d in docs(f"{v}/statements.yaml"):
                s = d["spec"]
                p = s["predicate"] if isinstance(s["predicate"], str) else s["predicate"]["name"]
                if p.split(":")[-1] in fields:
                    got.add((s["subject"]["name"], p.split(":")[-1], s["object"]))
        self.assertEqual(len(want), 249)
        self.assertEqual(len(want - got), 0)


if __name__ == "__main__":
    unittest.main()

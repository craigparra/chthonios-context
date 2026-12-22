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
SOURCE = ROOT / "bacm" / "source" / "dtc-24-12-11.ttl"
KINDS = {"bacm": 12, "bacm-smm": 4, "bacm-sgy": 23, "bacm-cap": 46, "bacm-prd": 17, "bacm-prc": 5, "bacm-cus": 20, "bacm-org": 18}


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
                         "a8bb7157f4570056924db03aa6be296c7273b6f46922084f91ff65d98bcc6ca9")

    def test_nothing_is_lost(self):
        # The two axioms gain names, so they have no blank subject in the split files. Their own triples are left out.
        plain = lambda ts: {t for t in ts if "_:" not in t.split(' "')[0] and "/BACM_Model/disjoint-" not in t}
        self.assertEqual(plain(self.source), plain(self.split))

    def test_triple_count(self):
        self.assertEqual(len(self.source), 4182)
        self.assertEqual(len(self.split), 4182)

    def test_kinds(self):
        self.assertEqual({v: len(docs(f"{v}/CustomResourceDefinitions.yaml")) for v in KINDS}, KINDS)

    def test_dotted_properties_keep_omgs_name_as_their_label(self):
        # OMG's scopes.from_scopes is the property scopes_from_scopes, and its label holds OMG's name.
        dotted = {m[1] for t in self.source if (m := re.match(r"<\S+/([^/>]+\.[^/>]+)> ", t))}
        labels = {d["metadata"]["name"]: d["spec"]["rdfs"]["label"] for v in KINDS if v != "bacm-smm"
                  for d in docs(f"{v}/properties.yaml")}
        self.assertEqual(len(dotted), 178)
        self.assertEqual({n: labels.get(n.replace(".", "_")) for n in dotted}, {n: n for n in dotted})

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
                    want.add((m[1].replace(".", "_"), m[2], json.loads(m[3])))
            for d in docs(f"{v}/statements.yaml"):
                s = d["spec"]
                p = s["predicate"] if isinstance(s["predicate"], str) else s["predicate"]["name"]
                if p.split(":")[-1] in fields:
                    got.add((s["subject"]["name"], p.split(":")[-1], s["object"]))
        self.assertEqual(len(want), 267)
        self.assertEqual(len(want - got), 0)


if __name__ == "__main__":
    unittest.main()

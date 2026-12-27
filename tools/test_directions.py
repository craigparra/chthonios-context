"""Tests that every direction a binding vocabulary supplies can be followed or told.

    .venv/bin/python -I -m unittest discover -s tools -p 'test_directions.py' -v
"""
import re
import unittest
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parent.parent
VOCABS = yaml.safe_load((ROOT / "vocabularies.yaml").read_text())["vocabularies"]
BINDS = [v for v in VOCABS if v == "flow-bind" or v.startswith("flow-bind-")]
SLOTS = {"language", "component", "provides", "body", "naming", "layout", "tests", "command", "api", "mutation"}
# What every language supplies. An interface's slot is supplied only where the generator can follow it.
NEEDED = {"language", "provides", "body", "naming", "layout", "tests"}
# What a line of a target language looks like. A direction's text is prose.
CODE = re.compile(r"^\s*(def |class |import |from \w+ import |function |const |let |return |#include|\{|\}|```)|;\s*$|=>|\(\)\s*[:{]", re.M)


def directions(vocab):
    docs = yaml.load_all((ROOT / vocab / "instances.yaml").read_text(), Loader=yaml.CSafeLoader)
    return [d for d in docs if d and d["kind"] == "Direction" and d["apiVersion"] == "flow-bind.chthonios.org/v1"]


class DirectionsTest(unittest.TestCase):
    def test_there_is_a_core_and_a_language(self):
        self.assertIn("flow-bind", BINDS)
        for language in ("flow-bind-py", "flow-bind-js", "flow-bind-java", "flow-bind-rs"):
            self.assertIn(language, BINDS)
        self.assertLess(VOCABS.index("flow"), VOCABS.index("flow-bind"))
        for v in BINDS[1:]:
            self.assertLess(VOCABS.index("flow-bind"), VOCABS.index(v), "a language's vocabulary builds on the core")

    def test_every_direction_says_its_slot_its_mode_and_its_instruction(self):
        seen = 0
        for v in BINDS:
            for d in directions(v):
                seen += 1
                with self.subTest(f"{v}:{d['metadata']['name']}"):
                    self.assertEqual(d["metadata"]["namespace"], v)
                    group = d["spec"]["flow-bind"]
                    self.assertIn(group["slot"], SLOTS)
                    self.assertIn(group["mode"], {"determined", "instructed"})
                    self.assertTrue(d["spec"]["rdfs"]["label"].strip())
                    self.assertGreater(len(d["spec"]["rdfs"]["comment"].split()), 7, "the comment is the instruction")
                    if "interface" in group:
                        self.assertEqual(group["slot"], "provides", "only a provides direction answers an interface")
        self.assertGreaterEqual(seen, 14)

    def test_no_direction_holds_a_target_languages_source(self):
        for v in BINDS:
            for d in directions(v):
                with self.subTest(f"{v}:{d['metadata']['name']}"):
                    self.assertIsNone(CODE.search(d["spec"]["rdfs"]["comment"]))

    def test_a_body_direction_is_instructed_and_the_rest_of_a_language_are_determined(self):
        """Only what a generator can't write is left to an author."""
        for v in BINDS[1:]:
            for d in directions(v):
                group = d["spec"]["flow-bind"]
                with self.subTest(f"{v}:{d['metadata']['name']}"):
                    self.assertEqual(group["mode"], "instructed" if group["slot"] == "body" else "determined")

    def test_a_languages_profile_lists_exactly_its_terms(self):
        """The shape file names each term in its slot's field. A term it lacks can't be used, and one it names exists."""
        fields = {"language": "language", "naming": "naming", "layout": "layout", "tests": "tests", "bodies": "body", "provides": "provides",
                  "command": "command", "api": "api", "mutation": "mutation"}

        def names(schema, vocab):
            found = set()
            if isinstance(schema, dict):
                own = schema.get("properties", {})
                if isinstance(own.get("namespace"), dict) and own["namespace"].get("const") == vocab:
                    found |= set(own["name"].get("enum", [])) | ({own["name"]["const"]} if "const" in own["name"] else set())
                for v in schema.values():
                    found |= names(v, vocab)
            elif isinstance(schema, list):
                for v in schema:
                    found |= names(v, vocab)
            return found

        for v in BINDS[1:]:
            shape = yaml.safe_load((ROOT / v / "shape.yaml").read_text())["Profile"]["properties"]
            # A field the profile doesn't have yet lists none.
            listed = {slot: found for field, slot in fields.items() if (found := names(shape.get(field, {}), v))}
            have = {}
            for d in directions(v):
                have.setdefault(d["spec"]["flow-bind"]["slot"], set()).add(d["metadata"]["name"])
            with self.subTest(v):
                self.assertEqual(listed, have)

    def test_each_language_has_what_a_profile_needs(self):
        for v in BINDS[1:]:
            slots = {d["spec"]["flow-bind"]["slot"] for d in directions(v)}
            with self.subTest(v):
                if slots == {"language"}:
                    continue  # It is named, and no generator follows it yet.
                self.assertLessEqual(NEEDED, slots)
                self.assertLessEqual(slots, SLOTS - {"component"})

    def test_each_language_has_one_language_direction(self):
        """A profile's language says which vocabulary the rest of it is of, so a vocabulary has one."""
        for v in BINDS[1:]:
            with self.subTest(v):
                self.assertEqual(len([d for d in directions(v) if d["spec"]["flow-bind"]["slot"] == "language"]), 1)

    def test_a_named_language_refuses_what_it_has_no_direction_for(self):
        """Its profile has only the fields it has directions for, so the server refuses the rest when it is written."""
        fields = {"naming", "layout", "tests", "command", "api", "mutation", "provides", "bodies"}
        for v in BINDS[1:]:
            slots = {d["spec"]["flow-bind"]["slot"] for d in directions(v)}
            if slots != {"language"}:
                continue
            declared = {d["metadata"]["name"] for d in yaml.load_all((ROOT / v / "properties.yaml").read_text(), Loader=yaml.CSafeLoader) if d}
            with self.subTest(v):
                self.assertEqual(declared & fields, set())


if __name__ == "__main__":
    unittest.main()

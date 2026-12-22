"""No kind is named as another kind's alias. The server refuses such a kind when it is applied.

    .venv/bin/python -I -m unittest tools/test_kind_names.py
"""
import unittest
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parent.parent


def kinds():
    """Every (apiVersion, kind, aliases) the pack defines."""
    files = sorted(ROOT.glob("*/CustomResourceDefinitions.yaml")) + sorted((ROOT / "default" / "CustomResourceDefinitions").glob("*.yaml"))
    for path in files:
        for doc in yaml.safe_load_all(path.read_text(encoding="utf-8")):
            if doc and doc.get("kind") == "CustomResourceDefinition":
                spec = doc["spec"]
                yield spec["apiVersion"], spec["kind"], spec.get("aliases") or []


class KindNamesTest(unittest.TestCase):
    def test_no_kind_is_named_as_another_kinds_alias(self):
        all_kinds = list(kinds())
        self.assertGreater(len(all_kinds), 600)
        names = {}
        for api, kind, _ in all_kinds:
            names.setdefault(kind.lower(), []).append(f"{api}/{kind}")
        clashes = [f"{api}/{kind} has the alias '{alias}', which is the name of {other}"
                   for api, kind, aliases in all_kinds for alias in aliases
                   for other in names.get(alias.lower(), []) if other != f"{api}/{kind}"]
        self.assertEqual(clashes, [])


if __name__ == "__main__":
    unittest.main()

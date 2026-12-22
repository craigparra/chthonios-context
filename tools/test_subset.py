"""Tests for tools/subset.py: domains and ranges from OSLC shapes, keep: all, require-domain.

    .venv/bin/python -I -m unittest discover -s tools -p 'test_subset.py' -v
"""
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

import yaml

TOOLS = Path(__file__).resolve().parent
sys.path.insert(0, str(TOOLS))
import subset  # noqa: E402

FIXTURE = TOOLS / "testdata" / "subset"
V = "http://example.org/v#"
DOM = "<http://schema.org/domainIncludes>"
RNG = "<http://schema.org/rangeIncludes>"


def run(**conf):
    """Runs subset.main on a copy of the fixture with the given subset.yaml; returns the index.ttl lines."""
    d = Path(tempfile.mkdtemp())
    try:
        (d / "source").mkdir()
        shutil.copy(FIXTURE / "vocab.ttl", d / "source" / "vocab.ttl")
        shutil.copy(FIXTURE / "shapes.ttl", d / "source" / "shapes.ttl")
        base = {"source": "source/vocab.ttl", "namespace": V, "ontology": True, "keep": "all",
                "shapes": ["source/shapes.ttl"]}
        base.update(conf)
        (d / "subset.yaml").write_text(yaml.safe_dump(base))
        subset.main(d)
        return (d / "index.ttl").read_text().splitlines()
    finally:
        shutil.rmtree(d)


def has(lines, s, p, o):
    return f"{s} {p} {o} ." in lines


class ShapesTest(unittest.TestCase):
    def test_property_in_two_shapes(self):
        out = run()
        self.assertTrue(has(out, f"<{V}p>", DOM, f"<{V}A>"))
        self.assertTrue(has(out, f"<{V}p>", DOM, f"<{V}B>"))

    def test_range_from_shape(self):
        self.assertTrue(has(run(), f"<{V}p>", RNG, f"<{V}B>"))

    def test_any_range_skipped(self):
        out = run()
        self.assertFalse(any(l.startswith(f"<{V}q> {RNG} <http://open-services.net/ns/core#Any>") for l in out))
        self.assertTrue(has(out, f"<{V}q>", RNG, "<http://www.w3.org/2001/XMLSchema#string>"))
        self.assertFalse(any(l.startswith(f"<{V}s> {RNG}") for l in out))

    def test_foreign_properties_ignored(self):
        self.assertFalse(any(l.startswith("<http://purl.org/dc/terms/title>") for l in run()))

    def test_unshaped_property_fails(self):
        with self.assertRaises(SystemExit) as e:
            run(**{"require-domain": True})
        self.assertNotIn(e.exception.code, (0, None))
        self.assertIn("no domain: r", str(e.exception.code))

    def test_hand_domain(self):
        out = run(**{"require-domain": True, "domains": {"r": ["A"]}})
        self.assertTrue(has(out, f"<{V}r>", DOM, f"<{V}A>"))

    def test_drop(self):
        out = run(**{"require-domain": True, "drop": ["r"]})
        self.assertFalse(any(l.startswith(f"<{V}r> ") for l in out))

    def test_no_domain_or_range_to_terms_not_kept(self):
        out = run(drop=["B"])
        self.assertFalse(any(l.endswith(f"<{V}B> .") and (DOM in l or RNG in l) for l in out))
        self.assertTrue(has(out, f"<{V}p>", DOM, f"<{V}A>"))

    def test_keep_all(self):
        out = run()
        for n in ("A", "B", "p", "q", "r"):
            self.assertTrue(any(l.startswith(f"<{V}{n}> ") for l in out), n)



class NameNodes(unittest.TestCase):
    SOURCE = f"""@prefix v: <{V}> .
@prefix owl: <http://www.w3.org/2002/07/owl#> .
v:A a owl:Class . v:B a owl:Class . v:C a owl:Class .
[] a owl:AllDisjointClasses ; owl:members (v:A v:B) .
"""

    def run_nodes(self, entries):
        with tempfile.TemporaryDirectory() as tmp:
            d = Path(tmp)
            (d / "v.ttl").write_text(self.SOURCE)
            (d / "subset.yaml").write_text(yaml.safe_dump(
                {"source": "v.ttl", "namespace": V, "keep": "all", "name-nodes": entries}))
            subset.main(d)
            return (d / "index.ttl").read_text().splitlines()

    def test_names_the_axiom(self):
        lines = self.run_nodes([{"type": "owl:AllDisjointClasses", "member": V + "A", "name": "disjoint-ab"}])
        self.assertTrue(any(l.startswith(f"<{V}disjoint-ab> ") and "AllDisjointClasses" in l for l in lines))
        self.assertEqual(sum("#first>" in l for l in lines), 2)

    def test_no_match_stops(self):
        with self.assertRaisesRegex(SystemExit, "disjoint-c: 0 nodes match"):
            self.run_nodes([{"type": "owl:AllDisjointClasses", "member": V + "C", "name": "disjoint-c"}])

    def test_two_matches_stop(self):
        self.SOURCE += "[] a owl:AllDisjointClasses ; owl:members (v:A v:C) .\n"
        with self.assertRaisesRegex(SystemExit, "disjoint-a: 2 nodes match"):
            self.run_nodes([{"type": "owl:AllDisjointClasses", "member": V + "A", "name": "disjoint-a"}])

    def test_taken_name_stops(self):
        with self.assertRaisesRegex(SystemExit, "B is already in the source"):
            self.run_nodes([{"type": "owl:AllDisjointClasses", "member": V + "A", "name": "B"}])


if __name__ == "__main__":
    unittest.main()

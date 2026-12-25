"""Tests of the VDML converter, and of the bacm-vdml vocabulary it makes.

    .venv/bin/python -I -m unittest discover -s tools -p 'test_vdml.py' -v
"""
import copy
import importlib.util
import subprocess
import sys
import unittest
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parent.parent


def load(name):
    spec = importlib.util.spec_from_file_location(name.replace("-", "_"), ROOT / "tools" / f"{name}.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


vdml = load("vdml")
tracer = load("trace-value")

XMI = """<xmi:XMI xmlns:uml="http://www.omg.org/spec/UML/20131001" xmlns:xmi="http://www.omg.org/spec/XMI/20131001">
<uml:Package xmi:type="uml:Package" xmi:id="p" name="VDML">
 <packagedElement xmi:type="uml:Class" xmi:id="t" name="Thing" isAbstract="true"/>
 <packagedElement xmi:type="uml:Class" xmi:id="s" name="Store">
  <generalization xmi:type="uml:Generalization" xmi:id="g" general="t"/>
  <ownedAttribute xmi:type="uml:Property" xmi:id="s1" name="itme" type="i" association="a">
   <lowerValue xmi:type="uml:LiteralInteger" xmi:id="l1"/><upperValue xmi:type="uml:LiteralUnlimitedNatural" xmi:id="u1" value="*"/>
  </ownedAttribute>
  <ownedAttribute xmi:type="uml:Property" xmi:id="s2" name="isOpen">
   <type href="http://www.omg.org/spec/UML/20131001/PrimitiveTypes.xmi#Boolean"/>
   <defaultValue xmi:type="uml:LiteralBoolean" xmi:id="d" value="true"/>
  </ownedAttribute>
 </packagedElement>
 <packagedElement xmi:type="uml:Class" xmi:id="i" name="Item">
  <ownedAttribute xmi:type="uml:Property" xmi:id="i1" name="store" type="s" association="a">
   <lowerValue xmi:type="uml:LiteralInteger" xmi:id="l2"/>
  </ownedAttribute>
 </packagedElement>
 <packagedElement xmi:type="uml:Class" xmi:id="z" name="stray"/>
 <packagedElement xmi:type="uml:Association" xmi:id="a" name="StoreItem"><memberEnd xmi:idref="s1"/><memberEnd xmi:idref="i1"/></packagedElement>
</uml:Package></xmi:XMI>"""


def defs(**changes):
    d = {
        "corrections": {"Store.itme": "item"},
        "leave-out": {"stray": "a mistake"},
        "classes": {
            "Thing": {"section": "1", "definition": "Anything.", "parents": ["bacm:BACMElement"]},
            "Store": {"section": "2", "definition": "A place.", "rules": ["Keep it shut."],
                      "properties": {"item": "What it holds.", "isOpen": "Whether it is open."}},
            "Item": {"section": "3", "definition": "A \"thing\".", "properties": {"store": "Where it is."}},
        },
        "own": {"classes": {}, "properties": {}},
    }
    d.update(changes)
    return d


class ConverterTest(unittest.TestCase):
    def block(self, term):
        ttl = vdml.build(XMI, defs())
        return next(b for b in ttl.split("\n\n") if b.startswith(f"bacm-vdml:{term} "))

    def test_class(self):
        b = self.block("Store")
        for part in ("rdfs:subClassOf bacm-vdml:Thing", 'rdfs:label "Store"', 'skos:definition "A place."',
                     'skos:scopeNote "Keep it shut."', "formal/18-09-03, 2", 'dcterms:identifier "s"'):
            self.assertIn(part, b)

    def test_match_and_abstract(self):
        self.assertIn("rdfs:subClassOf bacm:BACMElement", self.block("Thing"))
        self.assertIn("Abstract", self.block("Thing"))

    def test_object_property_is_corrected_and_paired(self):
        b = self.block("Store.item")
        for part in ("a owl:ObjectProperty", "rdfs:domain bacm-vdml:Store", "rdfs:range bacm-vdml:Item",
                     "owl:inverseOf bacm-vdml:Item.store", 'rdfs:label "Store.item"'):
            self.assertIn(part, b)

    def test_boolean_default(self):
        b = self.block("Store.isOpen")
        self.assertIn("a owl:DatatypeProperty", b)
        self.assertIn("rdfs:range xsd:boolean", b)
        self.assertIn("Whether it is open. The default is true.", b)

    def test_cardinality(self):
        self.assertIn("owl:onProperty bacm-vdml:Store.isOpen ; owl:cardinality 1", self.block("Store"))
        self.assertNotIn("onProperty bacm-vdml:Store.item ", self.block("Store"))  # any number: nothing to say
        self.assertIn("owl:onProperty bacm-vdml:Item.store ; owl:maxCardinality 1", self.block("Item"))

    def test_left_out(self):
        self.assertNotIn("stray", vdml.build(XMI, defs()))

    def test_missing_definition_stops(self):
        d = defs()
        del d["classes"]["Item"]["properties"]["store"]
        with self.assertRaisesRegex(SystemExit, r"no definition: Item\.store"):
            vdml.build(XMI, d)

    def test_unused_definition_stops(self):
        d = defs()
        d["classes"]["Store"]["properties"]["colour"] = "x"
        with self.assertRaisesRegex(SystemExit, r"not in the XMI: Store\.colour"):
            vdml.build(XMI, d)

    def test_unused_correction_or_omission_stops(self):
        with self.assertRaisesRegex(SystemExit, "not in the XMI: ghost"):
            vdml.build(XMI, defs(**{"leave-out": {"stray": "x", "ghost": "x"}}))

    def test_wrong_file_stops(self):
        with self.assertRaisesRegex(SystemExit, "SHA-256"):
            vdml.check(b"something else")


def docs(path):
    return [d for d in yaml.load_all((ROOT / path).read_text(), Loader=yaml.CSafeLoader) if d]


def names(refs):
    refs = refs if isinstance(refs, list) else [refs] if refs else []
    return {r if isinstance(r, str) else f"{r['namespace']}:{r['name']}" for r in refs if isinstance(r, str) or "name" in r}


class VocabularyTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.bacm = [v for v in yaml.safe_load((ROOT / "vocabularies.yaml").read_text())["vocabularies"] if v.startswith("bacm")]
        cls.parents = {f"{v}:{d['metadata']['name']}": names(d["spec"].get("rdfs", {}).get("subClassOf"))
                       for v in cls.bacm for d in docs(f"{v}/classes.yaml")}
        cls.properties = docs("bacm-vdml/properties.yaml")

    def ancestors(self, term):
        found, todo = set(), [term]
        while todo:
            t = todo.pop()
            if t not in found:
                found.add(t)
                todo += self.parents.get(t, set())
        return found

    def test_counts(self):
        self.assertEqual(len(docs("bacm-vdml/CustomResourceDefinitions.yaml")), 65)
        self.assertEqual(len(self.properties), 203)

    def test_every_term_is_defined_and_sourced(self):
        for d in docs("bacm-vdml/classes.yaml") + self.properties:
            self.assertTrue(d["spec"]["skos"]["definition"], d["metadata"]["name"])
            self.assertTrue(d["spec"]["dcterms"]["source"], d["metadata"]["name"])

    def test_matches(self):
        want = {"Capability": {"bacm-cap:Capability"}, "CapabilityOffer": {"bacm-cap:CapabilityImplementation"},
                "CapabilityMethod": {"bacm-cap:CapabilityBehavior", "bacm-prc:Process"}, "Activity": {"bacm-prc:Activity"},
                "OrgUnit": {"bacm-org:OrgUnit"}, "Actor": {"bacm-org:Performer"},
                "BusinessItem": {"bacm-cap:AbstractBusinessObject"}, "ValueProposition": {"bacm-cus:ValueProposition"},
                "ValuePropositionComponent": {"bacm-cus:ValueItem"}, "MeasurableElement": {"bacm:BusinessElement"},
                "VdmlElement": {"bacm:BACMElement"}}
        got = {t.split(":")[1]: m for t, ps in self.parents.items() if t.startswith("bacm-vdml:")
               if (m := {p for p in ps if not p.startswith("bacm-vdml:")})}
        self.assertEqual(got, want)

    def test_nothing_is_two_disjoint_things(self):
        sets = [names(d["spec"]["owl"]["members"]["@list"]) for d in docs("bacm/instances.yaml")
                if d["kind"] == "AllDisjointClasses"]
        self.assertEqual([len(s) for s in sets], [4, 9])
        for term in self.parents:
            if term.startswith("bacm-vdml:"):
                for s in sets:
                    self.assertLess(len(self.ancestors(term) & s), 2, term)

    def test_page_lists_the_real_kinds_and_properties(self):
        page = (ROOT / "bacm-vdml/index.md").read_text()
        kinds, properties = page.split("| Group | Kinds |")[1].split("| Class | Its properties |")
        listed = {k for row in kinds.splitlines() if row.count("|") == 3 for k in row.split("|")[2].replace("`", "").replace(",", " ").split()}
        self.assertEqual(listed - {"---"}, {d["spec"]["kind"] for d in docs("bacm-vdml/CustomResourceDefinitions.yaml")})
        names = {f"{c}_{p}" for row in properties.split("Notes:")[0].splitlines() if row.startswith("| `")
                 for c, ps in [row.replace("`", "").split("|")[1:3]] for c, ps in [(c.strip(), ps)] for p in ps.replace(",", " ").split()}
        self.assertEqual(names | {"executedBy"}, {d["metadata"]["name"] for d in self.properties})


EXAMPLE = "bacm-vdml/examples/loan-value.yaml"


class TraceTest(unittest.TestCase):
    def setUp(self):
        self.records = copy.deepcopy(docs(EXAMPLE))

    def record(self, kind, name):
        return next(r for r in self.records if r["kind"] == kind and r["metadata"]["name"] == name)

    def line(self, out, start):
        return next(l for l in out.splitlines() if l.strip().startswith(start))

    def test_every_line_reaches_the_top(self):
        out = tracer.trace(self.records, "loan-approval")
        for part in ("Approve a loan", "Lend an item"):
            self.assertIn(part, out)
        self.assertIn("Loan approval > Lending > Agree the loan > Borrow an item", out)
        self.assertIn("Approve a loan > Agree the loan > Borrow an item", self.line(out, "Approve a loan >"))
        self.assertIn("Time to decide (2 minutes) > A quick answer (weight 60 percent, satisfaction 8 out of 10) > "
                      "Borrow what you need in minutes > Borrow an item", out)
        self.assertIn("Approve loans by software > More people borrow", out)
        self.assertIn("The easy library", out)
        self.assertNotIn("A wide choice", out)

    def test_a_flow_reaches_the_strategy(self):
        out = tracer.trace(docs("bacm-vdml/examples/bank-loan-value.yaml"), "loan-approval")
        self.assertTrue(out.startswith("loan-approval (Flow)"))
        self.assertIn("Loan approval > Lending > Agree the loan > Take out a loan", out)
        self.assertIn("Decide ordinary loans by proved rules > More good loans, each one explained", out)

    def test_values_recorded_from_the_other_side(self):
        add, part = self.record("ValueAdd", "decision-time"), self.record("ValuePropositionComponent", "quick-answer")
        del add["spec"]["bacm-vdml"]["ValueElement_aggregatedTo"]
        part["spec"]["bacm-vdml"]["ValueElement_aggregatedFrom"] = {
            "namespace": "context", "apiVersion": "bacm-vdml.chthonios.org/v1", "kind": "ValueAdd", "name": "decision-time"}
        self.assertIn("Time to decide (2 minutes) > A quick answer", tracer.trace(self.records, "loan-approval"))

    def test_a_loop_ends(self):
        part = self.record("ValuePropositionComponent", "quick-answer")
        part["spec"]["bacm-vdml"]["ValueElement_aggregatedTo"] = {
            "namespace": "context", "apiVersion": "bacm-vdml.chthonios.org/v1", "kind": "ValueAdd", "name": "decision-time"}
        self.assertIn("Borrow what you need in minutes", tracer.trace(self.records, "loan-approval"))

    def test_a_missing_link_leaves_the_rest(self):
        self.records = [r for r in self.records if r["kind"] not in ("CapabilityDefinition", "Supports")]
        out = tracer.trace(self.records, "loan-approval")
        self.assertIn("loan-approval (not in this file)", out)
        self.assertIn("A quick answer", out)

    def test_no_strategy_says_so(self):
        self.records = [r for r in self.records if not r["apiVersion"].startswith("bacm-sgy.")]
        self.assertIn("nothing recorded", tracer.trace(self.records, "loan-approval").split("Strategy")[1])

    def test_method_that_another_activity_delegates_to(self):
        ref = lambda kind, name: {"namespace": "context", "apiVersion": "bacm-vdml.chthonios.org/v1", "kind": kind, "name": name}
        new = lambda kind, name, spec: {"apiVersion": "bacm-vdml.chthonios.org/v1", "kind": kind,
                                        "metadata": {"name": name, "namespace": "context"}, "spec": {"bacm-vdml": spec}}
        self.records += [
            new("CapabilityMethod", "score", {"executedBy": ref("Flow", "score-flow")}),
            new("DelegationContext", "d", {"DelegationContext_contextCollaboration": ref("CapabilityMethod", "score"),
                                           "DelegationContext_delegatedActivity": ref("Activity", "approve-loan")})]
        self.assertIn("A quick answer", tracer.trace(self.records, "score-flow"))

    def test_unknown_name_is_named(self):
        r = subprocess.run([sys.executable, "-I", str(ROOT / "tools/trace-value.py"), str(ROOT / EXAMPLE), "nobody"],
                           capture_output=True, text=True)
        self.assertEqual(r.returncode, 1)
        self.assertIn("nobody", r.stderr)


if __name__ == "__main__":
    unittest.main()

"""Tests of the VDML converter, and of the bacm-vdml vocabulary it makes.

    .venv/bin/python -I -m unittest discover -s tools -p 'test_vdml.py' -v
"""
import importlib.util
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
    return {f"{r['namespace']}:{r['name']}" for r in refs if isinstance(r, dict) and "name" in r}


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


if __name__ == "__main__":
    unittest.main()

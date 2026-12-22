#!/usr/bin/env python3
"""Write bacm-vdml/index.ttl from OMG's VDML 1.1 XMI and bacm-vdml/definitions.yaml.

    .venv/bin/python -I tools/vdml.py <path to dtc-18-03-04.xmi>

The XMI (dtc/18-03-04) isn't in this repository, because its licence doesn't allow posting it. Get it from
https://www.omg.org/spec/VDML/1.1/About-VDML. It gives the classes, properties, types and cardinalities.

definitions.yaml gives everything the XMI doesn't:

    corrections: {Class.wrong: right}           misspelt property names
    leave-out: {Class or Class.property: why}   what isn't converted
    classes:
      Class:
        section: 7.2.1.2.1                      in formal/18-09-03
        definition: text
        parents: [bacm-prc:Activity]            the BACM classes it is a kind of
        rules: [text]                           constraints, as notes
        properties: {name: text}
    own: {classes: {...}, properties: {...}}    terms that aren't VDML's

It stops if a term has no definition, or if a definition, correction or omission matches no term.
"""
import hashlib
import json
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

import yaml

SHA256 = "e503ed70a2080b2609c9c01ba899bf8ad57b20b441d2d9e000b6cead9ecfe614"
XMI = "{http://www.omg.org/spec/XMI/20131001}"
DOCUMENT = "OMG formal/18-09-03"
FOLDER = Path(__file__).resolve().parent.parent / "bacm-vdml"
# The end of each href that the XMI uses for a type outside VDML
OUTSIDE = {
    "PrimitiveTypes.xmi#Boolean": "xsd:boolean",
    "PrimitiveTypes.xmi#String": "xsd:string",
    "SMM.cmof#_17_0_1_6140209_1327915536079_397651_2063": "bacm-smm:SmmModel",
    "SMM.cmof#_17_0_1_6140209_1327936956158_123683_4596": "bacm-smm:Measurement",
    "SMM.cmof#_17_0_1_6140209_1327942071154_820415_5987": "bacm-vdml:Characteristic",
    "SMM.cmof#_17_0_1_6140209_1329840729961_225594_2205": "bacm-vdml:Observation",
}
PREFIXES = """@prefix bacm-vdml: <https://chthonios.org/ns/bacm-vdml#> .
@prefix bacm: <https://www.omg.org/spec/BACM/BACM_Model/> .
@prefix bacm-cap: <https://www.omg.org/spec/BACM/Capability/> .
@prefix bacm-cus: <https://www.omg.org/spec/BACM/Customer/> .
@prefix bacm-org: <https://www.omg.org/spec/BACM/Organization/> .
@prefix bacm-prc: <https://www.omg.org/spec/BACM/Process/> .
@prefix bacm-smm: <https://www.omg.org/spec/BACM/SMM/> .
@prefix dcterms: <http://purl.org/dc/terms/> .
@prefix owl: <http://www.w3.org/2002/07/owl#> .
@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
@prefix schema: <http://schema.org/> .
@prefix skos: <http://www.w3.org/2004/02/skos/core#> .
@prefix vann: <http://purl.org/vocab/vann/> .
@prefix xsd: <http://www.w3.org/2001/XMLSchema#> ."""
ONTOLOGY = f"""<https://chthonios.org/ns/bacm-vdml> a owl:Ontology ;
    dcterms:title "VDML 1.1 as an extension of BACM 1.1" ;
    dcterms:description "OMG's Value Delivery Modeling Language 1.1, with its classes made kinds of BACM's where they match. The structure is OMG's. The RDF form, the definitions and the matches are the context pack's." ;
    dcterms:source "{DOCUMENT} and OMG dtc/18-03-04" ;
    vann:preferredNamespacePrefix "bacm-vdml" ;
    vann:preferredNamespaceUri "https://chthonios.org/ns/bacm-vdml#" ;
    owl:versionInfo "1.0.0" ."""


def check(data: bytes) -> None:
    found = hashlib.sha256(data).hexdigest()
    if found != SHA256:
        raise SystemExit(f"This isn't OMG's dtc/18-03-04: its SHA-256 is {found}, not {SHA256}")


def text(s) -> str:
    return json.dumps(" ".join(str(s).split()), ensure_ascii=False)


def block(term: str, kind: str, lines: list) -> str:
    return f"bacm-vdml:{term} a {kind} ;\n    " + " ;\n    ".join(lines) + " ."


def bound(attribute, tag: str, empty: str) -> str:
    """A bound is one when its element is missing, and `empty` when the element has no value."""
    e = attribute.find(tag)
    return "1" if e is None else e.get("value", empty)


def restriction(name: str, low: str, high: str):
    if low == high:
        limits = [("cardinality", low)]
    else:
        limits = [("minCardinality", low)] * (low != "0") + [("maxCardinality", high)] * (high != "*")
    return [f"rdfs:subClassOf [ a owl:Restriction ; owl:onProperty bacm-vdml:{name} ; owl:{k} {v} ]" for k, v in limits]


def build(xmi: str, defs: dict) -> str:
    root = ET.fromstring(xmi)
    elements = [e for e in root.iter("packagedElement")]
    corrections, out, known = defs["corrections"], defs["leave-out"], defs["classes"]
    classes = [c for c in elements if c.get(XMI + "type") == "uml:Class"]
    class_name = {c.get(XMI + "id"): c.get("name") for c in classes}
    raw, names, seen = {}, {}, set()  # by XMI id: OMG's name, and ours
    for c in classes:
        for a in c.findall("ownedAttribute"):
            omg = f"{c.get('name')}.{a.get('name')}"
            raw[a.get(XMI + "id")] = omg
            names[a.get(XMI + "id")] = f"{c.get('name')}.{corrections.get(omg, a.get('name'))}"
    dropped = {i for i, n in names.items() if n in out or n.split(".")[0] in out}

    inverse = {}
    for a in elements:
        if a.get(XMI + "type") == "uml:Association":
            ends = [e.get(XMI + "idref") for e in a.findall("memberEnd")]
            if len(ends) == 2 and all(e in names and e not in dropped for e in ends) and ends[0] != ends[1]:
                inverse[ends[0]], inverse[ends[1]] = names[ends[1]], names[ends[0]]

    missing, blocks = [], []
    for c in classes:
        name = c.get("name")
        seen.add(name)
        if name in out:
            continue
        d = known.get(name)
        if not d or not d.get("definition") or not d.get("section"):
            missing.append(name)
            d = {"definition": "", "section": "", **(d or {})}
        source = f"dcterms:source {text(DOCUMENT + ', ' + str(d['section']))}"
        parents = [f"bacm-vdml:{class_name[g.get('general')]}" for g in c.findall("generalization")] + d.get("parents", [])
        lines = [f"rdfs:subClassOf {p}" for p in parents]
        lines += [f"rdfs:label {text(name)}", f"skos:definition {text(d['definition'])}"]
        if c.get("isAbstract") == "true":
            lines.append('skos:scopeNote "Abstract. Create one of its subclasses instead."')
        lines += [f"skos:scopeNote {text(r)}" for r in d.get("rules", [])]
        lines += [source, f"dcterms:identifier {text(c.get(XMI + 'id'))}"]
        properties = []
        for a in c.findall("ownedAttribute"):
            i = a.get(XMI + "id")
            full = names[i]
            seen |= {full, raw[i]}
            if i in dropped:
                continue
            meaning = (d.get("properties") or {}).get(full.split(".")[1])
            if not meaning:
                missing.append(full)
                continue
            href = a.find("type").get("href") if a.find("type") is not None else None
            kind = OUTSIDE[href.split("/")[-1]] if href else f"bacm-vdml:{class_name[a.get('type')]}"
            default = a.find("defaultValue")
            if default is not None:
                meaning = f"{meaning} The default is {default.get('value', 'false')}."
            facts = [f"rdfs:label {text(full)}", f"skos:definition {text(meaning)}", f"rdfs:domain bacm-vdml:{name}",
                     f"rdfs:range {kind}"]
            if i in inverse:
                facts.append(f"owl:inverseOf bacm-vdml:{inverse[i]}")
            facts += [source, f"dcterms:identifier {text(i)}"]
            properties.append(block(full, "owl:DatatypeProperty" if kind.startswith("xsd:") else "owl:ObjectProperty", facts))
            lines += restriction(full, bound(a, "lowerValue", "0"), bound(a, "upperValue", "0"))
        blocks += [block(name, "owl:Class", lines), *properties]

    listed = set(known) | {f"{c}.{p}" for c, d in known.items() for p in d.get("properties") or {}}
    unused = sorted((listed | set(corrections) | set(out)) - seen)
    problems = [f"no definition: {m}" for m in missing] + [f"not in the XMI: {u}" for u in unused]
    if problems:
        raise SystemExit("\n".join(problems))

    for name, d in defs["own"]["classes"].items():
        blocks.append(block(name, "owl:Class", [f"rdfs:label {text(name)}", f"skos:definition {text(d['definition'])}",
                                                 f"dcterms:source {text(d['source'])}"]))
    for name, d in defs["own"]["properties"].items():
        blocks.append(block(name, "owl:ObjectProperty",
                            [f"rdfs:label {text(d['label'])}", f"skos:definition {text(d['definition'])}",
                             *[f"schema:domainIncludes bacm-vdml:{c}" for c in d["domain"]], f"rdfs:range {d['range']}",
                             f"dcterms:source {text(d['source'])}"]))
    head = "# Generated by tools/vdml.py from OMG's dtc/18-03-04 and definitions.yaml; don't edit by hand."
    return "\n\n".join([f"{head}\n{PREFIXES}", ONTOLOGY, *blocks]) + "\n"


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    data = Path(sys.argv[1]).read_bytes()
    check(data)
    definitions = yaml.safe_load((FOLDER / "definitions.yaml").read_text())
    ttl = build(data.decode(), definitions)
    (FOLDER / "index.ttl").write_text(ttl)
    print(f"{ttl.count(' a owl:Class ')} classes, {ttl.count('Property ;')} properties")

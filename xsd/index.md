---
okf_version: "0.3"
type: Reference
title: The xsd namespace (the XML Schema datatypes used in RDF)
description: How chthonios holds the 39 XML Schema datatypes that RDF uses for typed literals, why they are resources but never kinds, and how their hierarchy is stored.
tags: [xsd, datatype, literal, vocabulary, namespace, chthonios, statement]
status: draft
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-12-04T00:00:00Z
verified:
  - by: claude-code/claude-opus-5-5
    at: 2026-12-04T00:00:00Z
sources:
  - id: xsd-ns
    resource: http://www.w3.org/2001/XMLSchema#
    title: RDF XSD datatypes
  - id: xmlschema11-2
    resource: https://www.w3.org/TR/xmlschema11-2/
    title: W3C XML Schema Definition Language (XSD) 1.1 Part 2 - Datatypes
  - id: rdf12-concepts-xsd
    resource: https://www.w3.org/TR/rdf12-concepts/#xsd-datatypes
    title: RDF 1.2 Concepts - The XML Schema built-in datatypes
---

The `xsd` namespace holds the XML Schema datatypes that RDF uses to type literals, such as `"2008-01-14"^^xsd:date` and `"42"^^xsd:integer`. The source, `xsd/index.ttl`, is `org/w3c/rdf-xsd.ttl`: 182 triples about 40 subjects. They are the 39 `rdfs:Datatype` instances that RDF 1.2 lists as compatible built-in datatypes, plus the ontology header.

On 2026-12-04 every typed resource and statement validated against the CRD schemas (`tools/validate.py`) and was applied to the local chthonios service.

# Datatypes are resources, not kinds

A datatype names a set of literal values, and literals have no names, so a datatype can't be a chthonios kind: there would be nothing to store as an instance. The generator treats every `rdfs:Datatype` instance and every `xsd:` term as a literal class (see "What changed in the tools" in `dcterms/index.md`). So:

- `xsd.chthonios.org/v1` has **no kinds** and no reference schemas. `xsd/CustomResourceDefinitions.yaml` and `xsd/ref-schemas.yaml` are empty.
- Each datatype is stored as kind `Datatype` in `rdfs.chthonios.org/v1`, in namespace `xsd` (`xsd/classes.yaml`). A datatype can be described, referenced and listed like any other resource.
- A property whose `rdfs:range` is a datatype, such as `xsd:string`, takes `Literals`, whether or not XSD is loaded. No loaded vocabulary uses an `xsd:` range yet. OWL, SHACL, Time, vCard, PROV, VoID, DCAT and IATA will.
- The ontology header `<http://www.w3.org/2001/XMLSchema#>` is `xsd:XMLSchema`, kind `Resource` in `rdfs.chthonios.org/v1`, with `rdf.type: owl:Ontology` until OWL is loaded.

| File | Contents |
|---|---|
| `index.ttl` | The source Turtle, unchanged. |
| `resources.yaml` | 40 untyped `Resource` documents: the input to `tools/generate-crds.groovy`. Not applied. |
| `classes.yaml` | The 39 datatypes, kind `Datatype` (`rdfs.chthonios.org/v1`). |
| `instances.yaml` | The ontology `XMLSchema`. |
| `statements.yaml` | 182 `Statement`s. 61 have reference objects: 39 `rdf:type` (`rdfs:Datatype`) and 22 `subClassOf`. The ontology's `owl:Ontology` type is a CURIE. |
| `CustomResourceDefinitions.yaml`, `ref-schemas.yaml`, `properties.yaml` | Empty. |

# The hierarchy

`rdfs:subClassOf` links derived datatypes to their base, as typed references (`kind: Datatype`). Each one is checked by the `rdfs` `ClassRef` schema, which accepts `Class` or `Datatype`.

17 datatypes have no base in this file: `string`, `boolean`, `decimal`, `double`, `float`, `date`, `time`, `dateTime`, `gYear`, `gMonth`, `gDay`, `gYearMonth`, `gMonthDay`, `duration`, `hexBinary`, `base64Binary` and `anyURI`. The other 22 derive from them:

| Base | Derived (direct) |
|---|---|
| `decimal` | `integer` |
| `integer` | `long`, `nonNegativeInteger`, `nonPositiveInteger` |
| `long` → `int` → `short` → `byte` | each the base of the next |
| `nonNegativeInteger` | `unsignedLong`, `positiveInteger` |
| `unsignedLong` → `unsignedInt` → `unsignedShort` → `unsignedByte` | each the base of the next |
| `nonPositiveInteger` | `negativeInteger` |
| `string` → `normalizedString` → `token` | each the base of the next |
| `token` | `language`, `NMTOKEN`, `Name` |
| `Name` | `NCName` |
| `dateTime` | `dateTimeStamp` |
| `duration` | `yearMonthDuration`, `dayTimeDuration` |

# Statements by predicate

| Predicate | Statements | Object |
|---|---|---|
| `rdf:type` | 40 | `rdfs:Datatype` (39), `owl:Ontology` (1, a CURIE until OWL is loaded) |
| `rdfs:label` | 39 | literal |
| `rdfs:comment` | 39 | literal |
| `rdfs:isDefinedBy` | 39 | the absolute IRI of the datatype's section in XSD 1.1 Part 2, as a string |
| `rdfs:subClassOf` | 22 | `xsd` `Datatype` |
| `dcterms:title`, `date`, `description` | 1 each | literal |

# Literal datatypes elsewhere

Typed literals in other namespaces still write their datatype as a CURIE: `{value: "2008-01-14", datatype: xsd:date}` in the DC statements and typed resources. The `Literal` schema accepts either a CURIE or a `ResourceReference` there, so a typed reference such as `{namespace: xsd, apiVersion: rdfs.chthonios.org/v1, kind: Datatype, name: date}` would validate too. The tools keep the CURIE because it's shorter, and it now resolves to a loaded resource. The `Statement` CRD's literal object takes `datatype` only as a string.

# Regenerating

Use the loop in `dcterms/index.md`, with `xsd` added to `ALL` and `VOCABS`. Loading XSD changes nothing in the other vocabularies except the `generated-from` line at the top of each generated file.

# Citations

[1] [RDF XSD datatypes](http://www.w3.org/2001/XMLSchema#)
[2] [W3C XML Schema Definition Language (XSD) 1.1 Part 2: Datatypes](https://www.w3.org/TR/xmlschema11-2/)
[3] [RDF 1.2 Concepts: The XML Schema built-in datatypes](https://www.w3.org/TR/rdf12-concepts/#xsd-datatypes)

---
okf_version: "0.3"
type: Reference
title: The xsd namespace (XML Schema datatypes)
description: The 39 XML Schema datatypes that RDF uses for typed literals, held in chthonios as Datatype resources in the xsd namespace, their derivation hierarchy, and how typed literals refer to them.
tags: [xsd, datatype, literal, rdf, vocabulary, namespace, chthonios]
status: draft
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-12-04T00:00:00Z
sources:
  - id: xsd-ns
    resource: http://www.w3.org/2001/XMLSchema#
    title: RDF XSD datatypes
  - id: xsd11-2
    resource: https://www.w3.org/TR/xmlschema11-2/
    title: W3C XML Schema Definition Language (XSD) 1.1 Part 2 - Datatypes
  - id: rdf12-xsd
    resource: https://www.w3.org/TR/rdf12-concepts/#xsd-datatypes
    title: RDF 1.2 Concepts - The XML Schema built-in datatypes
---

Part of the [chthonios context reference](../context/index.md). The ingested Turtle is [`index.ttl`](index.ttl). Its current statements can be browsed as a graph in [`index.html`](index.html).

The `xsd` namespace holds the XML Schema datatypes that RDF uses to type literals, such as `"2008-01-14"^^xsd:date` and `"42"^^xsd:integer`. They're the 39 datatypes that RDF 1.2 lists as compatible built-in datatypes.

# Where it fits

Wherever a value is a typed literal, its datatype is one of these:

```yaml
spec:
  dcterms:
    issued: { value: "2026-12-04", datatype: xsd:date }
  prov:
    startedAtTime: { value: "2026-12-04T10:00:00Z", datatype: xsd:dateTime }
```

A property whose `rdfs:range` is an `xsd:` datatype takes a literal. [OWL](../owl/index.md), [Time](../time/index.md), [vCard](../vcard/index.md), [PROV-O](../prov/index.md) and [DCAT](../dcat/index.md) all use `xsd:` ranges.

# What's deployed

A datatype names a set of literal values, and literals have no names, so a datatype can't be a kind: there would be nothing to store as an instance. Each datatype is a resource instead, so it can be described, referenced and listed.

| Resources | Kind | Count | Query |
|---|---|---|---|
| Kinds | none | 0 | none |
| Datatypes | `Datatype` (`rdfs.chthonios.org/v1`) | 39 | [list](../../namespaces/xsd/Datatype?apiVersion=rdfs.chthonios.org/v1&offset=0&limit=25) |
| The ontology `XMLSchema` | `Ontology` (`owl.chthonios.org/v1`) | 1 | [get](../../namespaces/xsd/Ontology/XMLSchema?apiVersion=owl.chthonios.org/v1) |
| Statements | `Statement` (`context.chthonios.org/v1`) | 182 | [list](../../namespaces/xsd/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) |
| The graph view `index-html`, and the Statements describing it (not counted above) | `Document` (`bibo.chthonios.org/v1`), `Statement` | 1 + 9 | [index.html](index.html), [get](../../namespaces/xsd/Document/index-html?apiVersion=bibo.chthonios.org/v1), [statements](../../kinds/Statement?apiVersion=context.chthonios.org/v1&w=subject%20=%20bibo.chthonios.org/v1/xsd/Document/index-html) |

Each query link lists with `apiVersion` (required: kind names repeat across vocabularies) and pages with `offset` and `limit`. Raise `offset` by `limit` for the next page.

A literal names its datatype as a CURIE (`datatype: xsd:date`), which resolves to the `Datatype` resource `xsd/date`.

# The hierarchy

`rdfs:subClassOf` links each derived datatype to its base. 17 datatypes have no base here: `string`, `boolean`, `decimal`, `double`, `float`, `date`, `time`, `dateTime`, `gYear`, `gMonth`, `gDay`, `gYearMonth`, `gMonthDay`, `duration`, `hexBinary`, `base64Binary` and `anyURI`. The other 22 derive from them:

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

Each datatype's `rdfs:isDefinedBy` is the IRI of its section in XSD 1.1 Part 2.

# Citations

[1] [RDF XSD datatypes](http://www.w3.org/2001/XMLSchema#)
[2] [W3C XML Schema Definition Language (XSD) 1.1 Part 2: Datatypes](https://www.w3.org/TR/xmlschema11-2/)
[3] [RDF 1.2 Concepts: The XML Schema built-in datatypes](https://www.w3.org/TR/rdf12-concepts/#xsd-datatypes)

---
okf_version: "0.3"
type: Reference
title: The dcam namespace (DCMI abstract model terms)
description: The DCMI terms for vocabulary description in chthonios - VocabularyEncodingScheme, memberOf, domainIncludes and rangeIncludes - held in the dcam namespace.
tags: [dublin-core, dcam, metadata, vocabulary, namespace, chthonios]
status: draft
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-12-04T00:00:00Z
sources:
  - id: dcam
    resource: http://purl.org/dc/dcam/
    title: Metadata terms for vocabulary description
  - id: dcterms-index
    resource: ../dcterms/index.md
    title: The dcterms namespace (DCMI Metadata Terms) and Dublin Core
---

Part of the [chthonios context reference](../context/index.md). The ingested Turtle is [`index.ttl`](index.ttl). Its current statements can be browsed as a graph in [`index.html`](index.html).

The `dcam` namespace holds the DCMI terms for describing vocabularies (`http://purl.org/dc/dcam/`): the class `VocabularyEncodingScheme` and the properties `memberOf`, `domainIncludes` and `rangeIncludes`.

# Where it fits

A vocabulary encoding scheme is a controlled list that a value comes from, such as the Library of Congress Subject Headings or the DCMI types. [`dcterms`](../dcterms/index.md) holds 9 of them (`DCMIType`, `DDC`, `IMT`, `LCC`, `LCSH`, `MESH`, `NLM`, `TGN`, `UDC`), and every [`dcmitype`](../dcmitype/index.md) class is `dcam:memberOf` `dcterms:DCMIType`. For your own controlled lists, a [`skos`](../skos/index.md) `ConceptScheme` is usually the better fit.

`domainIncludes` and `rangeIncludes` suggest where a property is used. They're hints, not constraints, so they don't change any kind's schema.

# What's deployed

| Resources | Kind | Count | Query |
|---|---|---|---|
| Kinds in `dcam.chthonios.org/v1` | `CustomResourceDefinition` | 1: `VocabularyEncodingScheme` | [list](../../kinds/CustomResourceDefinition?w=name%20like%20dcam-chthonios-org-v1%25&offset=0&limit=25) |
| Classes | `Class` (`rdfs.chthonios.org/v1`) | 1 | [list](../../namespaces/dcam/Class?apiVersion=rdfs.chthonios.org/v1&offset=0&limit=25) |
| Properties | `Property` (`rdf.chthonios.org/v1`) | 3 | [list](../../namespaces/dcam/Property?apiVersion=rdf.chthonios.org/v1&offset=0&limit=25) |
| The ontology `dcam` | `Resource` (`rdfs.chthonios.org/v1`) | 1 | [get](../../namespaces/dcam/Resource/dcam?apiVersion=rdfs.chthonios.org/v1) |
| Statements | `Statement` (`context.chthonios.org/v1`) | 26 | [list](../../namespaces/dcam/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) |
| The graph view `index-html`, and the Statements describing it (not counted above) | `Document` (`bibo.chthonios.org/v1`), `Statement` | 1 + 8 | [index.html](index.html), [get](../../namespaces/dcam/Document/index-html?apiVersion=bibo.chthonios.org/v1), [statements](../../kinds/Statement?apiVersion=context.chthonios.org/v1&w=subject%20=%20bibo.chthonios.org/v1/dcam/Document/index-html) |

Each query link lists with `apiVersion` (required: kind names repeat across vocabularies) and pages with `offset` and `limit`. Raise `offset` by `limit` for the next page.

`dcam:memberOf` takes a reference to a `VocabularyEncodingScheme`. The Dublin Core vocabularies are described together in [`dcterms`](../dcterms/index.md).

# Citations

[1] [Metadata terms for vocabulary description](http://purl.org/dc/dcam/)

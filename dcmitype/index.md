---
okf_version: "0.3"
type: Reference
title: The dcmitype namespace (DCMI Type Vocabulary)
description: The 12 DCMI resource types in chthonios - Collection, Dataset, Event, Image, Text and the rest - held as kinds in the dcmitype namespace, and when to use them rather than the more specific domain vocabularies.
tags: [dublin-core, dcmitype, metadata, vocabulary, namespace, chthonios]
status: draft
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-12-04T00:00:00Z
sources:
  - id: dcmitype
    resource: http://purl.org/dc/dcmitype/
    title: DCMI Type Vocabulary
  - id: dcterms-index
    resource: ../dcterms/index.md
    title: The dcterms namespace (DCMI Metadata Terms) and Dublin Core
---

Part of the [chthonios context reference](../context/index.md). The ingested Turtle is [`index.ttl`](index.ttl). Its current statements can be browsed as a graph in [`index.html`](index.html).

The DCMI Type Vocabulary (`http://purl.org/dc/dcmitype/`) is a short list of general resource types: `Collection`, `Dataset`, `Event`, `Image`, `InteractiveResource`, `MovingImage`, `PhysicalObject`, `Service`, `Software`, `Sound`, `StillImage` and `Text`. `MovingImage` and `StillImage` are subclasses of `Image`.

# Where it fits

Use a DCMI type when a coarse classification is enough: a piece of text, an image, a recording. Where a more specific vocabulary applies, use it instead. Use [`bibo`](../bibo/index.md) for documents and reports, [`dcat`](../dcat/index.md) for published datasets, and [`time`](../time/index.md) or [`prov`](../prov/index.md) for events in time or in a process. A DCMI type can still go in `spec.rdf.type` next to the specific kind, or in `dcterms.type`.

# What's deployed

| Resources | Kind | Count | Query |
|---|---|---|---|
| Kinds in `dcmitype.chthonios.org/v1` | `CustomResourceDefinition` | 12, one per type | [list](../../kinds/CustomResourceDefinition?w=name%20like%20dcmitype-chthonios-org-v1%25&offset=0&limit=25) |
| Classes | `Class` (`rdfs.chthonios.org/v1`) | 12 | [list](../../namespaces/dcmitype/Class?apiVersion=rdfs.chthonios.org/v1&offset=0&limit=25) |
| The ontology `dcmitype` | `Resource` (`rdfs.chthonios.org/v1`) | 1 | [get](../../namespaces/dcmitype/Resource/dcmitype?apiVersion=rdfs.chthonios.org/v1) |
| Statements | `Statement` (`context.chthonios.org/v1`) | 89 | [list](../../namespaces/dcmitype/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) |
| The graph view `index-html`, and the Statements describing it (not counted above) | `Document` (`bibo.chthonios.org/v1`), `Statement` | 1 + 8 | [index.html](index.html), [get](../../namespaces/dcmitype/Document/index-html?apiVersion=bibo.chthonios.org/v1), [statements](../../kinds/Statement?apiVersion=context.chthonios.org/v1&w=subject%20=%20bibo.chthonios.org/v1/dcmitype/Document/index-html) |

Each query link lists with `apiVersion` (required: kind names repeat across vocabularies) and pages with `offset` and `limit`. Raise `offset` by `limit` for the next page.

Only `Collection` adds properties of its own: `dcterms:accrualMethod`, `accrualPeriodicity` and `accrualPolicy`. The other kinds take the properties every resource has.

`Collection`, `Dataset`, `Event`, `Image` and `Text` are kind names in other vocabularies too. Always give `apiVersion: dcmitype.chthonios.org/v1`. The Dublin Core vocabularies are described together in [`dcterms`](../dcterms/index.md).

# Citations

[1] [DCMI Type Vocabulary](http://purl.org/dc/dcmitype/)

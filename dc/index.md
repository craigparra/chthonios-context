---
okf_version: "0.3"
type: Reference
title: The dc namespace (Dublin Core elements 1.1)
description: The 15 Dublin Core Metadata Element Set 1.1 properties in chthonios, held in the dc namespace, and why their dcterms sub-properties are preferred.
tags: [dublin-core, dc, metadata, vocabulary, namespace, chthonios]
status: draft
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-12-04T00:00:00Z
sources:
  - id: dc
    resource: http://purl.org/dc/elements/1.1/
    title: Dublin Core Metadata Element Set, Version 1.1
  - id: dcterms-index
    resource: ../dcterms/index.md
    title: The dcterms namespace (DCMI Metadata Terms) and Dublin Core
---

Part of the [chthonios context reference](../context/index.md). The ingested Turtle is [`index.ttl`](index.ttl). Its current statements can be browsed as a graph in [`index.html`](index.html).

The `dc` namespace holds the original 15 Dublin Core elements (`http://purl.org/dc/elements/1.1/`): `contributor`, `coverage`, `creator`, `date`, `description`, `format`, `identifier`, `language`, `publisher`, `relation`, `rights`, `source`, `subject`, `title` and `type`.

# Where it fits

These are legacy elements, kept so that data and vocabularies written with `dc:` resolve. Each one has a `dcterms:` sub-property with the same name and better-defined semantics, so prefer [`dcterms`](../dcterms/index.md) in new data. Both groups are accepted on every kind, because the elements have no domain.

# What's deployed

| Resources | Kind | Count | Query |
|---|---|---|---|
| Kinds | none | 0 | none |
| Elements | `Property` (`rdf.chthonios.org/v1`) | 15 | [list](../../namespaces/dc/Property?apiVersion=rdf.chthonios.org/v1&offset=0&limit=25) |
| The ontology `elements-1_1` | `Resource` (`rdfs.chthonios.org/v1`) | 1 | [get](../../namespaces/dc/Resource/elements-1_1?apiVersion=rdfs.chthonios.org/v1) |
| Statements | `Statement` (`context.chthonios.org/v1`) | 107 | [list](../../namespaces/dc/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) |
| The graph view `index-html`, and the Statements describing it (not counted above) | `Document` (`bibo.chthonios.org/v1`), `Statement` | 1 + 8 | [index.html](index.html), [get](../../namespaces/dc/Document/index-html?apiVersion=bibo.chthonios.org/v1), [statements](../../kinds/Statement?apiVersion=context.chthonios.org/v1&w=subject%20=%20bibo.chthonios.org/v1/dc/Document/index-html) |

Each query link lists with `apiVersion` (required: kind names repeat across vocabularies) and pages with `offset` and `limit`. Raise `offset` by `limit` for the next page.

The ontology is named `elements-1_1`, because the namespace IRI ends in a version segment and names can't contain `.`. Each element takes a literal or any reference. The Dublin Core vocabularies are described together in [`dcterms`](../dcterms/index.md).

# Citations

[1] [Dublin Core Metadata Element Set, Version 1.1](http://purl.org/dc/elements/1.1/)

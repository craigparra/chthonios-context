---
okf_version: "0.3"
type: Reference
title: The rfc namespace (RFC documents and IETF publication)
description: A small vocabulary for IETF RFCs in chthonios - RFC documents, Internet-Drafts, errata and series, classified by publication stream, category and Standards Track maturity - the kinds and concept schemes deployed in the rfc namespace, with RFC 2119 and RFC 8174 as instances.
tags: [rfc, ietf, standards, skos, vocabulary, namespace, chthonios]
status: draft
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-12-04T00:00:00Z
sources:
  - id: rfc9920
    resource: https://www.rfc-editor.org/info/rfc9920/
    title: RFC 9920
  - id: rfc6410
    resource: https://www.rfc-editor.org/info/rfc6410/
    title: "RFC 6410: Reducing the Standards Track to Two Maturity Levels"
  - id: rfc-series
    resource: https://www.rfc-editor.org/series/rfc/
    title: The RFC Series
---

Part of the [chthonios context reference](../context/index.md). The ingested Turtle is [`index.ttl`](index.ttl) (the vocabulary) and [`rfc-bcp14-example.ttl`](rfc-bcp14-example.ttl) (RFC 2119 and RFC 8174). Its current statements can be browsed as a graph in [`index.html`](index.html).

A small vocabulary for RFCs and the IETF publication process, with the namespace `https://github.com/alt-code-ai/semantic-web/ont/rfc#` (version `0.1-prototype`). It isn't published as Turtle anywhere else.

An RFC is classified on three separate axes. Each axis is a `skos:ConceptScheme`, whose concepts are instances of a `skos:Concept` subclass:

| Axis | Class (kind) | Scheme | Concepts |
|---|---|---|---|
| Who published it | `PublicationStream` | `PublicationStreamScheme` | `IETFStream`, `IRTFStream`, `IABStream`, `IndependentStream`, `EditorialStream`, `LegacyStream` |
| What category it was published in | `PublicationCategory` | `PublicationCategoryScheme` | `StandardsTrack`, `BestCurrentPractice`, `Experimental`, `Informational`, `Historic` |
| Standards Track maturity | `StandardsMaturity` | `StandardsMaturityScheme` | `ProposedStandard`, `InternetStandard`, `DraftStandard` (historical) |

# Where it fits

Use it to reference the standards a requirement, design or document depends on, and how those standards relate (`updates`, `seriesMembership`). [BCP 14](../bcp14/index.md) uses it: its keywords cite `rfc:rfc2119` and `rfc:rfc8174`. Describe titles and identifiers with [DCMI Terms](../dcterms/index.md).

# What's deployed

| Resources | Kind | Count | Query |
|---|---|---|---|
| Kinds in `rfc.chthonios.org/v1` | `CustomResourceDefinition` | 7: `RfcDocument`, `InternetDraft`, `Erratum`, `Series`, `PublicationStream`, `PublicationCategory`, `StandardsMaturity` | [list](../../kinds/CustomResourceDefinition?w=name%20like%20rfc-chthonios-org-v1%25&offset=0&limit=25) |
| Classes | `Class` (`owl.chthonios.org/v1`) | 7 | [list](../../namespaces/rfc/Class?apiVersion=owl.chthonios.org/v1&offset=0&limit=25) |
| Properties | `ObjectProperty`: `publicationStream`, `publicationCategory`, `standardsMaturity`, `seriesMembership`, `updates`, each with domain `RfcDocument` | 5 | [list](../../namespaces/rfc/ObjectProperty?apiVersion=owl.chthonios.org/v1&offset=0&limit=25) |
| Concept schemes | `ConceptScheme` (`skos.chthonios.org/v1`) | 3 | [list](../../namespaces/rfc/ConceptScheme?apiVersion=skos.chthonios.org/v1&offset=0&limit=25) |
| Concepts | `PublicationStream`, `PublicationCategory`, `StandardsMaturity` | 14 | [PublicationStream](../../namespaces/rfc/PublicationStream?apiVersion=rfc.chthonios.org/v1&offset=0&limit=25), [PublicationCategory](../../namespaces/rfc/PublicationCategory?apiVersion=rfc.chthonios.org/v1&offset=0&limit=25), [StandardsMaturity](../../namespaces/rfc/StandardsMaturity?apiVersion=rfc.chthonios.org/v1&offset=0&limit=25) |
| The series `BCP14` | `Series` | 1 | [get](../../namespaces/rfc/Series/BCP14?apiVersion=rfc.chthonios.org/v1) |
| RFC 2119 and RFC 8174 (`rfc2119`, `rfc8174`) | `RfcDocument` | 2 | [list](../../namespaces/rfc/RfcDocument?apiVersion=rfc.chthonios.org/v1&offset=0&limit=25) |
| The ontology `rfc` | `Ontology` (`owl.chthonios.org/v1`) | 1 | [get](../../namespaces/rfc/Ontology/rfc?apiVersion=owl.chthonios.org/v1) |
| Statements | `Statement` (`context.chthonios.org/v1`) | 137 | [list](../../namespaces/rfc/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) |
| The graph view `index-html`, and the Statements describing it (not counted above) | `Document` (`bibo.chthonios.org/v1`), `Statement` | 1 + 9 | [index.html](index.html), [get](../../namespaces/rfc/Document/index-html?apiVersion=bibo.chthonios.org/v1), [statements](../../kinds/Statement?apiVersion=context.chthonios.org/v1&w=subject%20=%20bibo.chthonios.org/v1/rfc/Document/index-html) |

Each query link lists with `apiVersion` (required: kind names repeat across vocabularies) and pages with `offset` and `limit`. Raise `offset` by `limit` for the next page.

Notes:
- **Renamed properties.** `publicationStream`, `publicationCategory` and `standardsMaturity` share names with classes apart from case. So they're the resources `publicationStream-2`, `publicationCategory-2` and `standardsMaturity-2`. In a `spec`, the keys are unchanged.
- **RFC IRIs.** `https://www.rfc-editor.org/info/rfc2119/` and `.../rfc8174/` resolve to `rfc:rfc2119` and `rfc:rfc8174`, so references to them anywhere are typed. Other rfc-editor.org IRIs stay IRI strings until those RFCs are described.
- **Shared names.** `Series` is a kind name in [`bibo`](../bibo/index.md) too, so always give `apiVersion: rfc.chthonios.org/v1`. An `RfcDocument` isn't a `bibo:Document`, so BIBO's `cites` doesn't accept one.

# Using it

```yaml
apiVersion: rfc.chthonios.org/v1
kind: RfcDocument
metadata:
  name: rfc9999
  namespace: acme
spec:
  dcterms: { identifier: RFC 9999, title: An example }
  rfc:
    publicationStream: { namespace: rfc, apiVersion: rfc.chthonios.org/v1, kind: PublicationStream, name: IETFStream }
    publicationCategory: { namespace: rfc, apiVersion: rfc.chthonios.org/v1, kind: PublicationCategory, name: StandardsTrack }
    standardsMaturity: { namespace: rfc, apiVersion: rfc.chthonios.org/v1, kind: StandardsMaturity, name: ProposedStandard }
    updates: { namespace: rfc, apiVersion: rfc.chthonios.org/v1, kind: RfcDocument, name: rfc2119 }
```

The schemas keep the axes apart: a `PublicationStream` given as a `publicationCategory` is rejected, as is `updates` on a `Series`.

# Citations

[1] [RFC 9920](https://www.rfc-editor.org/info/rfc9920/)
[2] [RFC 6410: Reducing the Standards Track to Two Maturity Levels](https://www.rfc-editor.org/info/rfc6410/)
[3] [The RFC Series](https://www.rfc-editor.org/series/rfc/)

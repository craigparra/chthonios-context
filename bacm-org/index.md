---
okf_version: "0.3"
type: Reference
title: "BACM organisation"
description: "BACM 1.0 organisation in chthonios - the business, legal entities, organisation units, systems, resources and jurisdictions - as deployed in the bacm-org namespace."
tags: [bacm, bacm-org, business-architecture, omg, vocabulary, namespace]
status: draft
sources:
  - id: bacm
    resource: https://www.omg.org/spec/BACM/1.0/About-BACM
    title: OMG, Business Architecture Core Metamodel 1.0
---

Part of the [chthonios context reference](../context/index.md). One of the eight [BACM](../bacm/index.md) namespaces. Read that page first, because it explains how BACM relates one thing to another. The ingested Turtle is [`index.ttl`](index.ttl).

A `Performer` can carry out a role. It is an `OrgUnit`, which covers organisations and people, or a `System`. `TheBusiness` is the one business that a model is about. A `Resource` is needed for the work but doesn't perform it.

# What's deployed

| | | Query |
|---|---|---|
| **Kinds** (20, `bacm-org.chthonios.org/v1`) | `Jurisdiction`, `LegalEntity`, `OrgUnit`, `Performer`, `Resource`, `System`, `TheBusiness`, `Responsible`, and 12 relationships, listed below | [list](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20bacm-org-chthonios-org-v1%25&offset=0&limit=25) |
| **Properties** (26) | `source`, `target`, and the two ends of each relationship | [ObjectProperty](../../namespaces/bacm-org/ObjectProperty?apiVersion=owl.chthonios.org/v1&offset=0&limit=25) |
| **Statements** (237) | One for each triple | [list](../../namespaces/bacm-org/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) |

Every query needs `apiVersion`, because kind names repeat across vocabularies. To get the next page, raise `offset` by `limit`.

# Relationships

Each row is a kind. Its two ends are properties named after its class, which OMG writes in lower case, sometimes with an underscore. The kind `Accepts` has `from_accepts` and `to_accepts`.

| Kind | From | To |
|---|---|---|
| `Accepts` | `LegalEntity` | `bacm-prd:Offering` |
| `BelongsTo` | `Performer` | `theBusiness` |
| `Buyer` | `bacm-prd:MerchandiseOutcome` | `LegalEntity` |
| `LegalJurisdiction` | `LegalEntity` | `Jurisdiction` |
| `Procurer` | `bacm-prd:ProcurementOutcome` | `theBusiness` |
| `Provider0` | `bacm-prd:OutsourcedServiceOutcome` | `LegalEntity` |
| `Provider1` | `bacm-prd:ServiceOutcome` | `theBusiness` |
| `Provides` | `LegalEntity` | `bacm-prd:Offering` |
| `Recipient0` | `bacm-prd:OutsourcedServiceOutcome` | `theBusiness` |
| `Recipient1` | `bacm-prd:ServiceOutcome` | `LegalEntity` |
| `Seller` | `bacm-prd:MerchandiseOutcome` | `theBusiness` |
| `Supplier` | `bacm-prd:ProcurementOutcome` | `LegalEntity` |

Notes:
- **Not the W3C vocabulary.** [`org`](../org/index.md) is the W3C Organization Ontology. OMG's file uses the prefix `org:` for this namespace, and here it's `bacm-org:`.
- **Shared names.** `Resource` is a kind in `rdfs` and `dcat` too, and `Jurisdiction` in `dcterms`. Always give `apiVersion: bacm-org.chthonios.org/v1`.

# Source and copyright

The terms, definitions and usage notes are OMG's, from the [Business Architecture Core Metamodel 1.0](https://www.omg.org/spec/BACM/1.0/About-BACM), Turtle file dtc/23-11-54. Copyright © 2024 Object Management Group, Inc., and © 2021 Business Architecture Guild, Mega International, VDMBee, Thematix Partners, BPM.com, Tactical Strategy Group, Inc, Capsifi USA, Model Driven Solutions and Agile Enterprise Design. They're used under the terms on page ii of the [specification](https://www.omg.org/spec/BACM/1.0/PDF), not the context pack's MIT licence.

---
okf_version: "0.3"
type: Reference
title: "BACM organisation"
description: "BACM 1.1 organisation in chthonios - legal entities, organisation units, systems and jurisdictions - as deployed in the bacm-org namespace."
tags: [bacm, bacm-org, business-architecture, omg, vocabulary, namespace]
status: draft
sources:
  - id: bacm
    resource: https://www.omg.org/spec/BACM/1.1/About-BACM
    title: OMG, Business Architecture Core Metamodel 1.1
---

Part of the [chthonios context reference](../context/index.md). One of the eight [BACM](../bacm/index.md) namespaces. Read that page first, because it explains how BACM relates one thing to another. The ingested Turtle is [`index.ttl`](index.ttl).

A `Performer` can carry out a role. It is an `OrgUnit`, which covers organisations and people, or a `System`. A `LegalEntity` is an `OrgUnit` that can make offers and accept them. A `Responsible` joins two units, and its `Responsible_nature` can point at the element that describes the relationship.

# What's deployed

| | | Query |
|---|---|---|
| **Kinds** (18, `bacm-org.chthonios.org/v1`) | `Jurisdiction`, `LegalEntity`, `OrgUnit`, `Performer`, `Responsible`, `System`, and 12 relationships, listed below | [list](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20bacm-org-chthonios-org-v1%25&offset=0&limit=25) |
| **Properties** (26) | `Responsible_source`, `Responsible_target`, and the two ends of each relationship | [ObjectProperty](../../namespaces/bacm-org/ObjectProperty?apiVersion=owl.chthonios.org/v1&offset=0&limit=25) |
| **Statements** (280) | One for each triple | [list](../../namespaces/bacm-org/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) |

Every query needs `apiVersion`, because kind names repeat across vocabularies. To get the next page, raise `offset` by `limit`.

# Relationships

Each row is a kind. Its two ends are properties named after its class, which OMG writes in lower case, sometimes with an underscore. The kind `Acceptor0` has `acceptor_0_from_acceptor_0` and `acceptor_0_to_acceptor_0`.

| Kind | From | To |
|---|---|---|
| `Acceptor0` | `bacm-prd:OutsourcedServiceOutcome` | `LegalEntity` |
| `Accepts` | `LegalEntity` | `bacm-prd:Offering` |
| `BelongsTo1` | `Performer` | `OrgUnit` |
| `Buyer` | `bacm-prd:MerchandiseOutcome` | `LegalEntity` |
| `LegalJurisdiction` | `LegalEntity` | `Jurisdiction` |
| `Provider0` | `bacm-prd:OutsourcedServiceOutcome` | `LegalEntity` |
| `Provides` | `LegalEntity` | `bacm-prd:Offering` |
| `Purchaser` | `LegalEntity` | `bacm-prd:ProcurementOutcome` |
| `Recipient1` | `bacm-prd:ServiceOutcome` | `LegalEntity` |
| `Seller` | `bacm-prd:MerchandiseOutcome` | `LegalEntity` |
| `Server` | `bacm-prd:ServiceOutcome` | `LegalEntity` |
| `Supplier` | `bacm-prd:ProcurementOutcome` | `LegalEntity` |

Notes:
- **Not the W3C vocabulary.** [`org`](../org/index.md) is the W3C Organization Ontology. OMG's file uses the prefix `org:` for this namespace, and here it's `bacm-org:`.
- **Shared name.** `Jurisdiction` is a kind in `dcterms` too. Always give `apiVersion: bacm-org.chthonios.org/v1`.

# Source and copyright

The terms, definitions and usage notes are OMG's, from the [Business Architecture Core Metamodel 1.1](https://www.omg.org/spec/BACM/1.1/About-BACM), Turtle file dtc/24-12-11. Copyright © Object Management Group, Inc. and the contributors that the specification names. For 1.0 those were Business Architecture Guild, Mega International, VDMBee, Thematix Partners, BPM.com, Tactical Strategy Group, Inc, Capsifi USA, Model Driven Solutions and Agile Enterprise Design. They're used under the terms on page ii of the [specification](https://www.omg.org/spec/BACM/1.1/PDF), not the context pack's MIT licence.

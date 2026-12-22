---
okf_version: "0.3"
type: Reference
title: "BACM products and offerings"
description: "BACM 1.0 offerings in chthonios - what a business sells, buys and outsources, and the outcomes each offering incorporates - as deployed in the bacm-prd namespace."
tags: [bacm, bacm-prd, business-architecture, omg, vocabulary, namespace]
status: draft
sources:
  - id: bacm
    resource: https://www.omg.org/spec/BACM/1.0/About-BACM
    title: OMG, Business Architecture Core Metamodel 1.0
---

Part of the [chthonios context reference](../context/index.md). One of the eight [BACM](../bacm/index.md) namespaces. Read that page first, because it explains how BACM relates one thing to another. The ingested Turtle is [`index.ttl`](index.ttl).

An `Offering` invites a customer or supplier to do business. Each kind of `ProductOffering` incorporates its own kind of `Outcome`: merchandise sold, services provided, goods procured and services outsourced.

# What's deployed

| | | Query |
|---|---|---|
| **Kinds** (17, `bacm-prd.chthonios.org/v1`) | `APCICB`, `MerchandiseOffering`, `MerchandiseOutcome`, `Offering`, `OutsourcedServiceOffering`, `OutsourcedServiceOutcome`, `ProcurementOffering`, `ProcurementOutcome`, `ProductOffering`, `ServiceOffering`, `ServiceOutcome`, `ContractRelation`, and 5 relationships, listed below | [list](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20bacm-prd-chthonios-org-v1%25&offset=0&limit=25) |
| **Properties** (11) | `related_2`, and the two ends of each relationship | [ObjectProperty](../../namespaces/bacm-prd/ObjectProperty?apiVersion=owl.chthonios.org/v1&offset=0&limit=25) |
| **Statements** (141) | One for each triple | [list](../../namespaces/bacm-prd/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) |

Every query needs `apiVersion`, because kind names repeat across vocabularies. To get the next page, raise `offset` by `limit`.

# Relationships

Each row is a kind. Its two ends are properties named after its class, which OMG writes in lower case, sometimes with an underscore. The kind `Incorporates1` has `from_incorporates_1` and `to_incorporates_1`.

| Kind | From | To |
|---|---|---|
| `Incorporates1` | `ProcurementOffering` | `ProcurementOutcome` |
| `Incorporates2` | `MerchandiseOffering` | `MerchandiseOutcome` |
| `Incorporates3` | `ServiceOffering` | `ServiceOutcome` |
| `Incorporates4` | `OutsourcedServiceOffering` | `OutsourcedServiceOutcome` |
| `Specifies` | `OutsourcedServiceOffering` | `APCICB` |

# Source and copyright

The terms, definitions and usage notes are OMG's, from the [Business Architecture Core Metamodel 1.0](https://www.omg.org/spec/BACM/1.0/About-BACM), Turtle file dtc/23-11-54. Copyright © 2024 Object Management Group, Inc., and © 2021 Business Architecture Guild, Mega International, VDMBee, Thematix Partners, BPM.com, Tactical Strategy Group, Inc, Capsifi USA, Model Driven Solutions and Agile Enterprise Design. They're used under the terms on page ii of the [specification](https://www.omg.org/spec/BACM/1.0/PDF), not the context pack's MIT licence.

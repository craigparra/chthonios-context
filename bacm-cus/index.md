---
okf_version: "0.3"
type: Reference
title: "BACM customers and value"
description: "BACM 1.0 customer value in chthonios - customers, segments, journeys, value propositions and value streams - as deployed in the bacm-cus namespace."
tags: [bacm, bacm-cus, business-architecture, omg, vocabulary, namespace]
status: draft
sources:
  - id: bacm
    resource: https://www.omg.org/spec/BACM/1.0/About-BACM
    title: OMG, Business Architecture Core Metamodel 1.0
---

Part of the [chthonios context reference](../context/index.md). One of the eight [BACM](../bacm/index.md) namespaces. Read that page first, because it explains how BACM relates one thing to another. The ingested Turtle is [`index.ttl`](index.ttl).

A `ValueProposition` gathers the `ValueItem`s a business believes a `Customer` wants. A `ValueStream` builds them up in stages. A `CustomerJourney` describes the same dealings from the customer's side, through stages and `Touchpoint`s.

# What's deployed

| | | Query |
|---|---|---|
| **Kinds** (19, `bacm-cus.chthonios.org/v1`) | `Customer`, `CustomerJourney`, `CustomerJourneyStage`, `CustomerSegment`, `JSTP`, `Touchpoint`, `ValueItem`, `ValueProposition`, `ValueStream`, `ValueStreamStage`, `ValueCharacteristic`, and 8 relationships, listed below | [list](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20bacm-cus-chthonios-org-v1%25&offset=0&limit=25) |
| **Properties** (24) | `aggregates_3`, `customer`, `item`, `owns_1`, `owns_2`, `owns_3`, `proposition`, `segment`, and the two ends of each relationship | [ObjectProperty](../../namespaces/bacm-cus/ObjectProperty?apiVersion=owl.chthonios.org/v1&offset=0&limit=25) |
| **Statements** (251) | One for each triple | [list](../../namespaces/bacm-cus/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) |

Every query needs `apiVersion`, because kind names repeat across vocabularies. To get the next page, raise `offset` by `limit`.

# Relationships

Each row is a kind. Its two ends are properties named after its class, which OMG writes in lower case, sometimes with an underscore. The kind `Characterizes` has `from_characterizes` and `to_characterizes`.

| Kind | From | To |
|---|---|---|
| `Characterizes` | `CustomerSegment` | `JSTP` |
| `Describes` | `CustomerSegment` | `Customer` |
| `Of` | `ValueProposition` | `bacm-prd:ProductOffering` |
| `Participate` | `bacm-org:Performer` | `ValueStreamStage` |
| `Produces1` | `ValueStream` | `ValueProposition` |
| `Produces2` | `ValueStreamStage` | `ValueItem` |
| `Takes` | `Customer` | `CustomerJourney` |
| `Target` | `ValueProposition` | `Customer` |

Notes:
- **Renamed property.** `customer` shares its name with the class `Customer` apart from case, so it's the resource `customer-2`. In a `spec`, the key is still `customer`.
- **Shared name.** `Target` is a kind in [`sdlc`](../sdlc/index.md) too, and `target` is a property in [`bacm-org`](../bacm-org/index.md). Always give `apiVersion: bacm-cus.chthonios.org/v1`.

# Source and copyright

The terms, definitions and usage notes are OMG's, from the [Business Architecture Core Metamodel 1.0](https://www.omg.org/spec/BACM/1.0/About-BACM), Turtle file dtc/23-11-54. Copyright © 2024 Object Management Group, Inc., and © 2021 Business Architecture Guild, Mega International, VDMBee, Thematix Partners, BPM.com, Tactical Strategy Group, Inc, Capsifi USA, Model Driven Solutions and Agile Enterprise Design. They're used under the terms on page ii of the [specification](https://www.omg.org/spec/BACM/1.0/PDF), not the context pack's MIT licence.

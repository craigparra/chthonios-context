---
okf_version: "0.3"
type: Reference
title: "BACM customers and value"
description: "BACM 1.1 customer value in chthonios - customers, segments, journeys, value propositions and value streams - as deployed in the bacm-cus namespace."
tags: [bacm, bacm-cus, business-architecture, omg, vocabulary, namespace]
status: draft
sources:
  - id: bacm
    resource: https://www.omg.org/spec/BACM/1.1/About-BACM
    title: OMG, Business Architecture Core Metamodel 1.1
---

Part of the [chthonios context reference](../context/index.md). One of the eight [BACM](../bacm/index.md) namespaces. Read that page first, because it explains how BACM relates one thing to another. The ingested Turtle is [`index.ttl`](index.ttl).

A `ValueProposition` gathers the `ValueItem`s a business believes a `Customer` wants. A `ValueStream` builds them up in stages. A `CustomerJourney` describes the same dealings from the customer's side, through stages and `Touchpoint`s.

# What's deployed

| | | Query |
|---|---|---|
| **Kinds** (20, `bacm-cus.chthonios.org/v1`) | `Customer`, `CustomerJourney`, `CustomerJourneyStage`, `CustomerSegment`, `JSTP`, `Touchpoint`, `ValueCharacteristic`, `ValueCharacteristic1`, `ValueItem`, `ValueProposition`, `ValueStream`, `ValueStreamStage`, and 8 relationships, listed below | [list](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20bacm-cus-chthonios-org-v1%25&offset=0&limit=25) |
| **Properties** (28) | `aggregates_3`, `follows_2`, `follows_3`, `owns_1`, `owns_2`, `owns_3`, `ValueCharacteristic_customer`, `ValueCharacteristic_owns_4`, `ValueCharacteristic_proposition`, `ValueCharacteristic_1_item`, `ValueCharacteristic_1_segment`, `ValueStreamStage_presentation_order`, and the two ends of each relationship | [ObjectProperty](../../namespaces/bacm-cus/ObjectProperty?apiVersion=owl.chthonios.org/v1&offset=0&limit=25), [DatatypeProperty](../../namespaces/bacm-cus/DatatypeProperty?apiVersion=owl.chthonios.org/v1&offset=0&limit=25) |
| **Statements** (350) | One for each triple | [list](../../namespaces/bacm-cus/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) |

Every query needs `apiVersion`, because kind names repeat across vocabularies. To get the next page, raise `offset` by `limit`.

# Relationships

Each row is a kind. Its two ends are properties named after its class, which OMG writes in lower case, sometimes with an underscore. The kind `Characterizes` has `characterizes_from_characterizes` and `characterizes_to_characterizes`.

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
- **Shared name.** `Target` is a kind in [`sdlc`](../sdlc/index.md) too. Always give `apiVersion: bacm-cus.chthonios.org/v1`.

# Source and copyright

The terms, definitions and usage notes are OMG's, from the [Business Architecture Core Metamodel 1.1](https://www.omg.org/spec/BACM/1.1/About-BACM), Turtle file dtc/24-12-11. Copyright © Object Management Group, Inc. and the contributors that the specification names. For 1.0 those were Business Architecture Guild, Mega International, VDMBee, Thematix Partners, BPM.com, Tactical Strategy Group, Inc, Capsifi USA, Model Driven Solutions and Agile Enterprise Design. They're used under the terms on page ii of the [specification](https://www.omg.org/spec/BACM/1.1/PDF), not the context pack's MIT licence.

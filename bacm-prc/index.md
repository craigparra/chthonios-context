---
okf_version: "0.3"
type: Reference
title: "BACM processes"
description: "BACM 1.0 processes and activities in chthonios, as deployed in the bacm-prc namespace."
tags: [bacm, bacm-prc, business-architecture, omg, vocabulary, namespace]
status: draft
sources:
  - id: bacm
    resource: https://www.omg.org/spec/BACM/1.0/About-BACM
    title: OMG, Business Architecture Core Metamodel 1.0
---

Part of the [chthonios context reference](../context/index.md). One of the eight [BACM](../bacm/index.md) namespaces. Read that page first, because it explains how BACM relates one thing to another. The ingested Turtle is [`index.ttl`](index.ttl).

A `Process` is made up of activities and other processes. An `Activity` can't be divided further. Processes implement [capabilities](../bacm-cap/index.md) and value streams.

# What's deployed

| | | Query |
|---|---|---|
| **Kinds** (5, `bacm-prc.chthonios.org/v1`) | `AbstractProcess`, `Activity`, `Process`, `VSVSS`, and 1 relationships, listed below | [list](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20bacm-prc-chthonios-org-v1%25&offset=0&limit=25) |
| **Properties** (3) | `aggregates`, and the two ends of each relationship | [ObjectProperty](../../namespaces/bacm-prc/ObjectProperty?apiVersion=owl.chthonios.org/v1&offset=0&limit=25) |
| **Statements** (43) | One for each triple | [list](../../namespaces/bacm-prc/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) |

Every query needs `apiVersion`, because kind names repeat across vocabularies. To get the next page, raise `offset` by `limit`.

# Relationships

Each row is a kind. Its two ends are properties named after its class, which OMG writes in lower case, sometimes with an underscore. The kind `Implements1` has `from_implements_1` and `to_implements_1`.

| Kind | From | To |
|---|---|---|
| `Implements1` | `AbstractProcess` | `VSVSS` |

Notes:
- **Shared name.** `Activity` is a kind in [`prov`](../prov/index.md) and [`oslc-config`](../oslc-config/index.md) too. Always give `apiVersion: bacm-prc.chthonios.org/v1`.

# Source and copyright

The terms, definitions and usage notes are OMG's, from the [Business Architecture Core Metamodel 1.0](https://www.omg.org/spec/BACM/1.0/About-BACM), Turtle file dtc/23-11-54. Copyright © 2024 Object Management Group, Inc., and © 2021 Business Architecture Guild, Mega International, VDMBee, Thematix Partners, BPM.com, Tactical Strategy Group, Inc, Capsifi USA, Model Driven Solutions and Agile Enterprise Design. They're used under the terms on page ii of the [specification](https://www.omg.org/spec/BACM/1.0/PDF), not the context pack's MIT licence.

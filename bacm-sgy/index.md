---
okf_version: "0.3"
type: Reference
title: "BACM strategy"
description: "BACM 1.1 strategy in chthonios - means, ends, initiatives, changes and the baselines they start from - as deployed in the bacm-sgy namespace."
tags: [bacm, bacm-sgy, business-architecture, omg, vocabulary, namespace]
status: draft
sources:
  - id: bacm
    resource: https://www.omg.org/spec/BACM/1.1/About-BACM
    title: OMG, Business Architecture Core Metamodel 1.1
---

Part of the [chthonios context reference](../context/index.md). One of the eight [BACM](../bacm/index.md) namespaces. Read that page first, because it explains how BACM relates one thing to another. The ingested Turtle is [`index.ttl`](index.ttl).

Strategy describes a change to the business. `Means` are the possible behaviours and `Ends` the results they aim for. A `Directive` is a kind of `Means` for policy or regulation. An `Initiative` is a plan that carries out means, and a `Change` is the state it should reach. A `StrategyModel` gathers means and ends, and `StrategyChoices` holds the alternatives.

# What's deployed

| | | Query |
|---|---|---|
| **Kinds** (23, `bacm-sgy.chthonios.org/v1`) | `AbstractOperatingModel`, `AbstractValueModel`, `Change`, `Directive`, `Ends`, `Initiative`, `Means`, `StrategyChoices`, `StrategyModel`, and 14 relationships, listed below | [list](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20bacm-sgy-chthonios-org-v1%25&offset=0&limit=25) |
| **Properties** (35) | `aggregates_4`, `aggregates_5`, `alternative`, `Change_resultStatement`, `Ends_resultStatement`, `Initiative_actionStatement`, `Means_actionStatement`, and the two ends of each relationship | [ObjectProperty](../../namespaces/bacm-sgy/ObjectProperty?apiVersion=owl.chthonios.org/v1&offset=0&limit=25), [DatatypeProperty](../../namespaces/bacm-sgy/DatatypeProperty?apiVersion=owl.chthonios.org/v1&offset=0&limit=25) |
| **Statements** (372) | One for each triple | [list](../../namespaces/bacm-sgy/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) |

Every query needs `apiVersion`, because kind names repeat across vocabularies. To get the next page, raise `offset` by `limit`.

# Relationships

Each row is a kind. Its two ends are properties named after its class, which OMG writes in lower case, sometimes with an underscore. The kind `Baseline0` has `baseline_0_from_baseline_0` and `baseline_0_to_baseline_0`.

| Kind | From | To |
|---|---|---|
| `Baseline0` | `Ends` | `AbstractOperatingModel` |
| `Baseline1` | `Ends` | `AbstractValueModel` |
| `Baseline2` | `Change` | `AbstractOperatingModel` |
| `Baseline3` | `Change` | `AbstractValueModel` |
| `Baseline4` | `Means` | `AbstractOperatingModel` |
| `Baseline5` | `Initiative` | `AbstractOperatingModel` |
| `Expects0` | `Means` | `Ends` |
| `Expects1` | `Initiative` | `Change` |
| `Implements2` | `Change` | `Ends` |
| `Implements4` | `Initiative` | `Means` |
| `Needs1` | `Ends` | `Means` |
| `Needs2` | `Initiative` | `Change` |
| `Uses0` | `Means` | `AbstractOperatingModel` |
| `Uses1` | `Initiative` | `AbstractOperatingModel` |

# Source and copyright

The terms, definitions and usage notes are OMG's, from the [Business Architecture Core Metamodel 1.1](https://www.omg.org/spec/BACM/1.1/About-BACM), Turtle file dtc/24-12-11. Copyright © Object Management Group, Inc. and the contributors that the specification names. For 1.0 those were Business Architecture Guild, Mega International, VDMBee, Thematix Partners, BPM.com, Tactical Strategy Group, Inc, Capsifi USA, Model Driven Solutions and Agile Enterprise Design. They're used under the terms on page ii of the [specification](https://www.omg.org/spec/BACM/1.1/PDF), not the context pack's MIT licence.

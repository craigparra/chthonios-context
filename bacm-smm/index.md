---
okf_version: "0.3"
type: Reference
title: "BACM measures"
description: "The BACM 1.1 classes that stand for measures - measure libraries, measurements and their scope - as deployed in the bacm-smm namespace."
tags: [bacm, bacm-smm, business-architecture, omg, vocabulary, namespace]
status: draft
sources:
  - id: bacm
    resource: https://www.omg.org/spec/BACM/1.1/About-BACM
    title: OMG, Business Architecture Core Metamodel 1.1
---

Part of the [chthonios context reference](../context/index.md). One of the eight [BACM](../bacm/index.md) namespaces. Read that page first, because it explains how BACM relates one thing to another. The ingested Turtle is [`index.ttl`](index.ttl).

This module stands in for OMG's Structured Metrics Metamodel (SMM). Its four classes connect a BACM model to a collection of measures. BACM gives them no detail of their own, so take the detail from SMM.

# What's deployed

| | | Query |
|---|---|---|
| **Kinds** (4, `bacm-smm.chthonios.org/v1`) | `MeasureLibrary`, `Measurement`, `Scope`, `SmmModel` | [list](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20bacm-smm-chthonios-org-v1%25&offset=0&limit=25) |
| **Statements** (27) | One for each triple | [list](../../namespaces/bacm-smm/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) |

Every query needs `apiVersion`, because kind names repeat across vocabularies. To get the next page, raise `offset` by `limit`.

# Source and copyright

The terms, definitions and usage notes are OMG's, from the [Business Architecture Core Metamodel 1.1](https://www.omg.org/spec/BACM/1.1/About-BACM), Turtle file dtc/24-12-11. Copyright © Object Management Group, Inc. and the contributors that the specification names. For 1.0 those were Business Architecture Guild, Mega International, VDMBee, Thematix Partners, BPM.com, Tactical Strategy Group, Inc, Capsifi USA, Model Driven Solutions and Agile Enterprise Design. They're used under the terms on page ii of the [specification](https://www.omg.org/spec/BACM/1.1/PDF), not the context pack's MIT licence.

---
okf_version: "0.3"
type: Reference
title: "BACM capabilities"
description: "BACM 1.1 capabilities in chthonios - capabilities, their behaviour and implementation, business objects, information, outcomes and roles - as deployed in the bacm-cap namespace."
tags: [bacm, bacm-cap, business-architecture, omg, vocabulary, namespace]
status: draft
sources:
  - id: bacm
    resource: https://www.omg.org/spec/BACM/1.1/About-BACM
    title: OMG, Business Architecture Core Metamodel 1.1
---

Part of the [chthonios context reference](../context/index.md). One of the eight [BACM](../bacm/index.md) namespaces. Read that page first, because it explains how BACM relates one thing to another. The ingested Turtle is [`index.ttl`](index.ttl).

A `Capability` says what a business does, apart from how it does it. `CapabilityBehavior` describes the behaviour, and `CapabilityImplementation` the performers and resources that carry it out. Capabilities need and produce `Outcome`s, which are facts about `BusinessObject`s and `InformationItem`s.

# What's deployed

| | | Query |
|---|---|---|
| **Kinds** (46, `bacm-cap.chthonios.org/v1`) | `AbstractBusinessObject`, `AbstractCapability`, `BusinessObject`, `Capability`, `CapabilityBehavior`, `CapabilityImplementation`, `InformationItem`, `ObjectRelation`, `Outcome`, `OutcomeRelation`, `PerformerRole`, `ResourceRole`, `Role`, and 33 relationships, listed below | [list](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20bacm-cap-chthonios-org-v1%25&offset=0&limit=25) |
| **Properties** (77) | `aggregates_1`, `aggregates_2`, `implements_7`, `needs_0_non_Initial`, `ObjectRelation_related_1`, `OutcomeRelation_related_0`, `PerformerRole_assignTo_2`, `produces_0_non_final`, `ResourceRole_assignTo_1`, `Role_ofCapability`, `Role_ofProcess`, and the two ends of each relationship | [ObjectProperty](../../namespaces/bacm-cap/ObjectProperty?apiVersion=owl.chthonios.org/v1&offset=0&limit=25), [DatatypeProperty](../../namespaces/bacm-cap/DatatypeProperty?apiVersion=owl.chthonios.org/v1&offset=0&limit=25) |
| **Statements** (839) | One for each triple | [list](../../namespaces/bacm-cap/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) |

Every query needs `apiVersion`, because kind names repeat across vocabularies. To get the next page, raise `offset` by `limit`.

# Relationships

Each row is a kind. Its two ends are properties named after its class, which OMG writes in lower case, sometimes with an underscore. The kind `BelongsTo2` has `belongsTo_2_from_belongsTo_2` and `belongsTo_2_to_belongsTo_2`.

| Kind | From | To |
|---|---|---|
| `BelongsTo2` | `AbstractBusinessObject` | `bacm-org:OrgUnit` |
| `Contains` | `BusinessObject` | `bacm-org:System` |
| `Delivers` | `CapabilityBehavior` | `Capability` |
| `Depends0` | `AbstractCapability` | `AbstractCapability` |
| `EntryCriteria` | `bacm-cus:ValueStreamStage` | `Outcome` |
| `ExitCriteria` | `bacm-cus:ValueStreamStage` | `Outcome` |
| `Experiences` | `bacm-cus:Touchpoint` | `Outcome` |
| `Implements0` | `bacm-prc:AbstractProcess` | `AbstractCapability` |
| `Implements5` | `CapabilityImplementation` | `AbstractCapability` |
| `Implements6` | `CapabilityImplementation` | `bacm-prc:AbstractProcess` |
| `Incorporates0` | `bacm-prd:ProductOffering` | `Outcome` |
| `Informs0` | `InformationItem` | `AbstractCapability` |
| `Informs1` | `InformationItem` | `bacm-prc:AbstractProcess` |
| `Informs2` | `InformationItem` | `bacm-org:Performer` |
| `Input` | `bacm-prc:AbstractProcess` | `Outcome` |
| `IsAbout` | `InformationItem` | `AbstractBusinessObject` |
| `Needs0` | `AbstractCapability` | `Outcome` |
| `Object0` | `bacm-prd:MerchandiseOffering` | `AbstractBusinessObject` |
| `Object1` | `bacm-prd:ProcurementOffering` | `AbstractBusinessObject` |
| `Object2` | `bacm-prd:ServiceOffering` | `AbstractCapability` |
| `Output` | `bacm-prc:AbstractProcess` | `Outcome` |
| `Produces0` | `AbstractCapability` | `Outcome` |
| `Realize` | `BusinessObject` | `InformationItem` |
| `RealizedAs` | `Outcome` | `BusinessObject` |
| `RecordedAs` | `Outcome` | `InformationItem` |
| `Scopes` | `AbstractBusinessObject` | `AbstractCapability` |
| `Staffs` | `bacm-org:OrgUnit` | `CapabilityImplementation` |
| `StateOf` | `Outcome` | `AbstractBusinessObject` |
| `Supports` | `Capability` | `bacm-cus:ValueStreamStage` |
| `Trigger0` | `bacm-cus:Customer` | `Outcome` |
| `Trigger1` | `Outcome` | `bacm-cus:CustomerJourneyStage` |
| `Trigger2` | `Outcome` | `bacm-cus:Touchpoint` |
| `Values` | `bacm-cus:ValueItem` | `Outcome` |

Notes:
- **Shared names.** `Capability` is a kind in [`eai`](../eai/index.md) too, and `Role` in `dcat`, `prov` and `org`. Always give `apiVersion: bacm-cap.chthonios.org/v1`.

# Source and copyright

The terms, definitions and usage notes are OMG's, from the [Business Architecture Core Metamodel 1.1](https://www.omg.org/spec/BACM/1.1/About-BACM), Turtle file dtc/24-12-11. Copyright © Object Management Group, Inc. and the contributors that the specification names. For 1.0 those were Business Architecture Guild, Mega International, VDMBee, Thematix Partners, BPM.com, Tactical Strategy Group, Inc, Capsifi USA, Model Driven Solutions and Agile Enterprise Design. They're used under the terms on page ii of the [specification](https://www.omg.org/spec/BACM/1.1/PDF), not the context pack's MIT licence.

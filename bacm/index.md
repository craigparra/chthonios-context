---
okf_version: "0.3"
type: Reference
title: "BACM: Business Architecture Core Metamodel"
description: "OMG's Business Architecture Core Metamodel 1.0 in chthonios, core module - the base classes, the relationship pattern, links to other models, and a guide to all eight bacm namespaces."
tags: [bacm, business-architecture, omg, vocabulary, namespace]
status: draft
sources:
  - id: bacm
    resource: https://www.omg.org/spec/BACM/1.0/About-BACM
    title: OMG, Business Architecture Core Metamodel 1.0
---

Part of the [chthonios context reference](../context/index.md). The ingested Turtle is [`index.ttl`](index.ttl).

BACM describes what a business does and why, for strategy and planning. Its central idea is the business capability: what a business does, apart from how. Around that it places customers and value streams, products, processes, organisation and strategy.

OMG publishes it as one model with eight namespaces. Each is a namespace here:

| Namespace | Covers |
|---|---|
| `bacm` | The base classes, the model itself and links to other tools |
| [`bacm-cap`](../bacm-cap/index.md) | Capabilities, business objects, information, outcomes and roles |
| [`bacm-cus`](../bacm-cus/index.md) | Customers, segments, journeys, value propositions and value streams |
| [`bacm-prd`](../bacm-prd/index.md) | Offerings and the outcomes they incorporate |
| [`bacm-prc`](../bacm-prc/index.md) | Processes and activities |
| [`bacm-org`](../bacm-org/index.md) | The business, legal entities, organisation units, systems and resources |
| [`bacm-sgy`](../bacm-sgy/index.md) | Means, ends, initiatives and changes |
| [`bacm-smm`](../bacm-smm/index.md) | Measures and measurements |

# Where it fits

Use BACM to model a business architecture. To label a passage with an architecture term, use [`togaf`](../togaf/index.md). For services, operations and messages, use [`eai`](../eai/index.md). For the membership and posts of real organisations, use the W3C [`org`](../org/index.md).

# Relating two things

In BACM a relationship is a resource of its own, not a property. It has a `from_` end and a `to_` end. To say that lending deals with loans, create the capability, the business object, and a `Scopes` that points at both:

```yaml
apiVersion: bacm-cap.chthonios.org/v1
kind: Capability
metadata:
  name: lending
  namespace: acme
spec:
  bacm:
    name: Lending
    description: Lets members borrow items and return them.
---
apiVersion: bacm-cap.chthonios.org/v1
kind: BusinessObject
metadata:
  name: loan
  namespace: acme
spec:
  bacm:
    name: Loan
    description: One item held by one member until a due date.
---
apiVersion: bacm-cap.chthonios.org/v1
kind: Scopes
metadata:
  name: loan-scopes-lending
  namespace: acme
spec:
  bacm:
    name: Loan scopes lending
    description: Lending deals with loans.
  bacm-cap:
    from_scopes: { namespace: acme, apiVersion: bacm-cap.chthonios.org/v1, kind: BusinessObject, name: loan }
    to_scopes: { namespace: acme, apiVersion: bacm-cap.chthonios.org/v1, kind: Capability, name: lending }
```

The kind schemas check both ends. Here `to_scopes` accepts a `Capability` or a `CapabilityBehavior`, and rejects a `Customer`. To find what a capability is related to, look for the relationships that point at it.

- **Kind names.** BACM's relationship classes start in lower case, and some have an underscore. A kind starts with a capital and has no underscore, but the property keys keep OMG's names. So the class `scopes` is the kind `Scopes`, with `from_scopes` and `to_scopes`. The class `implements_0` is the kind `Implements0`, with `from_implements_0` and `to_implements_0`. `BACM_Model` is the kind `BACMModel`.
- **Names with numbers.** BACM uses some relationship names more than once, and OMG's file numbers them. `Implements0` joins a process to a capability, and `Implements4` an initiative to a means. Each module's page lists its relationships with their ends.
- **Shortcuts.** Kinds under `BACMShortcut`, such as `Scopes`, state a link without the detail behind it. `Scopes` leaves out the outcomes that connect the capability to the object.
- **Whole and part.** Every business element has `bacm:aggregates_0`, `bacm:owns_0` and `bacm:generalizes_0`, which point straight at another element. Use them to divide a capability into smaller ones.
- **Other shapes.** Eight kinds of relation name their ends differently: `Role`, `PerformerRole`, `ResourceRole`, `ObjectRelation`, `OutcomeRelation`, `ContractRelation`, `ValueCharacteristic` and `Responsible`. For example, a `PerformerRole` has `ofCapability` and `assignTo_2`.

# What's deployed

| | | Query |
|---|---|---|
| **Kinds** (13, `bacm.chthonios.org/v1`) | `AbstractAction`, `AbstractResult`, `AbstractThing`, `BACMElement`, `BACMEntity`, `BACMPlainEntity`, `BACMRelation`, `BACMShortcut`, `BACMModel`, `BusinessElement`, `ExternalData`, `ExternalRelationship`, `BACMBinDirRelation` | [list](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20bacm-chthonios-org-v1%25&offset=0&limit=25) |
| **Properties** (22) | `BACMRelEntity`, `BACMRelFromEntity`, `BACMRelToEntity`, `BusEleExtRel`, `abstract`, `aggregates_0`, `bacm_element`, `class`, `constr`, `description`, `element`, `externalRelData`, `generalizes_0`, `language`, `measure_library`, `name`, `nature`, `owns_0`, `resourceIdentifier`, `smm_model`, `specification`, `strategy_choices` | [ObjectProperty](../../namespaces/bacm/ObjectProperty?apiVersion=owl.chthonios.org/v1&offset=0&limit=25), [DatatypeProperty](../../namespaces/bacm/DatatypeProperty?apiVersion=owl.chthonios.org/v1&offset=0&limit=25) |
| **Statements** (158) | One for each triple | [list](../../namespaces/bacm/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) |
| **Other instances** | The ontology `BACM`, and the axioms `disjoint-abstracts` and `disjoint-elements` | [ontology](../../namespaces/bacm/Ontology/BACM?apiVersion=owl.chthonios.org/v1), [axioms](../../namespaces/bacm/AllDisjointClasses?apiVersion=owl.chthonios.org/v1&offset=0&limit=25) |

Every query needs `apiVersion`, because kind names repeat across vocabularies. To get the next page, raise `offset` by `limit`.

Notes:
- **What the file doesn't say.** None of the 175 BACM properties has a label or a definition, and 11 of the 138 classes have no definition. The explanations on these pages are the context pack's.
- **OMG's text is unchanged.** Definitions and usage notes keep their HTML tags.
- **Abstract classes.** BACM says that classes such as `BACMElement` and `BusinessElement` have no instances of their own. The kind schemas don't enforce that, nor how many values BACM allows. Those rules are Statements on each class.
- **Two names are ours.** OMG gives its two disjointness axioms no IRI. They're `disjoint-abstracts` and `disjoint-elements` here.
- **Identifiers only.** The namespace IRIs, such as `http://www.omg.org/spec/BACM/20230601/Capability/`, don't lead to a page.

# Source and copyright

The terms, definitions and usage notes are OMG's, from the [Business Architecture Core Metamodel 1.0](https://www.omg.org/spec/BACM/1.0/About-BACM), Turtle file dtc/23-11-54. Copyright © 2024 Object Management Group, Inc., and © 2021 Business Architecture Guild, Mega International, VDMBee, Thematix Partners, BPM.com, Tactical Strategy Group, Inc, Capsifi USA, Model Driven Solutions and Agile Enterprise Design. They're used under the terms on page ii of the [specification](https://www.omg.org/spec/BACM/1.0/PDF), not the context pack's MIT licence.

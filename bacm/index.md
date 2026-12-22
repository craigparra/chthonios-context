---
okf_version: "0.3"
type: Reference
title: "BACM: Business Architecture Core Metamodel"
description: "OMG's Business Architecture Core Metamodel 1.1 in chthonios, core module - the base classes, the relationship pattern, links to other models, and a guide to all eight bacm namespaces."
tags: [bacm, business-architecture, omg, vocabulary, namespace]
status: draft
sources:
  - id: bacm
    resource: https://www.omg.org/spec/BACM/1.1/About-BACM
    title: OMG, Business Architecture Core Metamodel 1.1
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
| [`bacm-org`](../bacm-org/index.md) | Legal entities, organisation units and systems |
| [`bacm-sgy`](../bacm-sgy/index.md) | Means, ends, initiatives and changes |
| [`bacm-smm`](../bacm-smm/index.md) | Measures and measurements |

A ninth, [`bacm-vdml`](../bacm-vdml/index.md), extends BACM with OMG's VDML. It shows how work delivers value, and what a piece of software is worth to the business.

# Where it fits

Use BACM to model a business architecture. To label a passage with an architecture term, use [`togaf`](../togaf/index.md). For services, operations and messages, use [`eai`](../eai/index.md). For the membership and posts of real organisations, use the W3C [`org`](../org/index.md).

# Relating two things

In BACM a relationship is a resource of its own, not a property. It has a `from_` end and a `to_` end, each named after the relationship. To say that lending deals with loans, create the capability, the business object, and a `Scopes` that points at both:

```yaml
apiVersion: bacm-cap.chthonios.org/v1
kind: Capability
metadata:
  name: lending
  namespace: acme
spec:
  bacm:
    BACMElement_name: Lending
    BACMElement_description: Lets members borrow items and return them.
---
apiVersion: bacm-cap.chthonios.org/v1
kind: BusinessObject
metadata:
  name: loan
  namespace: acme
spec:
  bacm:
    BACMElement_name: Loan
    BACMElement_description: One item held by one member until a due date.
---
apiVersion: bacm-cap.chthonios.org/v1
kind: Scopes
metadata:
  name: loan-scopes-lending
  namespace: acme
spec:
  bacm:
    BACMElement_name: Loan scopes lending
    BACMElement_description: Lending deals with loans.
  bacm-cap:
    scopes_from_scopes: { namespace: acme, apiVersion: bacm-cap.chthonios.org/v1, kind: BusinessObject, name: loan }
    scopes_to_scopes: { namespace: acme, apiVersion: bacm-cap.chthonios.org/v1, kind: Capability, name: lending }
```

The kind schemas check both ends. Here `scopes_to_scopes` accepts a `Capability` or a `CapabilityBehavior`, and rejects a `Customer`. To find what a capability is related to, look for the relationships that point at it.

- **Kind names.** BACM's relationship classes start in lower case, and some have an underscore. A kind starts with a capital and has no underscore, so the class `scopes` is the kind `Scopes`, and `implements_0` is `Implements0`. `BACM_Model` is the kind `BACMModel`.
- **Property names.** OMG puts the class in front of most property names, as in `scopes.from_scopes`. The context pack writes `_` for the dot, so the key is `scopes_from_scopes`. The property's `rdfs:label` holds OMG's own name.
- **Naming a thing.** Most kinds take `bacm:BACMElement_name` and `bacm:BACMElement_description`. In OMG's 1.1 file, 20 kinds don't, because their classes aren't under `BACMElement`. They include `Customer`, `CustomerSegment`, `ValueProposition`, `ValueItem`, `Performer`, `OrgUnit`, `LegalEntity` and `System`. Give those an `rdfs:label` and a `dcterms:description`, which every kind takes.
- **Three with other end names.** `Needs0` has `needs_0_needs_0_src` and `needs_0_needs_0_tgt`, `Produces0` has `produces_0_prod_0_src` and `produces_0_prod_0_tgt`, and `IsAbout` has `isAbout_info_item` and `isAbout_bus_obj`.
- **Names with numbers.** BACM uses some relationship names more than once, and OMG's file numbers them. `Implements0` joins a process to a capability, and `Implements4` an initiative to a means. Each module's page lists its relationships with their ends.
- **Shortcuts.** Kinds under `BACMShortcut`, such as `Scopes`, state a link without the detail behind it. `Scopes` leaves out the outcomes that connect the capability to the object.
- **Whole and part.** Every business element has `bacm:aggregates_0` and `bacm:owns_0`, which point straight at another element. Use them to divide a capability into smaller ones.
- **Other shapes.** Nine kinds of relation have ends of their own: `Role`, `PerformerRole`, `ResourceRole`, `ObjectRelation`, `OutcomeRelation`, `ContractRelation`, `ValueCharacteristic`, `ValueCharacteristic1` and `Responsible`. For example, a `PerformerRole` has `Role_ofCapability` and `PerformerRole_assignTo_2`.

# What's deployed

| | | Query |
|---|---|---|
| **Kinds** (12, `bacm.chthonios.org/v1`) | `AbstractAction`, `AbstractThing`, `BACMModel`, `BACMBinDirRelation`, `BACMElement`, `BACMEntity`, `BACMPlainEntity`, `BACMRelation`, `BACMShortcut`, `BusinessElement`, `ExternalData`, `ExternalRelationship` | [list](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20bacm-chthonios-org-v1%25&offset=0&limit=25) |
| **Properties** (23) | `aggregates_0`, `bacm_element`, `BACMBinDirRelation_BACMRelFromEntity`, `BACMBinDirRelation_BACMRelToEntity`, `BACMElement_description`, `BACMElement_name`, `BACMRelation_BACMRelEntity`, `BACMShortcut_constr`, `BusEleExtRel`, `BusinessElement_abstract`, `class`, `element`, `ExternalData_resourceIdentifier`, `ExternalRelationship_language`, `ExternalRelationship_specification`, `externalRelData`, `measure_library`, `owns_0`, `Responsible_nature`, `smm_model`, `strategy_choices`. The annotations `owns` and `uuid` | [ObjectProperty](../../namespaces/bacm/ObjectProperty?apiVersion=owl.chthonios.org/v1&offset=0&limit=25), [DatatypeProperty](../../namespaces/bacm/DatatypeProperty?apiVersion=owl.chthonios.org/v1&offset=0&limit=25), [AnnotationProperty](../../namespaces/bacm/AnnotationProperty?apiVersion=owl.chthonios.org/v1&offset=0&limit=25) |
| **Statements** (227) | One for each triple | [list](../../namespaces/bacm/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) |
| **Other instances** | The ontology `BACM`, and the axioms `disjoint-abstracts` and `disjoint-elements` | [ontology](../../namespaces/bacm/Ontology/BACM?apiVersion=owl.chthonios.org/v1), [axioms](../../namespaces/bacm/AllDisjointClasses?apiVersion=owl.chthonios.org/v1&offset=0&limit=25) |

Every query needs `apiVersion`, because kind names repeat across vocabularies. To get the next page, raise `offset` by `limit`.

Notes:
- **What the file doesn't say.** Every term has a label, but only 15 of the 202 properties have a definition or a usage note, and 39 of the 145 classes have no `skos:definition`. The explanations on these pages are the context pack's.
- **OMG's text is unchanged.** Definitions and usage notes keep their HTML tags.
- **Abstract classes.** BACM says that classes such as `BACMElement` and `BusinessElement` have no instances of their own. The kind schemas don't enforce that, nor how many values BACM allows. Those rules are Statements on each class.
- **Two names are ours.** OMG gives its two disjointness axioms no IRI. They're `disjoint-abstracts` and `disjoint-elements` here.
- **Tool identifiers.** `bacm:uuid` is the identifier of each term in OMG's own model. On 16 shortcuts, `bacm:shortcut` is the path that the shortcut stands for, written with OMG's prefixes, such as `bacm_cap:`. OMG's file doesn't declare `shortcut` as a property.
- **Changed from 1.0.** The namespace IRIs, most property names and some classes differ from BACM 1.1. For example, `TheBusiness`, `Resource`, `Triggers` and `Impacts0` are gone, and `Directive`, `Staffs` and `Uses0` are new. OMG gives no mapping between the two.
- **Identifiers only.** The namespace IRIs, such as `https://www.omg.org/spec/BACM/Capability/`, don't lead to a page.

# Source and copyright

The terms, definitions and usage notes are OMG's, from the [Business Architecture Core Metamodel 1.1](https://www.omg.org/spec/BACM/1.1/About-BACM), Turtle file dtc/24-12-11. Copyright © Object Management Group, Inc. and the contributors that the specification names. For 1.0 those were Business Architecture Guild, Mega International, VDMBee, Thematix Partners, BPM.com, Tactical Strategy Group, Inc, Capsifi USA, Model Driven Solutions and Agile Enterprise Design. They're used under the terms on page ii of the [specification](https://www.omg.org/spec/BACM/1.1/PDF), not the context pack's MIT licence.

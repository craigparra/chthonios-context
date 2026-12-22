---
okf_version: "0.3"
type: Reference
title: "BACM-VDML: how work delivers value"
description: "OMG's Value Delivery Modeling Language 1.1 in chthonios, as an extension of BACM 1.1 - activities, capability methods, flows, value and value propositions, and the trace from software up to business strategy."
tags: [vdml, bacm, business-architecture, value, omg, vocabulary, namespace]
status: draft
sources:
  - id: vdml
    resource: https://www.omg.org/spec/VDML/1.1/About-VDML
    title: OMG, Value Delivery Modeling Language 1.1
  - id: bacm
    resource: ../bacm/index.md
    title: The bacm namespace
---

Part of the [chthonios context reference](../context/index.md). The ingested Turtle is [`index.ttl`](index.ttl).

VDML describes how work delivers value: who does which activity, what passes between activities, what each one adds, and how satisfied the customer is with the result. [BACM](../bacm/index.md) describes what a business does and why. Its value streams and strategies have no class in VDML, and VDML's measured value has none in BACM. Here the two are joined, so that a piece of software can be traced to the strategy it serves.

# From software to strategy

```text
service, system or flow
  ^ executedBy
Activity or CapabilityMethod
  |-- capability:  Capability > supports > ValueStreamStage < ValueStream
  |-- work:        implements_1 > ValueStreamStage or ValueStream
  `-- value:       OutputPort > ValueAdd > ValuePropositionComponent < ValueProposition < produces_1 < ValueStream
strategy
  Means > baseline_4 > Capability, CapabilityMethod, Activity
  Means > expects_0 > Ends > baseline_1 > ValueProposition, ValuePropositionComponent, ValueStream
```

`executedBy` says what carries out an activity or a method. It may point at any resource, such as an [`eai`](../eai/index.md) `Service`. To see what a service is for, look for the activities whose `executedBy` points at it. This activity needs the capability "loan approval", and a service carries it out:

```yaml
apiVersion: bacm-vdml.chthonios.org/v1
kind: Activity
metadata:
  name: approve-loan
  namespace: acme
spec:
  bacm:
    BACMElement_name: Approve a loan
    BACMElement_description: Decides whether a member may borrow an item.
  bacm-vdml:
    executedBy: { namespace: acme, apiVersion: eai.chthonios.org/v1, kind: Service, name: loan-approval }
    Activity_capabilityRequirement: { namespace: acme, apiVersion: bacm-vdml.chthonios.org/v1, kind: CapabilityDefinition, name: loan-approval }
    PortContainer_containedPort: { namespace: acme, apiVersion: bacm-vdml.chthonios.org/v1, kind: OutputPort, name: loan-decision }
```

BACM's joins, such as `supports` and `implements_1`, are [resources of their own](../bacm/index.md#relating-two-things). VDML's are properties.

**Amounts.** A value, a weight or a duration is a `MeasuredCharacteristic`, which points at a `Measurement` in [`bacm-smm`](../bacm-smm/index.md). OMG keeps the number itself in another standard, SMM, which isn't loaded. Put it in the measurement's `rdf.value`, and the number with its unit in `rdfs.label`:

```yaml
apiVersion: bacm-smm.chthonios.org/v1
kind: Measurement
metadata:
  name: decision-time-1
  namespace: acme
spec:
  rdfs:
    label: 2 minutes
  rdf:
    value: 2
```

Nothing adds values up. `ValueElement_aggregatedFrom` and `ValueElement_aggregatedTo` record which values make up which.

# How VDML joins BACM

A VDML kind in this table is a kind of the BACM one, so BACM's properties and relationships accept it. The matches are the context pack's judgement, not OMG's.

| VDML | Is a kind of |
|---|---|
| `Capability` | [`bacm-cap`](../bacm-cap/index.md) `Capability` |
| `CapabilityOffer` | `bacm-cap` `CapabilityImplementation` |
| `CapabilityMethod` | `bacm-cap` `CapabilityBehavior`, and [`bacm-prc`](../bacm-prc/index.md) `Process` |
| `Activity` | `bacm-prc` `Activity` |
| `OrgUnit` | [`bacm-org`](../bacm-org/index.md) `OrgUnit` |
| `Actor` | `bacm-org` `Performer` |
| `BusinessItem` | `bacm-cap` `AbstractBusinessObject` |
| `ValueProposition` | [`bacm-cus`](../bacm-cus/index.md) `ValueProposition` |
| `ValuePropositionComponent` | `bacm-cus` `ValueItem` |
| `MeasurableElement` | `bacm` `BusinessElement` |
| `VdmlElement` | `bacm` `BACMElement` |

- **It works one way.** BACM accepts a VDML `Activity`, but a VDML property doesn't accept a plain BACM one. When a thing needs VDML detail, create it as the VDML kind.
- **`Role`.** BACM's `Role` is a relationship between a performer and a capability or process. VDML's is a thing that someone is assigned to. They aren't related.
- **`Performer`.** VDML's `Performer` is a role in a capability method. BACM's is whoever fills one.
- **`Collaboration`.** It covers both organisations and methods. BACM allows nothing to be both a thing and an action, so the match is made lower down, on `OrgUnit` and `CapabilityMethod`.
- **`ValueAdd`.** It is what one activity contributes, before a customer values it. BACM has no such class.

# Where it fits

Use [`bacm-cus`](../bacm-cus/index.md) for value streams and customers, and [`bacm-sgy`](../bacm-sgy/index.md) for strategy. Use [`prov`](../prov/index.md) for what actually happened, because an `Activity` here is planned or typical work and not one occasion.

# What's deployed

| | | Query |
|---|---|---|
| **Kinds** (65, `bacm-vdml.chthonios.org/v1`) | Listed below | [list](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20bacm-vdml-chthonios-org-v1%25&offset=0&limit=25) |
| **Properties** (203) | Listed below, and `executedBy` | [ObjectProperty](../../namespaces/bacm-vdml/ObjectProperty?apiVersion=owl.chthonios.org/v1&offset=0&limit=25), [DatatypeProperty](../../namespaces/bacm-vdml/DatatypeProperty?apiVersion=owl.chthonios.org/v1&offset=0&limit=25) |
| **Statements** (2086) | One for each triple | [list](../../namespaces/bacm-vdml/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) |

Every query needs `apiVersion`, because kind names repeat across vocabularies. To get the next page, raise `offset` by `limit`.

| Group | Kinds |
|---|---|
| Models and contexts | `ValueDeliveryModel`, `AnalysisContext`, `Scenario`, `DelegationContext` |
| Core | `VdmlElement`, `Attribute`, `Annotation`, `MeasurableElement`, `MeasuredCharacteristic`, `Expression`, `Operand` |
| Taking part | `Participant`, `Actor`, `Person`, `Collaboration`, `Role`, `CalendarService`, `Assignment`, `BusinessNetwork`, `Party`, `Community`, `Member`, `OrgUnit`, `Position` |
| Capabilities | `Capability`, `CapabilityDefinition`, `CapabilityCategory`, `CapabilityLibrary`, `CapabilityDependency`, `CapabilityOffer`, `ReleaseControl`, `CapabilityMethod`, `Performer` |
| Work and flows | `Activity`, `PortContainer`, `Port`, `InputPort`, `OutputPort`, `PortDelegation`, `InputDelegation`, `OutputDelegation`, `DeliverableFlow`, `ResourceUse`, `BusinessItem`, `Store`, `Pool` |
| Value | `ValueElement`, `ValueAdd`, `ValueProposition`, `ValuePropositionComponent` |
| Shared definitions | `BusinessItemLibrary`, `BusinessItemLibraryElement`, `BusinessItemDefinition`, `BusinessItemCategory`, `PracticeLibrary`, `PracticeDefinition`, `PracticeCategory`, `ValueLibrary`, `ValueDefinition`, `ValueCategory`, `RoleLibrary`, `RoleDefinition`, `RoleCategory` |
| Stand-ins for SMM | `Characteristic`, `Observation` |

Each property's name starts with the class that has it, as in `Activity_duration`. A kind also takes the properties of its parents: an `Activity` has `PortContainer_containedPort`.

| Class | Its properties |
|---|---|
| `Activity` | `appliedCapabilityOffer`, `capabilityRequirement`, `delegationContext`, `duration`, `implementedPractice`, `performingRole`, `recurrenceInterval`, `resourceUse` |
| `Actor` | `scenario` |
| `AnalysisContext` | `contextBasedAssignment`, `contextObservation`, `contextStore`, `delegationContext` |
| `Annotation` | `text` |
| `Assignment` | `assignedRole`, `participant`, `roleResource` |
| `Attribute` | `tag`, `value` |
| `BusinessItem` | `definition`, `flow`, `isFungible`, `isShareable`, `method`, `store` |
| `BusinessItemCategory` | `categoryItem`, `childCategory`, `parentCategory` |
| `BusinessItemDefinition` | `capabilityDependency`, `category`, `isFungible`, `isShareable`, `practiceDefinition`, `supportedCapability` |
| `BusinessItemLibrary` | `businessItemLibraryElement` |
| `BusinessItemLibraryElement` | `characteristicDefinition` |
| `BusinessNetwork` | `party` |
| `Capability` | `characteristicDefinition`, `childCapability`, `parentCapability` |
| `CapabilityDefinition` | `capabilityResourceDefinition`, `input`, `output`, `practiceDefinition` |
| `CapabilityDependency` | `deliverableDefinition`, `isForExternalTarget`, `isFromExternalSource`, `isTangible`, `source`, `target` |
| `CapabilityLibrary` | `capability`, `capabilityDependency` |
| `CapabilityMethod` | `capability`, `implementedPractice`, `methodOwner`, `methodResource`, `performer`, `supportedCapability` |
| `CapabilityOffer` | `applyingActivity`, `capability`, `capabilityProvider`, `capabilityResource`, `heatIndex`, `location`, `method`, `releaseControl` |
| `Collaboration` | `activity`, `businessItem`, `collaborationRole`, `delegationContext`, `flow`, `internalPortDelegation`, `ownedAssignment`, `scenario` |
| `Community` | `member` |
| `DelegationContext` | `contextBasedPortDelegation`, `contextCollaboration`, `delegatedActivity`, `parentContext` |
| `DeliverableFlow` | `channel`, `deliverable`, `duration`, `isTangible`, `provider`, `recipient` |
| `Expression` | `body`, `operand` |
| `InputDelegation` | `source`, `target` |
| `InputPort` | `assignment`, `correlationExpression`, `delegatedInput`, `input`, `inputDefinition`, `inputDelegation`, `resourceUse` |
| `MeasurableElement` | `measuredCharacteristic` |
| `MeasuredCharacteristic` | `characteristicDefinition`, `measurement` |
| `Operand` | `alias`, `measuredCharacteristic` |
| `OrgUnit` | `capabilityOffer`, `location`, `ownedMethod`, `ownedStore`, `position` |
| `OutputDelegation` | `source`, `target` |
| `OutputPort` | `delegatedOutput`, `output`, `outputDefinition`, `outputDelegation`, `resourceUse`, `valueAdd` |
| `Participant` | `assignment`, `participantCalendar` |
| `Pool` | `poolCalendar`, `poolSize`, `position` |
| `Port` | `batchSize`, `condition`, `handler`, `isIntermediate`, `offset`, `planningPercentage` |
| `PortContainer` | `containedPort` |
| `Position` | `actorPool` |
| `PracticeCategory` | `categoryPractice`, `childCategory`, `parentCategory` |
| `PracticeDefinition` | `capability`, `category`, `resourceDefinition` |
| `PracticeLibrary` | `practiceCategory`, `practiceDefinition` |
| `ReleaseControl` | `scenario`, `strategy` |
| `ResourceUse` | `condition`, `deliverable`, `duration`, `inputDriven`, `isExclusive`, `planningPercentage`, `quantity`, `resource`, `resourceIsConsumed` |
| `Role` | `isLead`, `performedWork`, `port`, `providedProposition`, `receivedProposition`, `roleAssignment`, `roleDefinition` |
| `RoleCategory` | `categoryRole` |
| `RoleDefinition` | `category`, `characteristicDefinition` |
| `RoleLibrary` | `roleCategory`, `roleDefinition` |
| `Scenario` | `contextActor`, `contextCollaboration`, `heatThreshold`, `horizon`, `isCommon`, `releaseControl`, `type` |
| `Store` | `duration`, `inventoryLevel`, `resource`, `storeContext`, `storeOwner`, `supportedCapability` |
| `ValueCategory` | `categoryValue`, `childCategory`, `parentCategory` |
| `ValueDefinition` | `category`, `characteristicDefinition` |
| `ValueDeliveryModel` | `actor`, `businessItemLibrary`, `capabilityLibrary`, `collaboration`, `metricsModel`, `practiceLibrary`, `roleLibrary`, `scenario`, `valueLibrary` |
| `ValueElement` | `aggregatedFrom`, `aggregatedTo`, `benchmark`, `isAtomic`, `valueDefinition`, `valueMeasurement` |
| `ValueLibrary` | `valueCategory`, `valueDefinition` |
| `ValueProposition` | `component`, `overallSatisfaction`, `provider`, `recipient` |
| `ValuePropositionComponent` | `percentageWeight`, `satisfactionLevel` |
| `VdmlElement` | `annotation`, `attribute`, `represents` |

Notes:
- **Names.** Use `bacm:BACMElement_name` and `bacm:BACMElement_description`. VDML's own `name` and `description` would repeat them, so they're left out.
- **Constraints.** Each of VDML's 68 constraints is a `skos:scopeNote` on its class. Nothing enforces them, nor how many values a property allows.
- **Abstract classes.** VDML gives these no instances of their own: `AnalysisContext`, `BusinessItemLibraryElement`, `Capability`, `MeasurableElement`, `Participant`, `Port`, `PortContainer`, `PortDelegation`, `ValueElement`, `VdmlElement`. The kind schemas don't enforce that. In place of `Capability`, create a `CapabilityDefinition` or a `CapabilityCategory`.
- **Property names.** The class in front is the context pack's addition, because VDML gives several classes a property of the same name. A term's `dcterms:identifier` is its identifier in OMG's file.
- **Three spellings are corrected.** OMG's file has `capabilitylibrary`, `delegationtContext` and `parentCabability`.
- **OMG's file and its document differ** in seven other places. The file is normative, so these terms follow it:
  - A `ValueDeliveryModel` is a `VdmlElement`. The document says `AnalysisContext`.
  - A `Collaboration` is a `Participant` as well as a `PortContainer`. The document's table lists only the second, though its text describes both.
  - An `Activity` may have many delegation contexts. The document says one.
  - An `Attribute` has a `tag`. The document calls it `text`.
  - An `Annotation` has a `text`. The document calls it `tag`.
  - A `RoleCategory` has no parent category, which the document gives it.
  - A `RoleCategory` has no child category, which the document gives it.
- **Left out.** `integer`, an empty class that nothing uses, and the ends of associations that belong to no class.
- **Identifiers only.** The namespace `https://chthonios.org/ns/bacm-vdml#` doesn't lead to a page. It is the context pack's, because OMG publishes no RDF for VDML.

# Source and copyright

The classes, properties and constraints come from OMG's [Value Delivery Modeling Language 1.1](https://www.omg.org/spec/VDML/1.1/About-VDML), document formal/18-09-03 and file dtc/18-03-04. That specification is copyright © Agile Enterprise Design, Cordys Corporation B.V., CSC, Object Management Group and VDMbee. The definitions, the wording of the constraints, the matches to BACM, `executedBy`, `Characteristic` and `Observation` are the context pack's. This vocabulary is based on the specification and doesn't claim to conform to it.

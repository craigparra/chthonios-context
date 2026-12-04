---
okf_version: "0.3"
type: Reference
title: The prov namespace (PROV-O)
description: The W3C PROV Ontology in chthonios - entities, activities, agents and their qualified relationships - the kinds and properties deployed in the prov namespace, and how provenance attaches to resources and to Statements.
tags: [prov, provenance, activity, entity, agent, vocabulary, namespace, chthonios]
status: draft
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-12-04T00:00:00Z
sources:
  - id: prov-o
    resource: http://www.w3.org/TR/prov-o/
    title: "PROV-O: The PROV Ontology"
  - id: prov-ns
    resource: http://www.w3.org/ns/prov#
    title: PROV namespace
  - id: owl2-annotations
    resource: http://www.w3.org/TR/owl2-syntax/#Annotations
    title: "OWL 2 Structural Specification: Annotations"
---

Part of the [chthonios context reference](../context/index.md). The ingested Turtle is [`index.ttl`](index.ttl). Its current statements can be browsed as a graph in [`index.html`](index.html).

PROV-O describes provenance. **Entities** (things) are generated and used by **activities**, and **agents** are responsible for both:
- **Core relations:** `wasGeneratedBy`, `used`, `wasAssociatedWith`, `wasAttributedTo`, `wasDerivedFrom`, `actedOnBehalfOf`, `wasInformedBy`.
- **Times:** `startedAtTime`, `endedAtTime`, `generatedAtTime`, `invalidatedAtTime`.
- **Qualified forms:** `Usage`, `Generation`, `Association`, `Attribution`, `Derivation`, `Delegation`, ... Each one describes a single relationship in more detail, with a role, a plan or a time.

The source combines six documents: PROV-O, its inverse names, PROV-AQ (access and query), the Dublin Core mapping, the dictionary extension and PROV-LINKS.

# Where it fits

PROV is how the context base records where something came from, how it was made and who's responsible:
- on a resource: `prov.wasDerivedFrom`, `prov.wasAttributedTo`, `prov.generatedAtTime`;
- on a fact: a Statement about a Statement, whose predicate is a PROV property (see the [context index](../context/index.md#statements));
- as a process: an `Activity` that `used` some entities and whose outputs were `wasGeneratedBy` it.

[ORG](../org/index.md) change events and [DCAT](../dcat/index.md) dataset provenance build on it. For calendar and interval detail, combine it with [Time](../time/index.md).

# What's deployed

| Resources | Kind | Count | Query |
|---|---|---|---|
| Kinds in `prov.chthonios.org/v1` | `CustomResourceDefinition` | 50, for example `Entity`, `Activity`, `Agent`, `Person`, `Organization`, `SoftwareAgent`, `Plan`, `Collection`, `Bundle`, `Usage`, `Generation`, `Association`, `Dictionary` | [list](../../kinds/CustomResourceDefinition?w=name%20like%20prov-chthonios-org-v1%25&offset=0&limit=25) |
| Classes | `Class` (`owl.chthonios.org/v1`) | 50 | [list](../../namespaces/prov/Class?apiVersion=owl.chthonios.org/v1&offset=0&limit=25) |
| Properties | 94 `ObjectProperty`, 17 `AnnotationProperty`, 9 `DatatypeProperty` | 120 | [ObjectProperty](../../namespaces/prov/ObjectProperty?apiVersion=owl.chthonios.org/v1&offset=0&limit=25), [AnnotationProperty](../../namespaces/prov/AnnotationProperty?apiVersion=owl.chthonios.org/v1&offset=0&limit=25), [DatatypeProperty](../../namespaces/prov/DatatypeProperty?apiVersion=owl.chthonios.org/v1&offset=0&limit=25) |
| Ontologies | `Ontology` (`owl.chthonios.org/v1`): `prov`, `prov-o`, `prov-o-inverses`, `prov-aq`, `prov-dc`, `prov-dictionary`, `prov-links` | 7 | [list](../../namespaces/prov/Ontology?apiVersion=owl.chthonios.org/v1&offset=0&limit=25) |
| Statements | `Statement` (`context.chthonios.org/v1`), 12 of them about other statements | 1,493 | [list](../../namespaces/prov/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) |
| The graph view `index-html`, and the Statements describing it (not counted above) | `Document` (`bibo.chthonios.org/v1`), `Statement` | 1 + 15 | [index.html](index.html), [get](../../namespaces/prov/Document/index-html?apiVersion=bibo.chthonios.org/v1), [statements](../../kinds/Statement?apiVersion=context.chthonios.org/v1&w=subject%20=%20bibo.chthonios.org/v1/prov/Document/index-html) |

Each query link lists with `apiVersion` (required: kind names repeat across vocabularies) and pages with `offset` and `limit`. Raise `offset` by `limit` for the next page.

Notes:
- **Inverse properties** (`generated`, `hadDelegate`, `generalizationOf`, ...) declare only `owl:inverseOf`. Their domain makes them `ObjectProperty`.
- **Class expressions** such as the domain of `wasInfluencedBy` (`Activity`, `Agent` or `Entity`) are held embedded.
- **Renamed properties.** `activity`, `agent`, `entity` and `dictionary` share names with classes apart from case. So they're the resources `activity-2`, `agent-2`, `entity-2` and `dictionary-2`. In a `spec`, the keys are unchanged: `prov: { agent: ... }`.
- **Axiom annotations.** PROV annotates 8 of its own triples, explaining for example why `wasRevisionOf` is a sub-property of `wasDerivedFrom`. Each annotation is a Statement whose subject is the annotated Statement, such as `wasRevisionOf-rdfs-subPropertyOf-prov-wasDerivedFrom-rdfs-comment`.
- **Values kept only as statements.** Four ontology headers use PROV properties whose domain is `prov:Entity`. Kind `Ontology` can't hold them, so those 8 values exist only as Statements.
- **Shared names.** `Agent`, `Person`, `Organization`, `Collection`, `Location` and `Role` are kind names in other vocabularies too, so always give `apiVersion: prov.chthonios.org/v1`.

To see the axiom annotations:

```text
GET /iac/kinds/Statement?apiVersion=context.chthonios.org/v1&w=subject = context.chthonios.org/v1/prov/Statement/wasRevisionOf-rdfs-subPropertyOf-prov-wasDerivedFrom
```

# Using it

```yaml
apiVersion: prov.chthonios.org/v1
kind: Activity
metadata:
  name: build-42
  namespace: acme
spec:
  prov:
    used: { namespace: acme, apiVersion: prov.chthonios.org/v1, kind: Entity, name: source-tree }
    wasAssociatedWith: { namespace: acme, apiVersion: prov.chthonios.org/v1, kind: SoftwareAgent, name: ci }
    startedAtTime: { value: "2026-12-04T10:00:00Z", datatype: xsd:dateTime }
```

The schemas reject `used` pointing at an `Agent`, and `startedAtTime` on an `Entity`.

# Citations

[1] [PROV-O: The PROV Ontology](http://www.w3.org/TR/prov-o/)
[2] [PROV namespace](http://www.w3.org/ns/prov#)
[3] [OWL 2 Structural Specification: Annotations](http://www.w3.org/TR/owl2-syntax/#Annotations)

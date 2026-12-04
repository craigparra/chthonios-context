---
okf_version: "0.3"
type: Reference
title: The skos namespace (SKOS) and SKOS-XL
description: SKOS and SKOS-XL in chthonios - concepts, concept schemes, collections and labels for taxonomies, thesauri and controlled vocabularies - the kinds deployed in the skos and skosxl namespaces, and how to build your own concept schemes with them.
tags: [skos, skosxl, taxonomy, thesaurus, concept, vocabulary, namespace, chthonios]
status: draft
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-12-04T00:00:00Z
sources:
  - id: skos-ns
    resource: http://www.w3.org/2004/02/skos/core#
    title: SKOS Vocabulary
  - id: skosxl-ns
    resource: http://www.w3.org/2008/05/skos-xl#
    title: SKOS XL Vocabulary
  - id: skos-reference
    resource: http://www.w3.org/TR/skos-reference/
    title: SKOS Simple Knowledge Organization System Reference
---

Part of the [chthonios context reference](../context/index.md). The ingested Turtle is [`index.ttl`](index.ttl). Its current statements can be browsed as a graph in [`index.html`](index.html).

SKOS describes concept schemes: thesauri, taxonomies, classification schemes and subject heading lists. A `skos:Concept` has:
- labels: `prefLabel`, `altLabel`, `hiddenLabel`;
- notes: `definition`, `scopeNote`, `example`, `historyNote`, ...;
- a code: `notation`;
- links to other concepts: `broader`, `narrower` and `related` within a scheme, and `exactMatch`, `closeMatch`, `broadMatch`, `narrowMatch` and `relatedMatch` across schemes.

[SKOS-XL](../skosxl/index.md) makes labels resources of their own (`skosxl:Label`).

# Where it fits

SKOS is how controlled lists are modelled in the context base: departments, product categories, risk levels, document classifications, glossaries. Several reference namespaces are built on it:
- [`bcp14`](../bcp14/index.md) holds the requirement keywords (`MUST`, `SHOULD`, ...) as a concept scheme.
- [`rfc`](../rfc/index.md) holds its publication streams, categories and maturity levels as concept schemes.
- [`dcat`](../dcat/index.md) uses SKOS for themes, and [`org`](../org/index.md) for classifications.

Use SKOS when the items are terms people classify things by. Use a class and a kind when the items are things with properties of their own.

# What's deployed

| Namespace | API group | Kinds | Typed terms | Statements |
|---|---|---|---|---|
| `skos` | `skos.chthonios.org/v1` | `Concept`, `ConceptScheme`, `Collection`, `OrderedCollection` | 4 classes, 28 properties, the ontology `core` | 246 |
| [`skosxl`](../skosxl/index.md) | `skosxl.chthonios.org/v1` | `Label` | 1 class, 5 properties, the ontology `skos-xl` | 57 |

The `skos` namespace itself holds:

| Resources | Kind | Count | Query |
|---|---|---|---|
| Kinds in `skos.chthonios.org/v1` | `CustomResourceDefinition` | 4 | [list](../../kinds/CustomResourceDefinition?w=name%20like%20skos-chthonios-org-v1%25&offset=0&limit=25) |
| Classes | `Class` (`owl.chthonios.org/v1`) | 4 | [list](../../namespaces/skos/Class?apiVersion=owl.chthonios.org/v1&offset=0&limit=25) |
| Properties | 11 `ObjectProperty`, 10 `AnnotationProperty`, 4 `SymmetricProperty`, 2 `TransitiveProperty`, 1 `DatatypeProperty` | 28 | [ObjectProperty](../../namespaces/skos/ObjectProperty?apiVersion=owl.chthonios.org/v1&offset=0&limit=25), [AnnotationProperty](../../namespaces/skos/AnnotationProperty?apiVersion=owl.chthonios.org/v1&offset=0&limit=25), [SymmetricProperty](../../namespaces/skos/SymmetricProperty?apiVersion=owl.chthonios.org/v1&offset=0&limit=25), [TransitiveProperty](../../namespaces/skos/TransitiveProperty?apiVersion=owl.chthonios.org/v1&offset=0&limit=25), [DatatypeProperty](../../namespaces/skos/DatatypeProperty?apiVersion=owl.chthonios.org/v1&offset=0&limit=25) |
| The ontology `core` | `Ontology` (`owl.chthonios.org/v1`) | 1 | [get](../../namespaces/skos/Ontology/core?apiVersion=owl.chthonios.org/v1) |
| Statements | `Statement` (`context.chthonios.org/v1`) | 246 | [list](../../namespaces/skos/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) |
| The graph view `index-html`, and the Statements describing it (not counted above) | `Document` (`bibo.chthonios.org/v1`), `Statement` | 1 + 9 | [index.html](index.html), [get](../../namespaces/skos/Document/index-html?apiVersion=bibo.chthonios.org/v1), [statements](../../kinds/Statement?apiVersion=context.chthonios.org/v1&w=subject%20=%20bibo.chthonios.org/v1/skos/Document/index-html) |

Each query link lists with `apiVersion` (required: kind names repeat across vocabularies) and pages with `offset` and `limit`. Raise `offset` by `limit` for the next page.

The classes are kind `Class` in `owl.chthonios.org/v1`. The SKOS properties are 11 `ObjectProperty`, 10 `AnnotationProperty` (the label and note properties), 4 `SymmetricProperty` (`related`, `exactMatch`, `closeMatch`, `relatedMatch`), 2 `TransitiveProperty` (`broaderTransitive`, `narrowerTransitive`) and 1 `DatatypeProperty` (`notation`).

What the schemas check:
- `prefLabel`, `altLabel` and `hiddenLabel` are sub-properties of `rdfs:label`, so they take literals only.
- `broader`, `narrower`, `related` and the `*Match` properties are sub-properties of `skos:semanticRelation`, so they need a `Concept` at both ends.
- `inScheme` must point at a `ConceptScheme`.
- `notation` takes a literal.
- `skos:member` has an anonymous union range (`Concept` or `Collection`), held embedded, so it accepts any reference.

`Collection` is a kind name in other vocabularies too, so always give `apiVersion: skos.chthonios.org/v1`.

# Using it

```yaml
---
apiVersion: skos.chthonios.org/v1
kind: ConceptScheme
metadata:
  name: departments
  namespace: acme
spec:
  skos:
    prefLabel: { value: Departments, language: en }
    hasTopConcept: { namespace: acme, apiVersion: skos.chthonios.org/v1, kind: Concept, name: finance }
---
apiVersion: skos.chthonios.org/v1
kind: Concept
metadata:
  name: sales
  namespace: acme
spec:
  skos:
    prefLabel: { value: Sales, language: en }
    notation: SAL
    broader: { namespace: acme, apiVersion: skos.chthonios.org/v1, kind: Concept, name: finance }
    inScheme: { namespace: acme, apiVersion: skos.chthonios.org/v1, kind: ConceptScheme, name: departments }
```

Other resources point at a concept with `dcterms.subject`, `dcat.theme` or a property of your own.

# Citations

[1] [SKOS Vocabulary](http://www.w3.org/2004/02/skos/core#)
[2] [SKOS XL Vocabulary](http://www.w3.org/2008/05/skos-xl#)
[3] [SKOS Simple Knowledge Organization System Reference](http://www.w3.org/TR/skos-reference/)

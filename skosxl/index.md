---
okf_version: "0.3"
type: Reference
title: The skosxl namespace (SKOS eXtension for Labels)
description: SKOS-XL in chthonios - labels as resources of their own, kind Label - held in the skosxl namespace alongside SKOS.
tags: [skos, skosxl, label, vocabulary, namespace, chthonios]
status: draft
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-12-04T00:00:00Z
sources:
  - id: skosxl-ns
    resource: http://www.w3.org/2008/05/skos-xl#
    title: SKOS XL Vocabulary
  - id: skos-index
    resource: ../skos/index.md
    title: The skos namespace (SKOS) and SKOS-XL
---

Part of the [chthonios context reference](../context/index.md). The ingested Turtle is [`index.ttl`](index.ttl). Its current statements can be browsed as a graph in [`index.html`](index.html).

SKOS-XL (`http://www.w3.org/2008/05/skos-xl#`) makes a label a resource, so the label itself can be described: who coined it, when it was in use, how it relates to other labels. A `skosxl:Label` has exactly one `literalForm`, and a concept points at it with `skosxl:prefLabel`, `altLabel` or `hiddenLabel` instead of the plain SKOS literal properties.

# Where it fits

Use plain [SKOS](../skos/index.md) labels unless you need to say something about a label, such as an acronym linked to its expansion with `labelRelation`, or a deprecated term with its own history.

# What's deployed

| Resources | Kind | Count | Query |
|---|---|---|---|
| Kinds in `skosxl.chthonios.org/v1` | `CustomResourceDefinition` | 1: `Label` | [list](../../kinds/CustomResourceDefinition?w=name%20like%20skosxl-chthonios-org-v1%25&offset=0&limit=25) |
| Classes | `Class` (`owl.chthonios.org/v1`) | 1 | [list](../../namespaces/skosxl/Class?apiVersion=owl.chthonios.org/v1&offset=0&limit=25) |
| Properties | 3 `ObjectProperty`, 1 `SymmetricProperty` (`labelRelation`), 1 `DatatypeProperty` (`literalForm`) | 5 | [DatatypeProperty](../../namespaces/skosxl/DatatypeProperty?apiVersion=owl.chthonios.org/v1&offset=0&limit=25), [ObjectProperty](../../namespaces/skosxl/ObjectProperty?apiVersion=owl.chthonios.org/v1&offset=0&limit=25), [SymmetricProperty](../../namespaces/skosxl/SymmetricProperty?apiVersion=owl.chthonios.org/v1&offset=0&limit=25) |
| The ontology `skos-xl` | `Ontology` (`owl.chthonios.org/v1`) | 1 | [get](../../namespaces/skosxl/Ontology/skos-xl?apiVersion=owl.chthonios.org/v1) |
| Statements | `Statement` (`context.chthonios.org/v1`) | 57 | [list](../../namespaces/skosxl/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) |
| The graph view `index-html`, and the Statements describing it (not counted above) | `Document` (`bibo.chthonios.org/v1`), `Statement` | 1 + 9 | [index.html](index.html), [get](../../namespaces/skosxl/Document/index-html?apiVersion=bibo.chthonios.org/v1), [statements](../../kinds/Statement?apiVersion=context.chthonios.org/v1&w=subject%20=%20bibo.chthonios.org/v1/skosxl/Document/index-html) |

Each query link lists with `apiVersion` (required: kind names repeat across vocabularies) and pages with `offset` and `limit`. Raise `offset` by `limit` for the next page.

`skosxl:Label`'s "exactly one `literalForm`" is an anonymous `owl:Restriction`, held embedded in its `rdfs:subClassOf`. `Label` is also a kind in [`vcard`](../vcard/index.md), so always give `apiVersion: skosxl.chthonios.org/v1`.

```yaml
apiVersion: skosxl.chthonios.org/v1
kind: Label
metadata:
  name: label-crm
  namespace: acme
spec:
  skosxl:
    literalForm: { value: CRM, language: en }
```

# Citations

[1] [SKOS XL Vocabulary](http://www.w3.org/2008/05/skos-xl#)

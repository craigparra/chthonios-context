---
okf_version: "0.3"
type: Reference
title: The vann namespace (vocabulary annotations)
description: VANN in chthonios - six annotation properties for describing vocabularies, such as preferred prefix, usage notes and examples - held in the vann namespace and usable on any resource.
tags: [vann, annotation, vocabulary, namespace, chthonios]
status: draft
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-12-04T00:00:00Z
sources:
  - id: vann-ns
    resource: http://purl.org/vocab/vann/
    title: "VANN: A vocabulary for annotating vocabulary descriptions"
---

Part of the [chthonios context reference](../context/index.md). The ingested Turtle is [`index.ttl`](index.ttl). Its current statements can be browsed as a graph in [`index.html`](index.html).

VANN annotates vocabulary descriptions. It has 6 annotation properties:
- `preferredNamespacePrefix` and `preferredNamespaceUri`;
- `example`, `usageNote` and `changes`, which are sub-properties of `rdfs:seeAlso`;
- `termGroup`.

# Where it fits

Use VANN on the ontology header of a vocabulary you define in your own namespace, to record its preferred prefix and IRI, and on its terms to point at examples and usage notes. The properties have no domain, so every kind accepts the `vann` group.

# What's deployed

| Resources | Kind | Count | Query |
|---|---|---|---|
| Kinds | none | 0 | none |
| Properties | `AnnotationProperty` (`owl.chthonios.org/v1`) | 6 | [list](../../namespaces/vann/AnnotationProperty?apiVersion=owl.chthonios.org/v1&offset=0&limit=25) |
| The ontology `vann` | `Ontology` (`owl.chthonios.org/v1`) | 1 | [get](../../namespaces/vann/Ontology/vann?apiVersion=owl.chthonios.org/v1) |
| Statements | `Statement` (`context.chthonios.org/v1`) | 38 | [list](../../namespaces/vann/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) |
| The graph view `index-html`, and the Statements describing it (not counted above) | `Document` (`bibo.chthonios.org/v1`), `Statement` | 1 + 9 | [index.html](index.html), [get](../../namespaces/vann/Document/index-html?apiVersion=bibo.chthonios.org/v1), [statements](../../kinds/Statement?apiVersion=context.chthonios.org/v1&w=subject%20=%20bibo.chthonios.org/v1/vann/Document/index-html) |

Each query link lists with `apiVersion` (required: kind names repeat across vocabularies) and pages with `offset` and `limit`. Raise `offset` by `limit` for the next page.

The source also describes its author, its RDF document and its licence. They have no prefix and no namespace to hold them, so those triples aren't loaded.

```yaml
apiVersion: owl.chthonios.org/v1
kind: Ontology
metadata:
  name: acme-model
  namespace: acme
spec:
  vann:
    preferredNamespacePrefix: acme
    preferredNamespaceUri: https://example.org/acme#
```

# Citations

[1] [VANN: A vocabulary for annotating vocabulary descriptions](http://purl.org/vocab/vann/)

---
okf_version: "0.3"
type: Reference
title: The vann namespace (VANN, vocabulary annotations)
description: How chthonios holds VANN, the small vocabulary for annotating vocabulary descriptions with preferred prefixes, usage notes, examples and change notes.
tags: [vann, annotation, vocabulary, namespace, chthonios]
status: draft
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-12-04T00:00:00Z
verified:
  - by: claude-code/claude-opus-5-5
    at: 2026-12-04T00:00:00Z
sources:
  - id: vann-ns
    resource: http://purl.org/vocab/vann/
    title: "VANN: A vocabulary for annotating vocabulary descriptions"
---

VANN annotates vocabulary descriptions. It has 6 annotation properties:
- `preferredNamespacePrefix` and `preferredNamespaceUri`
- `example`, `usageNote` and `changes`, which are sub-properties of `rdfs:seeAlso`
- `termGroup`

The source, `vann/index.ttl`, is `org/vocab/vann.ttl`, unchanged: 49 triples, no blank nodes. On 2026-12-04 everything validated (`tools/validate.py`) and was applied to the local chthonios service through the Bruno collection.

| File | Contents |
|---|---|
| `CustomResourceDefinitions.yaml`, `ref-schemas.yaml` | Empty: VANN defines no classes |
| `properties.yaml` | The 6 properties, kind `AnnotationProperty` in `owl.chthonios.org/v1` |
| `instances.yaml` | The ontology `vann:vann`, kind `Ontology` |
| `statements.yaml` | 38 statements |

Every kind gained a closed `vann` group with all 6 properties, which have no domain. So any resource can carry, for example, `vann: { preferredNamespacePrefix: foaf }`.

# What isn't loaded

The file describes three resources that have no prefix: the author (`<http://iandavis.com/id/me>`, a `foaf:Person`), the RDF document, and its Creative Commons licence. Their 11 triples are skipped, because there's no namespace to hold them. The header's `dcterms:creator` keeps the author's IRI as a string, and `dcterms:replaces vann:vann-vocab-20040305` stays a CURIE string, because that term isn't defined.

The file declares DCMI Terms as both `dc:` and `dcterm:`. The canonical prefixes in `tools/prefixes.yaml` make both `dcterms:`.

# Citations

[1] [VANN: A vocabulary for annotating vocabulary descriptions](http://purl.org/vocab/vann/)

---
okf_version: "0.3"
type: Reference
title: The skosxl namespace (SKOS eXtension for Labels)
description: A pointer to skos/index.md, which describes SKOS and SKOS-XL in chthonios.
tags: [skosxl, skos, label, vocabulary, namespace, chthonios]
status: draft
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-12-04T00:00:00Z
sources:
  - id: skosxl-ns
    resource: http://www.w3.org/2008/05/skos-xl#
    title: SKOS XL Vocabulary
---

The `skosxl` namespace holds the SKOS eXtension for Labels (`http://www.w3.org/2008/05/skos-xl#`). It makes labels resources of their own: kind `Label` in `skosxl.chthonios.org/v1`, with `literalForm` and the label properties `prefLabel`, `altLabel`, `hiddenLabel` and `labelRelation`. It has 60 triples. `skosxl:Label` is a subclass of an anonymous `owl:Restriction` (exactly one `literalForm`), which is embedded in its `rdfs:subClassOf`.

SKOS and SKOS-XL were loaded together and are described together in `skos/index.md`, including how blank nodes are embedded.

# Citations

[1] [SKOS XL Vocabulary](http://www.w3.org/2008/05/skos-xl#)

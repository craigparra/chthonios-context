---
okf_version: "0.3"
type: Reference
title: The dcmitype namespace (DCMI Type Vocabulary)
description: A pointer to dcterms/index.md, which describes all four Dublin Core namespaces in chthonios.
tags: [dcmitype, dublin-core, vocabulary, namespace, chthonios]
status: draft
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-12-04T00:00:00Z
sources:
  - id: dcmitype
    resource: http://purl.org/dc/dcmitype/
    title: DCMI Type Vocabulary
---

The `dcmitype` namespace holds DCMI Type Vocabulary (`http://purl.org/dc/dcmitype/`).

The 12 DCMI types (`Collection`, `Dataset`, `Event`, `Image`, `InteractiveResource`, `MovingImage`, `PhysicalObject`, `Service`, `Software`, `Sound`, `StillImage`, `Text`) as kinds in `dcmitype.chthonios.org/v1`. 89 triples. `MovingImage` and `StillImage` are subclasses of `Image`.

The four Dublin Core namespaces (`dcam`, `dc`, `dcterms`, `dcmitype`) were loaded together. They're described together in `dcterms/index.md`: the files, the tool changes, the kinds, the value schemas and the apply order.

# Citations

[1] [DCMI Type Vocabulary](http://purl.org/dc/dcmitype/)

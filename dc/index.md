---
okf_version: "0.3"
type: Reference
title: The dc namespace (Dublin Core Metadata Element Set, Version 1.1)
description: A pointer to dcterms/index.md, which describes all four Dublin Core namespaces in chthonios.
tags: [dc, dublin-core, vocabulary, namespace, chthonios]
status: draft
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-12-04T00:00:00Z
sources:
  - id: dc
    resource: http://purl.org/dc/elements/1.1/
    title: Dublin Core Metadata Element Set, Version 1.1
---

The `dc` namespace holds Dublin Core Metadata Element Set, Version 1.1 (`http://purl.org/dc/elements/1.1/`).

The 15 original Dublin Core elements (`title`, `creator`, `subject`, `date`, ...) as `rdf.chthonios.org/v1` `Property` resources. 107 triples, no kinds. The ontology is named `elements-1_1`, because the IRI ends in a version segment. Each element has a `dcterms` sub-property with the same name. Prefer the `dcterms` one.

The four Dublin Core namespaces (`dcam`, `dc`, `dcterms`, `dcmitype`) were loaded together. They're described together in `dcterms/index.md`: the files, the tool changes, the kinds, the value schemas and the apply order.

# Citations

[1] [Dublin Core Metadata Element Set, Version 1.1](http://purl.org/dc/elements/1.1/)

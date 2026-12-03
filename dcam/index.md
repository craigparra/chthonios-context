---
okf_version: "0.3"
type: Reference
title: The dcam namespace (Metadata terms for vocabulary description)
description: A pointer to dcterms/index.md, which describes all four Dublin Core namespaces in chthonios.
tags: [dcam, dublin-core, vocabulary, namespace, chthonios]
status: draft
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-12-04T00:00:00Z
sources:
  - id: dcam
    resource: http://purl.org/dc/dcam/
    title: Metadata terms for vocabulary description
---

The `dcam` namespace holds Metadata terms for vocabulary description (`http://purl.org/dc/dcam/`).

The DCMI Abstract Model terms: the class `VocabularyEncodingScheme` (kind `VocabularyEncodingScheme` in `dcam.chthonios.org/v1`) and the properties `memberOf`, `domainIncludes` and `rangeIncludes`. 26 triples. The 9 schemes in `dcterms` (`DCMIType`, `DDC`, `LCSH`, ...) are instances of this kind, and every `dcmitype` class is `dcam:memberOf` `dcterms:DCMIType`.

The four Dublin Core namespaces (`dcam`, `dc`, `dcterms`, `dcmitype`) were loaded together. They're described together in `dcterms/index.md`: the files, the tool changes, the kinds, the value schemas and the apply order.

# Citations

[1] [Metadata terms for vocabulary description](http://purl.org/dc/dcam/)

---
okf_version: '0.3'
type: Reference
title: BABOK business analysis terminology
description: The six business analysis core concepts, requirement categories, acceptance
  criteria and traceability.
tags:
- babok
- terminology
- extraction
- namespace
status: draft
sources:
- id: babok-reference
  resource: https://www.iiba.org/career-resources/a-business-analysis-professionals-foundation-for-success/babok/glossary/
  title: IIBA, BABOK Guide v3 glossary
---

# BABOK business analysis terminology

This namespace is a chthonios selection of terms for extracting knowledge from business analysis documents. The identifiers and English definitions belong to the context pack. [Publisher reference](https://www.iiba.org/career-resources/a-business-analysis-professionals-foundation-for-success/babok/glossary/)

The scheme covers the six business analysis core concepts, requirement categories, acceptance criteria and traceability. Each term has kind `BusinessAnalysisTerm` in `babok.chthonios.org/v1`, a subclass of [SKOS Concept](../skos/index.md). Its `skos:inScheme` points to `babok:scheme`. Browse the [terms](../../namespaces/babok/BusinessAnalysisTerm?apiVersion=babok.chthonios.org/v1&offset=0&limit=25), the [Turtle vocabulary](index.ttl) or the [graph](index.html).

## Extracting knowledge

A workshop records “Until the last branch migrates, staff must be able to reconcile both ledgers.” Classify the passage under `transition-requirement`. Give the ledger requirement its own resource and retain the wording that makes the capability temporary. A permanent reconciliation feature would need separate evidence.

Use `need` for the problem motivating a change and `solution` for the proposed response. For a requirement about a system's behaviour, follow `functional-requirement` up to `solution-requirement` and then `requirement` through `skos:broader`.

Use `dcterms:subject` to link a document or passage to a concept. Keep the particular stakeholder, requirement or work product in the corpus namespace, where its identity and evidence can be recorded. Choose the scheme from the sense of the passage when labels such as “stakeholder” occur in several frameworks.

Part of the [chthonios context reference](../context/index.md).

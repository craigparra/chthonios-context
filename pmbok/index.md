---
okf_version: '0.3'
type: Reference
title: PMBOK project management terminology
description: Charters, deliverables, work packages, milestones, baselines, risks,
  issues and change requests.
tags:
- pmbok
- terminology
- extraction
- namespace
status: draft
sources:
- id: pmbok-reference
  resource: https://www.pmi.org/standards/lexicon
  title: Project Management Institute, PMI Lexicon of Project Management Terms
---

# PMBOK project management terminology

This namespace is a chthonios selection of terms for extracting knowledge from project records. The identifiers and English definitions belong to the context pack. [Publisher reference](https://www.pmi.org/standards/lexicon)

The scheme covers charters, deliverables, work packages, milestones, baselines, risks, issues and change requests. Each term has kind `ProjectManagementTerm` in `pmbok.chthonios.org/v1`, a subclass of [SKOS Concept](../skos/index.md). Its `skos:inScheme` points to `pmbok:scheme`. Browse the [terms](../../namespaces/pmbok/ProjectManagementTerm?apiVersion=pmbok.chthonios.org/v1&offset=0&limit=25), the [Turtle vocabulary](index.ttl) or the [graph](index.html).

The term selection uses the PMI Lexicon as a companion to the PMBOK® Guide, Eighth Edition. [PMBOK Guide](https://www.pmi.org/standards/pmbok)

## Extracting knowledge

A status report says “If the vendor misses the May slot, testing may slip.” Classify the passage under `risk`. A later report saying “The vendor missed the slot” supports an `issue` as of that report. Keep both dated sources so a reader can trace when the risk materialized.

A work breakdown structure (WBS) organizes scope. A `work-package` is a unit of that scope, a `deliverable` is an output, and a `milestone` marks an event. A planned cutover milestone alone supplies no evidence of a completed cutover.

Use `dcterms:subject` to link a document or passage to a concept. Keep the particular stakeholder, requirement or work product in the corpus namespace, where its identity and evidence can be recorded. Choose the scheme from the sense of the passage when labels such as “stakeholder” occur in several frameworks.

Part of the [chthonios context reference](../context/index.md).

---
okf_version: '0.3'
type: Reference
title: TOGAF architecture terminology
description: Architecture building blocks, views, stakeholder concerns and the roadmap
  from baseline to target.
tags:
- togaf
- terminology
- extraction
- namespace
status: draft
sources:
- id: togaf-reference
  resource: https://help.opengroup.org/hc/en-us/articles/32726995273362-Understanding-the-TOGAF-Standard
  title: The Open Group, TOGAF Standard, 10th Edition
---

# TOGAF architecture terminology

This namespace is a chthonios selection of terms for extracting knowledge from architecture descriptions. The identifiers and English definitions belong to the context pack. [Publisher reference](https://help.opengroup.org/hc/en-us/articles/32726995273362-Understanding-the-TOGAF-Standard)

The scheme covers architecture building blocks, views, stakeholder concerns and the roadmap from baseline to target. Each term has kind `ArchitectureTerm` in `togaf.chthonios.org/v1`, a subclass of [SKOS Concept](../skos/index.md). Its `skos:inScheme` points to `togaf:scheme`. Browse the [terms](../../namespaces/togaf/ArchitectureTerm?apiVersion=togaf.chthonios.org/v1&offset=0&limit=25), the [Turtle vocabulary](index.ttl) or the [graph](index.html).

## Extracting knowledge

A design review says “Today each warehouse maintains its own inventory database. By June all warehouses will use the shared inventory service.” The first sentence describes the `baseline-architecture` and the second the `target-architecture`. The date expresses intent. A later implementation record can establish whether the migration occurred.

A diagram prepared for the operations team can be an `architecture-view`. The conventions for producing such diagrams are an `architecture-viewpoint`. For building blocks, look for the capability specification (ABB) or its chosen implementation (SBB).

Use `dcterms:subject` to link a document or passage to a concept. Keep the particular stakeholder, requirement or work product in the corpus namespace, where its identity and evidence can be recorded. Choose the scheme from the sense of the passage when labels such as “stakeholder” occur in several frameworks.

Part of the [chthonios context reference](../context/index.md).

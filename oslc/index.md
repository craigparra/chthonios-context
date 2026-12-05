---
okf_version: "0.3"
type: Reference
title: The oslc namespace (OSLC Core (subset))
description: OSLC Core (subset) in chthonios. OSLC Core is the base of the OSLC (Open Services for Lifecycle Collaboration) specifications.
tags: [oslc, oslc, lifecycle, traceability, vocabulary, namespace, chthonios]
status: draft
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-12-05T00:00:00Z
sources:
  - id: vocab
    resource: https://docs.oasis-open-projects.org/oslc-op/core/v3.0/os/core-vocab.ttl
    title: OSLC Core Version 3.0, vocabulary
  - id: spec
    resource: https://docs.oasis-open-projects.org/oslc-op/core/v3.0/oslc-core.html
    title: OSLC Core Version 3.0
---

Part of the [chthonios context reference](../context/index.md). The ingested Turtle is [`index.ttl`](index.ttl). Its current statements can be browsed as a graph in [`index.html`](index.html).

OSLC Core is the base of the OSLC (Open Services for Lifecycle Collaboration) specifications. chthonios holds the part of it that describes artefacts rather than services: discussions and comments, short identifiers and titles, who last modified something, and the impact direction of link properties. Service discovery, dialogs, OAuth, previews and resource shapes aren't loaded.

The namespace IRI is `http://open-services.net/ns/core#`. The OASIS specification writes its prefix `oslc:`. chthonios names can't contain `_`, so here the prefix, namespace and API group are `oslc` (`oslc.chthonios.org/v1`). The IRIs are the same.

# Where it fits

It's the base of [`oslc-rm`](../oslc-rm/index.md), [`oslc-qm`](../oslc-qm/index.md), [`oslc-cm`](../oslc-cm/index.md) and [`oslc-config`](../oslc-config/index.md).

# What's deployed

| | | Query |
|---|---|---|
| **Kinds** (`oslc.chthonios.org/v1`) | `Discussion`, `Comment`, `ImpactType` | [list](../../kinds/CustomResourceDefinition?w=name%20like%20oslc-chthonios-org-v1%25&offset=0&limit=25) |
| **Properties** | `discussedBy`, `discussionAbout`, `partOfDiscussion`, `inReplyTo`, `comment` (resource `comment-2`), `shortId`, `shortTitle`, `modifiedBy`, `impactType` (resource `impactType-2`), `inverseLabel` | [list](../../namespaces/oslc/Property?apiVersion=rdf.chthonios.org/v1&offset=0&limit=25) |

Each query link lists with `apiVersion` (required: kind names repeat across vocabularies) and pages with `offset` and `limit`.

**Domains and ranges come from the resource shapes.** The OASIS vocabulary declares no domains or ranges; the specification's resource shapes (core-shapes.ttl, and the RM, QM, CM and Config shapes) say which properties each class has. [`index.ttl`](index.ttl) adds them as `schema:domainIncludes` and `schema:rangeIncludes` statements, so a property is accepted only on the kinds whose shapes list it. Those statements aren't in the OASIS vocabulary file; everything else is as published.

Notes:
- **Domains.** `shortTitle`, `shortId`, `discussedBy` and `modifiedBy` apply to the OSLC classes whose shapes list them (requirements, test artefacts, change requests, versions and configurations). `impactType` and `inverseLabel` describe link properties, so their domain is `rdf:Property`. `partOfDiscussion` belongs to a `Comment`.

# Citations

[1] [OSLC Core Version 3.0](https://docs.oasis-open-projects.org/oslc-op/core/v3.0/oslc-core.html)

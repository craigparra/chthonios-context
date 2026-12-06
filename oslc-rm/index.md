---
okf_version: "0.3"
type: Reference
title: The oslc-rm namespace (OSLC Requirements Management)
description: "OSLC Requirements Management in chthonios. Requirements, collections of requirements, and the trace links between them and the rest of the lifecycle: what a requirement elaborates, decomposes, specifies, satisfies or constrains, and what validates, implements, tracks or affects it."
tags: [oslc, oslc-rm, lifecycle, traceability, vocabulary, namespace, chthonios]
status: draft
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-12-05T00:00:00Z
sources:
  - id: vocab
    resource: https://docs.oasis-open-projects.org/oslc-op/rm/v2.1/os/requirements-management-vocab.ttl
    title: OSLC Requirements Management Version 2.1, vocabulary
  - id: spec
    resource: https://docs.oasis-open-projects.org/oslc-op/rm/v2.1/requirements-management-spec.html
    title: OSLC Requirements Management Version 2.1
---

Part of the [chthonios context reference](../context/index.md). The ingested Turtle is [`index.ttl`](index.ttl). Its current statements can be browsed as a graph in [`index.html`](index.html).

Requirements, collections of requirements, and the trace links between them and the rest of the lifecycle: what a requirement elaborates, decomposes, specifies, satisfies or constrains, and what validates, implements, tracks or affects it.

The namespace IRI is `http://open-services.net/ns/rm#`. The OASIS specification writes its prefix `oslc_rm:`. chthonios names can't contain `_`, so here the prefix, namespace and API group are `oslc-rm` (`oslc-rm.chthonios.org/v1`). The IRIs are the same.

# Where it fits

[`sdlc`](../sdlc/index.md) builds on it: business requirements, user stories, acceptance criteria, quality requirements and constraints are all `Requirement`s. Tests that validate requirements are in [`oslc-qm`](../oslc-qm/index.md).

# What's deployed

| | | Query |
|---|---|---|
| **Kinds** (`oslc-rm.chthonios.org/v1`) | `Requirement`, `RequirementCollection` | [list](../../kinds/CustomResourceDefinition?w=name%20like%20oslc-rm-chthonios-org-v1%25&offset=0&limit=25) |
| **Properties** | `elaborates`/`elaboratedBy`, `decomposes`/`decomposedBy`, `specifies`/`specifiedBy`, `satisfies`/`satisfiedBy`, `constrains`/`constrainedBy`, `validatedBy`, `implementedBy`, `trackedBy`, `affectedBy`, `uses` | [list](../../namespaces/oslc-rm/Property?apiVersion=rdf.chthonios.org/v1&offset=0&limit=25) |

Each query link lists with `apiVersion` (required: kind names repeat across vocabularies) and pages with `offset` and `limit`.

**Domains and ranges come from the resource shapes.** The OASIS vocabulary declares no domains or ranges; the specification's resource shapes (requirements-management-shapes.ttl) say which properties each class has. [`index.ttl`](index.ttl) adds them as `schema:domainIncludes` and `schema:rangeIncludes` statements, so a property is accepted only on the kinds whose shapes list it. Those statements aren't in the OASIS vocabulary file; everything else is as published.

Notes:
- **Direction.** Every link's domain is `Requirement` or `RequirementCollection`, so links are written from the requirement's side: a requirement is `satisfiedBy` an increment, and a constraint `constrains` what it applies to.

# Citations

[1] [OSLC Requirements Management Version 2.1](https://docs.oasis-open-projects.org/oslc-op/rm/v2.1/requirements-management-spec.html)

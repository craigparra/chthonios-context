---
okf_version: "0.3"
type: Reference
title: The oslc-cm namespace (OSLC Change Management)
description: "OSLC Change Management in chthonios. Change requests (tickets, issues, cards): defects, enhancements, tasks, review tasks and change notices, with their state, priority and severity, and their links to requirements, test cases, plan items and change sets."
tags: [oslc, oslc-cm, lifecycle, traceability, vocabulary, namespace, chthonios]
status: draft
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-12-05T00:00:00Z
sources:
  - id: vocab
    resource: https://docs.oasis-open-projects.org/oslc-op/cm/v3.0/os/change-mgt-vocab.ttl
    title: OSLC Change Management Version 3.0, vocabulary
  - id: spec
    resource: https://docs.oasis-open-projects.org/oslc-op/cm/v3.0/change-mgt-spec.html
    title: OSLC Change Management Version 3.0
---

Part of the [chthonios context reference](../context/index.md). The ingested Turtle is [`index.ttl`](index.ttl). Its current statements can be browsed as a graph in [`index.html`](index.html).

Change requests (tickets, issues, cards): defects, enhancements, tasks, review tasks and change notices, with their state, priority and severity, and their links to requirements, test cases, plan items and change sets.

The namespace IRI is `http://open-services.net/ns/cm#`. The OASIS specification writes its prefix `oslc_cm:`. chthonios names can't contain `_`, so here the prefix, namespace and API group are `oslc-cm` (`oslc-cm.chthonios.org/v1`). The IRIs are the same.

# Where it fits

A Jira, GitLab or Trello item is a `ChangeRequest` or one of its subclasses. [`sdlc`](../sdlc/index.md)'s `states` says which requirement or story a ticket version states.

# What's deployed

| | | Query |
|---|---|---|
| **Kinds** (`oslc-cm.chthonios.org/v1`) | `ChangeRequest`, `Defect`, `Enhancement`, `Task`, `ReviewTask`, `ChangeNotice`, `State`, `Priority`, `Severity` | [list](../../kinds/CustomResourceDefinition?w=name%20like%20oslc-cm-chthonios-org-v1%25&offset=0&limit=25) |
| **Properties** | `implementsRequirement`, `affectsRequirement`, `tracksRequirement`, `tracksChangeSet`, `affectedByDefect`, `affectsPlanItem`, `relatedChangeRequest`, `parent`, `authorizer`, `closeDate`, `state`, `priority`, `severity`, and the state flags `approved`, `closed`, `fixed`, `inProgress`, `reviewed`, `verified` | [list](../../namespaces/oslc-cm/Property?apiVersion=rdf.chthonios.org/v1&offset=0&limit=25) |

Each query link lists with `apiVersion` (required: kind names repeat across vocabularies) and pages with `offset` and `limit`.

**Domains and ranges come from the resource shapes.** The OASIS vocabulary declares no domains or ranges; the specification's resource shapes (change-mgt-shapes.ttl) say which properties each class has. [`index.ttl`](index.ttl) adds them as `schema:domainIncludes` and `schema:rangeIncludes` statements, so a property is accepted only on the kinds whose shapes list it. Those statements aren't in the OASIS vocabulary file; everything else is as published.

Notes:
- **Left out.** The terms OASIS marks archaic: the old links to test artefacts (`relatedTestCase` and the like; [`oslc-qm`](../oslc-qm/index.md) has its own) and `status` (replaced by `state`).
- **Renamed.** Several properties share a name with a class or value apart from case, so their resources are named `-2` (`state-2`, `priority-2`, `closed-2`). In a `spec`, the key is unchanged.

# Citations

[1] [OSLC Change Management Version 3.0](https://docs.oasis-open-projects.org/oslc-op/cm/v3.0/change-mgt-spec.html)

---
okf_version: "0.3"
type: Reference
title: The oslc-qm namespace (OSLC Quality Management)
description: OSLC Quality Management in chthonios. Test plans, test cases, test scripts, test runs (execution records) and their results, and their links to requirements and change requests.
tags: [oslc, oslc-qm, lifecycle, traceability, vocabulary, namespace, chthonios]
status: draft
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-12-05T00:00:00Z
sources:
  - id: vocab
    resource: https://docs.oasis-open-projects.org/oslc-op/qm/v2.1/os/quality-management-vocab.ttl
    title: OSLC Quality Management Version 2.1, vocabulary
  - id: spec
    resource: https://docs.oasis-open-projects.org/oslc-op/qm/v2.1/quality-management-spec.html
    title: OSLC Quality Management Version 2.1
---

Part of the [chthonios context reference](../context/index.md). The ingested Turtle is [`index.ttl`](index.ttl). Its current statements can be browsed as a graph in [`index.html`](index.html).

Test plans, test cases, test scripts, test runs (execution records) and their results, and their links to requirements and change requests.

The namespace IRI is `http://open-services.net/ns/qm#`. The OASIS specification writes its prefix `oslc_qm:`. chthonios names can't contain `_`, so here the prefix, namespace and API group are `oslc-qm` (`oslc-qm.chthonios.org/v1`). The IRIs are the same.

# Where it fits

[`sdlc`](../sdlc/index.md) adds step definitions (a kind of `TestScript`), the revision a result was made at, and the target a run belongs to.

# What's deployed

| | | Query |
|---|---|---|
| **Kinds** (`oslc-qm.chthonios.org/v1`) | `TestPlan`, `TestCase`, `TestScript`, `TestExecutionRecord`, `TestResult` | [list](../../kinds/CustomResourceDefinition?w=name%20like%20oslc-qm-chthonios-org-v1%25&offset=0&limit=25) |
| **Properties** | `validatesRequirement`, `validatesRequirementCollection`, `usesTestCase`, `usesTestScript`, `runsTestCase`, `executesTestScript`, `reportsOnTestCase`, `reportsOnTestPlan`, `producedByTestExecutionRecord`, `runsOnTestEnvironment`, `status`, `executionInstructions`, and the change-request links | [list](../../namespaces/oslc-qm/Property?apiVersion=rdf.chthonios.org/v1&offset=0&limit=25) |

Each query link lists with `apiVersion` (required: kind names repeat across vocabularies) and pages with `offset` and `limit`.

**Domains and ranges come from the resource shapes.** The OASIS vocabulary declares no domains or ranges; the specification's resource shapes (quality-management-shapes.ttl) say which properties each class has. [`index.ttl`](index.ttl) adds them as `schema:domainIncludes` and `schema:rangeIncludes` statements, so a property is accepted only on the kinds whose shapes list it. Those statements aren't in the OASIS vocabulary file; everything else is as published.

Notes:
- **Status is text.** `status` is a string. [`sdlc`](../sdlc/index.md)'s result scheme gives the values to use: `passed`, `failed`, `skipped`, `error`.

# Citations

[1] [OSLC Quality Management Version 2.1](https://docs.oasis-open-projects.org/oslc-op/qm/v2.1/quality-management-spec.html)

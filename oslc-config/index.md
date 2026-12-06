---
okf_version: "0.3"
type: Reference
title: The oslc-config namespace (OSLC Configuration Management)
description: "OSLC Configuration Management in chthonios. Versions of resources, and the sets of versions that make up a configuration: streams (changing), baselines (frozen), change sets, components and contributions."
tags: [oslc, oslc-config, lifecycle, traceability, vocabulary, namespace, chthonios]
status: draft
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-12-05T00:00:00Z
sources:
  - id: vocab
    resource: https://docs.oasis-open-projects.org/oslc-op/config/v1.0/os/config-vocab.ttl
    title: OSLC Configuration Management Version 1.0, vocabulary
  - id: spec
    resource: https://docs.oasis-open-projects.org/oslc-op/config/v1.0/oslc-config-mgt.html
    title: OSLC Configuration Management Version 1.0
---

Part of the [chthonios context reference](../context/index.md). The ingested Turtle is [`index.ttl`](index.ttl). Its current statements can be browsed as a graph in [`index.html`](index.html).

Versions of resources, and the sets of versions that make up a configuration: streams (changing), baselines (frozen), change sets, components and contributions.

The namespace IRI is `http://open-services.net/ns/config#`. The OASIS specification writes its prefix `oslc_config:`. chthonios names can't contain `_`, so here the prefix, namespace and API group are `oslc-config` (`oslc-config.chthonios.org/v1`). The IRIs are the same.

# Where it fits

[`sdlc`](../sdlc/index.md) makes every trace link between versions, so that drift can be found, and uses a `Baseline` for the versions an increment was built from.

# What's deployed

| | | Query |
|---|---|---|
| **Kinds** (`oslc-config.chthonios.org/v1`) | `VersionResource`, `Configuration`, `Stream`, `Baseline`, `ChangeSet`, `Component`, `Contribution`, `PersonalConfiguration`, `Selections`, `ChangeSetSelections`, `UnboundSelections`, `Removals`, `RemoveAll`, `Activity`, `ConfigurationSettings` | [list](../../kinds/CustomResourceDefinition?w=name%20like%20oslc-config-chthonios-org-v1%25&offset=0&limit=25) |
| **Properties** | `versionId`, `committed`, `committer`, `component`, `configurations`, `baselines`, `baselineOfStream`, `previousBaseline`, `streams`, `branch`, `selects`, `selections`, `contribution`, `contributionOrder`, `overrides`, `accepts`, `acceptedBy`, `release`, `progressMessage` | [list](../../namespaces/oslc-config/Property?apiVersion=rdf.chthonios.org/v1&offset=0&limit=25) |

Each query link lists with `apiVersion` (required: kind names repeat across vocabularies) and pages with `offset` and `limit`.

**Domains and ranges come from the resource shapes.** The OASIS vocabulary declares no domains or ranges; the specification's resource shapes (config-shapes.ttl) say which properties each class has. [`index.ttl`](index.ttl) adds them as `schema:domainIncludes` and `schema:rangeIncludes` statements, so a property is accepted only on the kinds whose shapes list it. Those statements aren't in the OASIS vocabulary file; everything else is as published.

Notes:
- **Versions.** A version of a tracked item is a `VersionResource` with `versionId`, `dcterms:isVersionOf` the item, and `prov:wasRevisionOf` the version before it.
- **Left out.** The archaic `derivedFrom` (use `prov:wasDerivedFrom`) and `mutable`, and `configurationSettings`, which is service discovery.

# Citations

[1] [OSLC Configuration Management Version 1.0](https://docs.oasis-open-projects.org/oslc-op/config/v1.0/oslc-config-mgt.html)

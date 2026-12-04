---
okf_version: "0.3"
type: Reference
title: The org namespace (Organization Ontology)
description: The W3C Organization Ontology in chthonios - organisations, units, sites, posts, roles, memberships and change events - the kinds deployed in the org namespace, and how it combines FOAF, vCard, Time and PROV to model organisational structure.
tags: [org, organization, membership, role, post, vocabulary, namespace, chthonios]
status: draft
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-12-04T00:00:00Z
sources:
  - id: vocab-org
    resource: https://www.w3.org/TR/vocab-org/
    title: The Organization Ontology
---

Part of the [chthonios context reference](../context/index.md). The ingested Turtle is [`index.ttl`](index.ttl).

The Organization Ontology describes organisations and their structure:
- **Organisations:** `Organization`, `FormalOrganization`, `OrganizationalUnit` and `OrganizationalCollaboration`, linked by `subOrganizationOf`, `hasUnit` and `unitOf`.
- **Places:** `Site`, where an organisation is based (`hasSite`, `siteAddress`).
- **Jobs and membership:** `Post` (a position), `Role`, and `Membership`, which links an agent, an organisation and a role, optionally over an interval. There are also `headOf`, `reportsTo` and `memberOf`.
- **Change:** `ChangeEvent`, such as a merger or a restructure, with `originalOrganization` and `resultingOrganization`.
- **Classification:** `classification`, pointing at a SKOS concept.

# Where it fits

ORG is the structure layer for organisations. It builds on vocabularies that are all loaded:
- [FOAF](../foaf/index.md): members and heads are `foaf:Agent`s.
- [vCard](../vcard/index.md): site addresses.
- [Time](../time/index.md): membership intervals.
- [PROV](../prov/index.md): change events are activities.
- [SKOS](../skos/index.md): classifications.

Use it for who works where, in what role, reporting to whom, and how the organisation changes over time.

# What's deployed

| Resources | Kind | Count |
|---|---|---|
| Kinds in `org.chthonios.org/v1` | `CustomResourceDefinition` | 9: `Organization`, `FormalOrganization`, `OrganizationalUnit`, `OrganizationalCollaboration`, `Site`, `Post`, `Role`, `Membership`, `ChangeEvent` |
| Classes | `Class` (`owl.chthonios.org/v1`) | 9 |
| Properties | 30 `ObjectProperty`, 2 `DatatypeProperty`, 1 `TransitiveProperty` (`transitiveSubOrganizationOf`), 1 `AnnotationProperty`, 1 `Property` | 35 |
| The role `Head` | `Role` (`org.chthonios.org/v1`) | 1 |
| The ontology `org` | `Ontology` (`owl.chthonios.org/v1`) | 1 |
| Statements | `Statement` (`context.chthonios.org/v1`) | 696 |

Notes:
- **Renamed properties.** `organization` and `role` share names with classes apart from case. So they're the resources `organization-2` and `role-2`. In a `spec`, the keys are unchanged: `org: { role: ... }`.
- **Shared names.** `Organization` and `Role` are kind names in other vocabularies too, and `Role` is also the built-in RBAC kind. Always give `apiVersion: org.chthonios.org/v1`.

# Using it

```yaml
apiVersion: org.chthonios.org/v1
kind: Membership
metadata:
  name: alice-at-acme
  namespace: acme
spec:
  org:
    member: { namespace: acme, apiVersion: foaf.chthonios.org/v1, kind: Person, name: alice }
    organization: { namespace: acme, apiVersion: org.chthonios.org/v1, kind: Organization, name: acme }
    role: { namespace: acme, apiVersion: org.chthonios.org/v1, kind: Role, name: engineer }
    memberDuring: { namespace: acme, apiVersion: time.chthonios.org/v1, kind: Interval, name: q1-2026 }
```

The schemas reject `org.memberOf` pointing at a `Role`.

# Citations

[1] [The Organization Ontology](https://www.w3.org/TR/vocab-org/)

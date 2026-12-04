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

Part of the [chthonios context reference](../context/index.md). The ingested Turtle is [`index.ttl`](index.ttl). Its current statements can be browsed as a graph in [`index.html`](index.html).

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

| Resources | Kind | Count | Query |
|---|---|---|---|
| Kinds in `org.chthonios.org/v1` | `CustomResourceDefinition` | 9: `Organization`, `FormalOrganization`, `OrganizationalUnit`, `OrganizationalCollaboration`, `Site`, `Post`, `Role`, `Membership`, `ChangeEvent` | [list](../../kinds/CustomResourceDefinition?w=name%20like%20org-chthonios-org-v1%25&offset=0&limit=25) |
| Classes | `Class` (`owl.chthonios.org/v1`) | 9 | [list](../../namespaces/org/Class?apiVersion=owl.chthonios.org/v1&offset=0&limit=25) |
| Properties | 30 `ObjectProperty`, 2 `DatatypeProperty`, 1 `TransitiveProperty` (`transitiveSubOrganizationOf`), 1 `AnnotationProperty`, 1 `Property` | 35 | [ObjectProperty](../../namespaces/org/ObjectProperty?apiVersion=owl.chthonios.org/v1&offset=0&limit=25), [TransitiveProperty](../../namespaces/org/TransitiveProperty?apiVersion=owl.chthonios.org/v1&offset=0&limit=25), [Property](../../namespaces/org/Property?apiVersion=rdf.chthonios.org/v1&offset=0&limit=25), [DatatypeProperty](../../namespaces/org/DatatypeProperty?apiVersion=owl.chthonios.org/v1&offset=0&limit=25), [AnnotationProperty](../../namespaces/org/AnnotationProperty?apiVersion=owl.chthonios.org/v1&offset=0&limit=25) |
| The role `Head` | `Role` (`org.chthonios.org/v1`) | 1 | [get](../../namespaces/org/Role/Head?apiVersion=org.chthonios.org/v1) |
| The ontology `org` | `Ontology` (`owl.chthonios.org/v1`) | 1 | [get](../../namespaces/org/Ontology/org?apiVersion=owl.chthonios.org/v1) |
| Statements | `Statement` (`context.chthonios.org/v1`) | 696 | [list](../../namespaces/org/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) |
| The graph view `index-html`, and the Statements describing it (not counted above) | `Document` (`bibo.chthonios.org/v1`), `Statement` | 1 + 9 | [index.html](index.html), [get](../../namespaces/org/Document/index-html?apiVersion=bibo.chthonios.org/v1), [statements](../../kinds/Statement?apiVersion=context.chthonios.org/v1&w=subject%20=%20bibo.chthonios.org/v1/org/Document/index-html) |

Each query link lists with `apiVersion` (required: kind names repeat across vocabularies) and pages with `offset` and `limit`. Raise `offset` by `limit` for the next page.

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

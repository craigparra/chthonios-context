---
okf_version: "0.3"
type: Reference
title: The org namespace (the Organization Ontology)
description: How chthonios holds the W3C Organization Ontology for organisations, units, sites, posts, roles and memberships.
tags: [org, organization, membership, role, post, vocabulary, namespace, chthonios]
status: draft
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-12-04T00:00:00Z
verified:
  - by: claude-code/claude-opus-5-5
    at: 2026-12-04T00:00:00Z
sources:
  - id: vocab-org
    resource: https://www.w3.org/TR/vocab-org/
    title: The Organization Ontology
---

The Organization Ontology describes organisations and their structure:
- **Organisations:** `Organization`, `FormalOrganization`, `OrganizationalUnit` and `OrganizationalCollaboration`.
- **Places:** `Site`, where an organisation is based.
- **Jobs and membership:** `Post` (a position), `Role`, and `Membership`, which links an agent, an organisation and a role.
- **Change:** `ChangeEvent`, such as a merger.

It builds on FOAF (`foaf:Agent`), vCard (site addresses), Time (membership intervals), PROV (change events) and SKOS (classifications), all of which are loaded.

The source, `org/index.ttl`, is `org/w3c/org.ttl`, unchanged: 748 triples, 25 blank nodes (embedded). It was loaded on 2026-12-04 with DCAT, Time and vCard (PLAN item 9). Everything validated (`tools/validate.py`, 141 checks) and was applied to the local chthonios service through the Bruno collection.

| File | Contents |
|---|---|
| `CustomResourceDefinitions.yaml` | 9 kinds in `org.chthonios.org/v1`: `Organization`, `FormalOrganization`, `OrganizationalUnit`, `OrganizationalCollaboration`, `Site`, `Post`, `Role`, `Membership`, `ChangeEvent` |
| `classes.yaml` | The 9 classes, kind `owl` `Class` |
| `properties.yaml` | 35 properties: 30 `ObjectProperty`, 2 `DatatypeProperty`, 1 `TransitiveProperty` (`transitiveSubOrganizationOf`), 1 `AnnotationProperty`, 1 `rdf` `Property` |
| `instances.yaml` | The ontology `org:org`, and the role `org:Head` |
| `statements.yaml` | 696 statements |

ORG has classes `Organization` and `Role`, and properties `organization` and `role`. The properties are named `organization-2` and `role-2` (see `foaf/index.md`).

ORG makes two statements about other vocabularies' terms:
- **Kept:** one about `prov:wasDerivedFrom`, a FOAF-style statement in `org`.
- **Skipped:** `gr:BusinessEntity`. GoodRelations isn't loaded.

# Using ORG

```yaml
apiVersion: org.chthonios.org/v1
kind: Membership
metadata:
  name: alice-at-acme
  namespace: context
spec:
  org:
    member: { namespace: context, apiVersion: foaf.chthonios.org/v1, kind: Person, name: alice }
    organization: { namespace: context, apiVersion: org.chthonios.org/v1, kind: Organization, name: acme }
    role: { namespace: context, apiVersion: org.chthonios.org/v1, kind: Role, name: engineer }
```

`tools/validate.py` checks this example. It also rejects `org:memberOf` pointing at a `Role`.

# Citations

[1] [The Organization Ontology](https://www.w3.org/TR/vocab-org/)

---
okf_version: "0.3"
type: Reference
title: The foaf namespace (Friend of a Friend)
description: FOAF in chthonios - people, agents, groups, documents, images and online accounts - the kinds and properties deployed in the foaf namespace, and how FOAF serves as the base agent vocabulary for ORG, PROV, DCAT and BIBO.
tags: [foaf, person, agent, organization, document, vocabulary, namespace, chthonios]
status: draft
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-12-04T00:00:00Z
sources:
  - id: foaf-ns
    resource: http://xmlns.com/foaf/0.1/
    title: Friend of a Friend (FOAF) vocabulary
  - id: foaf-spec
    resource: http://xmlns.com/foaf/spec/
    title: FOAF Vocabulary Specification
---

Part of the [chthonios context reference](../context/index.md). The ingested Turtle is [`index.ttl`](index.ttl). Its current statements can be browsed as a graph in [`index.html`](index.html).

FOAF describes people and the things around them:
- **Agents:** `Agent`, `Person`, `Organization` and `Group`.
- **What they make or appear in:** `Document`, `Image` and `PersonalProfileDocument`.
- **Projects and accounts:** `Project`, `OnlineAccount` and its chat, e-commerce and gaming kinds.

Its properties cover names (`name`, `givenName`, `familyName`, `nick`), contact points (`mbox`, `homepage`, `phone`), relationships (`knows`, `member`), interests, and authorship (`made`, `maker`).

# Where it fits

FOAF is the base agent vocabulary. A `foaf:Person` or `foaf:Organization` is what other vocabularies point at:
- [`org`](../org/index.md) membership and posts take a `foaf:Agent`.
- [`dcat`](../dcat/index.md) and [`dcterms`](../dcterms/index.md) publishers and creators are agents.
- [`bibo`](../bibo/index.md) author lists hold `foaf:Person`s.
- [`prov`](../prov/index.md) agents can also be typed as FOAF agents.

For a person, use FOAF. For organisational structure (units, posts, roles, memberships), use [ORG](../org/index.md). For postal addresses and typed telephone numbers, use [vCard](../vcard/index.md).

# What's deployed

| Resources | Kind | Count | Query |
|---|---|---|---|
| Kinds in `foaf.chthonios.org/v1` | `CustomResourceDefinition` | 13: `Agent`, `Person`, `Organization`, `Group`, `Project`, `Document`, `Image`, `PersonalProfileDocument`, `OnlineAccount`, `OnlineChatAccount`, `OnlineEcommerceAccount`, `OnlineGamingAccount`, `LabelProperty` | [list](../../kinds/CustomResourceDefinition?w=name%20like%20foaf-chthonios-org-v1%25&offset=0&limit=25) |
| Classes | `Class` (`owl.chthonios.org/v1`) | 13 | [list](../../namespaces/foaf/Class?apiVersion=owl.chthonios.org/v1&offset=0&limit=25) |
| Properties | 27 `ObjectProperty`, 23 `DatatypeProperty`, 7 `InverseFunctionalProperty`, 4 `FunctionalProperty`, 1 `AnnotationProperty` | 62 | [InverseFunctionalProperty](../../namespaces/foaf/InverseFunctionalProperty?apiVersion=owl.chthonios.org/v1&offset=0&limit=25), [FunctionalProperty](../../namespaces/foaf/FunctionalProperty?apiVersion=owl.chthonios.org/v1&offset=0&limit=25), [DatatypeProperty](../../namespaces/foaf/DatatypeProperty?apiVersion=owl.chthonios.org/v1&offset=0&limit=25), [ObjectProperty](../../namespaces/foaf/ObjectProperty?apiVersion=owl.chthonios.org/v1&offset=0&limit=25), [AnnotationProperty](../../namespaces/foaf/AnnotationProperty?apiVersion=owl.chthonios.org/v1&offset=0&limit=25) |
| The ontology `foaf-0_1` | `Ontology` (`owl.chthonios.org/v1`) | 1 | [get](../../namespaces/foaf/Ontology/foaf-0_1?apiVersion=owl.chthonios.org/v1) |
| Statements | `Statement` (`context.chthonios.org/v1`) | 626 | [list](../../namespaces/foaf/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) |
| The graph view `index-html`, and the Statements describing it (not counted above) | `Document` (`bibo.chthonios.org/v1`), `Statement` | 1 + 9 | [index.html](index.html), [get](../../namespaces/foaf/Document/index-html?apiVersion=bibo.chthonios.org/v1), [statements](../../kinds/Statement?apiVersion=context.chthonios.org/v1&w=subject%20=%20bibo.chthonios.org/v1/foaf/Document/index-html) |

Each query link lists with `apiVersion` (required: kind names repeat across vocabularies) and pages with `offset` and `limit`. Raise `offset` by `limit` for the next page.

What the schemas check:
- **Typed references:** `knows` takes a `Person`; `homepage` and `page` a `Document`; `img` an `Image`.
- **Literals only:** `name`, `nick`, `age` and the other datatype properties.
- **Any reference:** `based_near`, whose range (`geo:SpatialThing`) isn't loaded.
- **A literal or a reference:** `mbox`, whose range is `owl:Thing`. Write mailboxes as `mailto:` IRIs.

Notes:
- **Renamed property.** FOAF has both `givenName` and the archaic `givenname`. chthonios matches names case-insensitively, so `givenname` is the resource `givenname-2`, with its CURIE in the annotation `rdf.chthonios.org/curie`. In a `spec`, the key is still `givenname`. Prefer `givenName`.
- **Statements about other vocabularies' terms.** FOAF makes OWL declarations about terms it doesn't own, such as `dc:title a owl:AnnotationProperty` and `owl:Thing rdfs:label "Thing"`. They're held as statements in `foaf`, named with the subject's prefix (`dc-title-a-owl-AnnotationProperty`). They don't change the other vocabulary's resources.
- **Status annotations.** `vs:term_status` ("stable", "testing", "unstable", "archaic") stays a CURIE predicate.
- **Shared names.** `Agent`, `Person`, `Organization`, `Group`, `Document` and `Image` are kind names in other vocabularies too, so always give `apiVersion: foaf.chthonios.org/v1`.

# Using it

```yaml
apiVersion: foaf.chthonios.org/v1
kind: Person
metadata:
  name: alice
  namespace: acme
spec:
  foaf:
    name: Alice Example
    givenName: Alice
    familyName: Example
    mbox: mailto:alice@example.org
    knows: { namespace: acme, apiVersion: foaf.chthonios.org/v1, kind: Person, name: bob }
```

# Citations

[1] [Friend of a Friend (FOAF) vocabulary](http://xmlns.com/foaf/0.1/)
[2] [FOAF Vocabulary Specification](http://xmlns.com/foaf/spec/)

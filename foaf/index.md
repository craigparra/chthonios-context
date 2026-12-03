---
okf_version: "0.3"
type: Reference
title: The foaf namespace (Friend of a Friend)
description: How chthonios holds the FOAF vocabulary for people, organisations, groups, documents and online accounts, how FOAF's statements about other vocabularies' terms are kept, and the generator changes it needed.
tags: [foaf, person, agent, organization, vocabulary, namespace, chthonios, statement]
status: draft
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-12-04T00:00:00Z
verified:
  - by: claude-code/claude-opus-5-5
    at: 2026-12-04T00:00:00Z
sources:
  - id: foaf-ns
    resource: http://xmlns.com/foaf/0.1/
    title: Friend of a Friend (FOAF) vocabulary
  - id: foaf-spec
    resource: http://xmlns.com/foaf/spec/
    title: FOAF Vocabulary Specification
---

FOAF describes people and the things around them: agents (`Person`, `Organization`, `Group`), what they make and are shown in (`Document`, `Image`, `PersonalProfileDocument`), their projects and their online accounts. Its properties cover names, contact points (`mbox`, `homepage`, `phone`), relationships (`knows`, `member`) and authorship (`made`/`maker`). The source, `foaf/index.ttl`, is `com/xmlns/foaf.ttl`, unchanged: 635 triples, no blank nodes.

On 2026-12-04 everything validated (`tools/validate.py`, 101 checks) and was applied to the local chthonios service through the Bruno collection.

# What's in it

| File | Contents |
|---|---|
| `CustomResourceDefinitions.yaml` | 13 kinds in `foaf.chthonios.org/v1`: `Agent`, `Person`, `Organization`, `Group`, `Project`, `Document`, `Image`, `PersonalProfileDocument`, `OnlineAccount`, `OnlineChatAccount`, `OnlineEcommerceAccount`, `OnlineGamingAccount`, `LabelProperty` |
| `ref-schemas.yaml` | `AgentRef(s)`, `PersonRef(s)`, `DocumentRef(s)`, `ImageRef(s)`, `OnlineAccountRef(s)` |
| `classes.yaml` | The 13 classes, kind `Class` in `owl.chthonios.org/v1` |
| `properties.yaml` | 62 properties: 27 `ObjectProperty`, 23 `DatatypeProperty`, 7 `InverseFunctionalProperty`, 4 `FunctionalProperty` and 1 `AnnotationProperty`, all in `owl.chthonios.org/v1` |
| `instances.yaml` | The ontology `foaf:foaf-0_1` (the namespace IRI ends in the version `0.1`), kind `Ontology` |
| `statements.yaml` | 630 `Statement`s |

The value schemas show the OWL property-type rule (gap C) at work:
- Typed references: `knows` takes `Person`, `homepage` and `page` take `Document`, `img` takes `Image`.
- Literals only: `name`, `nick`, `age` and the other datatype properties.
- Any reference: `based_near`, whose range `geo:SpatialThing` isn't loaded.
- A literal or any reference: `mbox`, whose range `owl:Thing` is read as `rdfs:Resource`.

# Statements about other vocabularies' terms

FOAF makes 11 statements about terms it doesn't own. They're OWL-DL declarations, such as `dc:title a owl:AnnotationProperty`, `rdfs:Class a owl:Class` and `owl:Thing rdfs:label "Thing"`. They're FOAF's claims, not part of those vocabularies, so `tools/ttl-to-yaml.groovy` now treats them like this:

- **Kept as statements in `foaf`** when the subject is loaded, with a typed reference to the real resource. There are 6: `dc-title-a-owl-AnnotationProperty`, `dc-description-…`, `dc-date-…`, `rdfs-Class-a-owl-Class`, `owl-Thing-rdfs-label` and `skos-Concept-rdfs-label`. A foreign subject's statement names carry its prefix, so `dc-title-…` can't clash with `foaf:title`'s own statements. So a query for statements whose subject is `dc:title` finds DC's own statements and FOAF's.
- **Never merged** into the other vocabulary's typed resources: `dc:title` stays an `rdf` `Property`.
- **Skipped** when the subject's vocabulary isn't loaded: `vs:term_status`, `wot:assurance` and `wot:src_assurance` (3), and `geo:SpatialThing` (2, with no prefix declared). That's why there are 630 statements for 635 triples.

The predicate `vs:term_status` (75 statements, the sw-vocab-status annotation) stays a CURIE string, as do its values ("stable", "testing", "unstable", "archaic").

# Generator change: the most specific kind

A term with several types is now stored as the kind of its most specific type, whatever order the file lists them in. Its other types stay in `spec.rdf.type`. FOAF lists `rdf:type rdf:Property` before `owl:ObjectProperty`, so under the old first-listed rule all 62 properties were plain `rdf` `Property`. Now they get their OWL kinds, and the classes are `owl` `Class` rather than `rdfs` `Class`. Where two types are equally specific (`owl:DatatypeProperty` and `owl:FunctionalProperty`, which are both direct subclasses of `rdf:Property`), file order still decides.

It moved 7 SKOS properties already on the service: `related`, `closeMatch`, `exactMatch` and `relatedMatch`, and `skosxl:labelRelation`, are now `SymmetricProperty`; `broaderTransitive` and `narrowerTransitive` are `TransitiveProperty`. The FOAF section of `http-client.http` deletes their old `ObjectProperty` copies and re-applies the SKOS resources and statements.

# Names that differ only in case

chthonios matches resource names case-insensitively, but RDF names are case-sensitive. FOAF has both `foaf:givenName` and the archaic `foaf:givenname`, and on the first load the service merged them into one resource (and merged their 6 statements in pairs). Now, when two terms in a namespace differ only in case, the first in ASCII order keeps its name and the others get `-2`, `-3`, ... The renamed resource records its real CURIE in the annotation `rdf.chthonios.org/curie`, and both tools resolve references through it. So `foaf:givenname` is the `DatatypeProperty` `givenname-2`, and its statements are `givenname-2-…`. In a `spec`, the property key is still `givenname`. It's the only such pair in the loaded vocabularies. The FOAF section of `http-client.http` deletes the merged resource and statements before re-applying.

# Effect on the other namespaces

- `tools/prefixes.yaml` gained `foaf`. So DCMI's `dcterms:creator owl:equivalentProperty <http://xmlns.com/foaf/0.1/maker>` is now a typed reference to `foaf:maker`, in both the typed resource and the statement. The statement's name changed to `creator-owl-equivalentProperty-foaf-maker`, and the old `creator-owl-equivalentProperty` was deleted from the service.
- Every kind gained a closed `foaf` group, listing the FOAF properties whose domain applies (for example, `foaf:name` on any resource; `foaf:knows` only on `Person`).

# Citations

[1] [Friend of a Friend (FOAF) vocabulary](http://xmlns.com/foaf/0.1/)
[2] [FOAF Vocabulary Specification](http://xmlns.com/foaf/spec/)

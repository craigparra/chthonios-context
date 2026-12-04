---
okf_version: "0.3"
type: Reference
title: The dcterms namespace (DCMI Metadata Terms) and Dublin Core
description: The Dublin Core vocabularies in chthonios - DCMI Metadata Terms, the 1.1 elements, the DCMI Type Vocabulary and the abstract model terms - held in the dcterms, dc, dcmitype and dcam namespaces, what each deploys, and how Dublin Core serves as the descriptive metadata layer for every other namespace.
tags: [dublin-core, dcterms, dc, dcam, dcmitype, metadata, vocabulary, namespace, chthonios]
status: draft
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-12-04T00:00:00Z
sources:
  - id: dcterms
    resource: http://purl.org/dc/terms/
    title: DCMI Metadata Terms
  - id: dc
    resource: http://purl.org/dc/elements/1.1/
    title: Dublin Core Metadata Element Set, Version 1.1
  - id: dcam
    resource: http://purl.org/dc/dcam/
    title: Metadata terms for vocabulary description
  - id: dcmitype
    resource: http://purl.org/dc/dcmitype/
    title: DCMI Type Vocabulary
  - id: dcmi-terms-spec
    resource: https://www.dublincore.org/specifications/dublin-core/dcmi-terms/
    title: DCMI Metadata Terms (specification)
---

Part of the [chthonios context reference](../context/index.md). The ingested Turtle is [`index.ttl`](index.ttl). Its current statements can be browsed as a graph in [`index.html`](index.html).

Dublin Core is the metadata layer: title, creator, date, description, subject, licence, source, rights and the relations between resources (`isPartOf`, `hasVersion`, `replaces`, `references`). Nearly every vocabulary uses it to describe itself, and it's the default way to describe anything in the context base.

DCMI publishes four vocabularies, each with its own IRI. Each one is loaded into its own namespace and API group:

| Namespace | Vocabulary | API group | Kinds | Typed terms | Statements |
|---|---|---|---|---|---|
| [`dcam`](../dcam/index.md) | Abstract model terms (`http://purl.org/dc/dcam/`) | `dcam.chthonios.org/v1` | 1 | 1 class, 3 properties | 26 |
| [`dc`](../dc/index.md) | Elements 1.1 (`http://purl.org/dc/elements/1.1/`) | none | 0 | 15 properties | 107 |
| `dcterms` | Metadata Terms (`http://purl.org/dc/terms/`) | `dcterms.chthonios.org/v1` | 22 | 22 classes, 12 datatypes, 55 properties, 9 encoding schemes | 700 |
| [`dcmitype`](../dcmitype/index.md) | Type Vocabulary (`http://purl.org/dc/dcmitype/`) | `dcmitype.chthonios.org/v1` | 12 | 12 classes | 89 |

The `dcterms` namespace itself holds:

| Resources | Kind | Count | Query |
|---|---|---|---|
| Kinds in `dcterms.chthonios.org/v1` | `CustomResourceDefinition` | 22 | [list](../../kinds/CustomResourceDefinition?w=name%20like%20dcterms-chthonios-org-v1%25&offset=0&limit=25) |
| Classes | 21 `Class` (`rdfs.chthonios.org/v1`), 1 `AgentClass` (`dcterms.chthonios.org/v1`) | 22 | [Class](../../namespaces/dcterms/Class?apiVersion=rdfs.chthonios.org/v1&offset=0&limit=25), [AgentClass](../../namespaces/dcterms/AgentClass?apiVersion=dcterms.chthonios.org/v1&offset=0&limit=25) |
| Datatypes | `Datatype` (`rdfs.chthonios.org/v1`) | 12 | [list](../../namespaces/dcterms/Datatype?apiVersion=rdfs.chthonios.org/v1&offset=0&limit=25) |
| Properties | `Property` (`rdf.chthonios.org/v1`) | 55 | [list](../../namespaces/dcterms/Property?apiVersion=rdf.chthonios.org/v1&offset=0&limit=25) |
| Vocabulary encoding schemes | `VocabularyEncodingScheme` (`dcam.chthonios.org/v1`) | 9 | [list](../../namespaces/dcterms/VocabularyEncodingScheme?apiVersion=dcam.chthonios.org/v1&offset=0&limit=25) |
| The ontology `terms` | `Ontology` (`owl.chthonios.org/v1`) | 1 | [get](../../namespaces/dcterms/Ontology/terms?apiVersion=owl.chthonios.org/v1) |
| Statements | `Statement` (`context.chthonios.org/v1`) | 700 | [list](../../namespaces/dcterms/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) |
| The graph view `index-html`, and the Statements describing it (not counted above) | `Document` (`bibo.chthonios.org/v1`), `Statement` | 1 + 8 | [index.html](index.html), [get](../../namespaces/dcterms/Document/index-html?apiVersion=bibo.chthonios.org/v1), [statements](../../kinds/Statement?apiVersion=context.chthonios.org/v1&w=subject%20=%20bibo.chthonios.org/v1/dcterms/Document/index-html) |

Each query link lists with `apiVersion` (required: kind names repeat across vocabularies) and pages with `offset` and `limit`. Raise `offset` by `limit` for the next page.

Each namespace also has its ontology header: `dcterms:terms` is kind `Ontology` (`owl.chthonios.org/v1`). `dcam:dcam`, `dc:elements-1_1` and `dcmitype:dcmitype` declare no type, so they're kind `Resource` (`rdfs.chthonios.org/v1`).

# Where it fits

- **Describe anything.** Every kind in every namespace accepts the `dcterms` group (and `dc`, `dcam`), because almost no Dublin Core property declares a domain. So `spec.dcterms.title`, `creator`, `issued` and `source` work on a FOAF `Person`, a DCAT `Dataset` or a context `Statement` subject alike.
- **Prefer `dcterms` to `dc`.** Each of the 15 `dc:` elements has a `dcterms:` sub-property with the same name and tighter semantics.
- **Use the domain vocabularies for structure.** Dublin Core says what a thing is called and who made it. [`foaf`](../foaf/index.md), [`org`](../org/index.md) and [`vcard`](../vcard/index.md) describe the agents, [`bibo`](../bibo/index.md) the documents, [`dcat`](../dcat/index.md) the datasets, and [`prov`](../prov/index.md) where things came from.

# Kinds

| API group | Kinds |
|---|---|
| `dcam.chthonios.org/v1` | `VocabularyEncodingScheme` |
| `dcterms.chthonios.org/v1` | `Agent`, `AgentClass`, `BibliographicResource`, `FileFormat`, `Frequency`, `Jurisdiction`, `LicenseDocument`, `LinguisticSystem`, `Location`, `LocationPeriodOrJurisdiction`, `MediaType`, `MediaTypeOrExtent`, `MethodOfAccrual`, `MethodOfInstruction`, `PeriodOfTime`, `PhysicalMedium`, `PhysicalResource`, `Policy`, `ProvenanceStatement`, `RightsStatement`, `SizeOrDuration`, `Standard` |
| `dcmitype.chthonios.org/v1` | `Collection`, `Dataset`, `Event`, `Image`, `InteractiveResource`, `MovingImage`, `PhysicalObject`, `Service`, `Software`, `Sound`, `StillImage`, `Text` |

`dcterms:Agent` is typed both `AgentClass` and `rdfs:Class`, so it's held as kind `AgentClass`. Most kinds add nothing beyond the properties every resource has. Only `dcmitype:Collection` adds `accrualMethod`, `accrualPeriodicity` and `accrualPolicy`.

Several of these kind names also exist in other vocabularies (`Agent`, `Location`, `Standard`, `Collection`, `Dataset`, `Image`, `Text`), so always give the `apiVersion`.

# Values

| Dublin Core | Value | Examples |
|---|---|---|
| `rdfs:range rdfs:Literal` | A literal: a scalar, `{value, language}` or `{value, datatype}` | `title`, `issued`, `modified`, `date`, `abstract` |
| `rdfs:range dcam:VocabularyEncodingScheme` | A reference to a `VocabularyEncodingScheme` | `dcam:memberOf` |
| No `rdfs:range` | A literal or any reference | `creator`, `subject`, `license`, `source`, all 15 `dc:` elements |

DCMI suggests ranges with `dcam:rangeIncludes` (`dcterms:creator` → `dcterms:Agent`), which is a hint rather than a constraint. So `creator` takes a name as a literal or a reference to any resource. Use a reference where you can, and a literal where you can't.

The 12 `dcterms` datatypes (`W3CDTF`, `Period`, `Point`, `Box`, `URI`, `ISO3166`, `ISO639-2`, `ISO639-3` and the `RFC*` language-tag formats) are kind `Datatype` in `rdfs.chthonios.org/v1`, used as `{value, datatype: dcterms:W3CDTF}`. The 9 vocabulary encoding schemes (`DCMIType`, `DDC`, `IMT`, `LCC`, `LCSH`, `MESH`, `NLM`, `TGN`, `UDC`) are kind `VocabularyEncodingScheme`.

`dcterms:Extent` is named in DCMI's `rangeIncludes` but never declared, so it stays a CURIE.

# Using it

```yaml
apiVersion: dcmitype.chthonios.org/v1
kind: Text
metadata:
  name: onboarding-guide
  namespace: acme
spec:
  dcterms:
    title: { value: Onboarding guide, language: en }
    creator: { namespace: acme, apiVersion: foaf.chthonios.org/v1, kind: Person, name: alice }
    issued: { value: "2026-11-01", datatype: xsd:date }
    license: https://creativecommons.org/licenses/by/4.0/
    subject: [ onboarding, hr ]
```

# Citations

[1] [DCMI Metadata Terms](http://purl.org/dc/terms/)
[2] [Dublin Core Metadata Element Set, Version 1.1](http://purl.org/dc/elements/1.1/)
[3] [Metadata terms for vocabulary description](http://purl.org/dc/dcam/)
[4] [DCMI Type Vocabulary](http://purl.org/dc/dcmitype/)
[5] [DCMI Metadata Terms (specification)](https://www.dublincore.org/specifications/dublin-core/dcmi-terms/)

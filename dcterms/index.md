---
okf_version: "0.3"
type: Reference
title: The Dublin Core namespaces (dcterms, dc, dcam, dcmitype)
description: How chthonios holds the four DCMI vocabularies (DCMI Metadata Terms, the Dublin Core Metadata Element Set 1.1, the DCMI Abstract Model terms and the DCMI Type Vocabulary) as typed resources and statements, which kinds they add, and the choices made when mapping them.
tags: [dcterms, dc, dcam, dcmitype, dublin-core, vocabulary, namespace, chthonios, statement]
status: draft
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-12-04T00:00:00Z
verified:
  - by: claude-code/claude-opus-5-5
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

Dublin Core is the metadata layer: title, creator, date, licence, subject and the other properties most vocabularies use to describe themselves. It's loaded as four namespaces, one per DCMI prefix, because each prefix is a separate vocabulary with its own IRI. Each also gets its own API group.

| Prefix | Namespace IRI | chthonios namespace | API group | Triples | Typed resources |
|---|---|---|---|---|---|
| `dcam` | `http://purl.org/dc/dcam/` | `dcam` | `dcam.chthonios.org/v1` | 26 | 1 class, 3 properties, the ontology |
| `dc` | `http://purl.org/dc/elements/1.1/` | `dc` | `dc.chthonios.org/v1` (no kinds) | 107 | 15 properties, the ontology |
| `dcterms` | `http://purl.org/dc/terms/` | `dcterms` | `dcterms.chthonios.org/v1` | 700 | 22 classes, 12 datatypes, 55 properties, 9 vocabulary encoding schemes, the ontology |
| `dcmitype` | `http://purl.org/dc/dcmitype/` | `dcmitype` | `dcmitype.chthonios.org/v1` | 89 | 12 classes, the ontology |

Every triple is one `Statement` (`context.chthonios.org/v1`): 922 in all. On 2026-12-04 every typed resource and statement validated against the CRD schemas (`tools/validate.py`), and the whole set was applied to the local chthonios service.

This file covers all four namespaces. `dcam/index.md`, `dc/index.md` and `dcmitype/index.md` are short pointers to it.

# Files

Each of `dcam/`, `dc/`, `dcterms/` and `dcmitype/` has the same files as `rdfs/`:

| File | Contents |
|---|---|
| `index.ttl` | The source Turtle from DCMI, with three `@prefix` lines added (`dc:`, `dcmitype:`, `xsd:`). DCMI's files declare only `dcam:` and `dcterms:`, so without them `dc` and `dcmitype` terms would stay absolute IRIs. |
| `resources.yaml` | One untyped `Resource` per subject: the input to `tools/generate-crds.groovy`. Not applied. |
| `CustomResourceDefinitions.yaml` | One kind per class. Empty in `dc`. |
| `ref-schemas.yaml` | `VocabularyEncodingSchemeRef(s)` in `dcam`. Empty elsewhere: no other DC property has an `rdfs:range` that is a DC class. |
| `classes.yaml`, `properties.yaml`, `instances.yaml` | The typed resources. |
| `statements.yaml` | One `Statement` per triple, with typed references. |

# What changed in the tools

Loading Dublin Core needed three fixes. Each one applies to every later vocabulary too.

- **Datatypes are literal classes (tooling gap A, in part).** `dcterms` declares 12 `rdfs:Datatype` instances: `W3CDTF`, `Box`, `Period`, `Point`, `URI`, `ISO3166`, `ISO639-2`, `ISO639-3` and the `RFC*` language-tag formats. `generate-crds.groovy` now treats every `rdfs:Datatype` instance, and every `xsd:` term whether XSD is loaded or not, as a literal class. A literal class gets no kind and no reference schema. A property with such a range takes `Literals`. The datatypes are still stored, as kind `Datatype` in `rdfs.chthonios.org/v1`.
- **No domain means any resource.** All but three DC properties have no `rdfs:domain`. In RDFS a property without a domain can describe anything, so the generator now gives it domain `rdfs:Resource`. As a result, every kind in every loaded vocabulary has closed `dc`, `dcam` and `dcterms` groups that list all 73 DC properties. A misspelt `dcterms.titel` is rejected, which wasn't possible while those groups were open.
- **Versioned ontology names.** The `dc` namespace IRI ends in `1.1`, which isn't a valid name. `ttl-to-yaml.groovy` now keeps the segment before a version segment, so the `dc` ontology is `dc:elements-1_1`. The other ontology names follow the existing rule: `dcam:dcam`, `dcterms:terms`, `dcmitype:dcmitype`.

The `Statement` CRD (`default/CustomResourceDefinitions/Statement.yaml`) now also takes a literal object with a language tag or a datatype, `{value, language}` or `{value, datatype}`. Most DC literals have one: `"Title"@en`, `"2008-01-14"^^xsd:date`. The index policy already indexes such maps by their `value`.

# Kinds

| API group | Kinds |
|---|---|
| `dcam.chthonios.org/v1` | `VocabularyEncodingScheme` |
| `dcterms.chthonios.org/v1` | `Agent`, `AgentClass`, `BibliographicResource`, `FileFormat`, `Frequency`, `Jurisdiction`, `LicenseDocument`, `LinguisticSystem`, `Location`, `LocationPeriodOrJurisdiction`, `MediaType`, `MediaTypeOrExtent`, `MethodOfAccrual`, `MethodOfInstruction`, `PeriodOfTime`, `PhysicalMedium`, `PhysicalResource`, `Policy`, `ProvenanceStatement`, `RightsStatement`, `SizeOrDuration`, `Standard` |
| `dcmitype.chthonios.org/v1` | `Collection`, `Dataset`, `Event`, `Image`, `InteractiveResource`, `MovingImage`, `PhysicalObject`, `Service`, `Software`, `Sound`, `StillImage`, `Text` |

`dcterms:AgentClass` is a subclass of `rdfs:Class`, so `dcterms:Agent`, which is typed both `AgentClass` and `rdfs:Class`, is stored as kind `AgentClass`. Most kinds add nothing beyond the properties every resource can have. Only `dcmitype:Collection` adds three: `accrualMethod`, `accrualPeriodicity` and `accrualPolicy`.

The kind names `Event`, `Image`, `Collection`, `Service` and `Text` are common and may later clash with kinds from other vocabularies, such as schema.org. They're in their own API group, so look them up with `?apiVersion=` or a prefixed alias (`dcmitype-event`).

# How DC properties map to value schemas

| DC | Value schema | Examples |
|---|---|---|
| `rdfs:range rdfs:Literal` | `Literals` | `dcterms:title`, `issued`, `modified`, `date`, `abstract` |
| `rdfs:range dcam:VocabularyEncodingScheme` | `VocabularyEncodingSchemeRefs` | `dcam:memberOf` |
| No `rdfs:range` | `Values`: a literal or any reference | `dcterms:creator`, `subject`, `license`, all 15 `dc:` elements |

DCMI marks most ranges with `dcam:rangeIncludes`, a suggestion rather than a constraint (`dcterms:creator` → `dcterms:Agent`). The generator ignores it, so `creator` takes a name as a literal or a reference to any resource. That matches DCMI's own advice: use a URI where you can, and a literal where you can't.

`dc:` (the 1.1 elements) and `dcterms:` define properties with the same local names. `dcterms:creator` is an `rdfs:subPropertyOf` `dc:creator`, with the same pattern for the other 14 elements. Both groups are allowed on every kind. Prefer `dcterms`.

# Statements

| Namespace | Statements | Reference objects | Literal or string objects |
|---|---|---|---|
| `dcam` | 26 | 9 | 17 |
| `dc` | 107 | 30 | 77 |
| `dcterms` | 700 | 330 | 370 |
| `dcmitype` | 89 | 38 | 51 |

A few predicates and objects stay as CURIE strings, because the term isn't loaded:

- The predicate `skos:note` (15 times, on the `dc` elements), until SKOS is loaded.
- The predicate `owl:equivalentProperty` (`dcterms:creator` → the absolute IRI of `foaf:maker`), until OWL is loaded.
- The object `dcterms:Extent`, which `dcterms:format` lists in its `dcam:rangeIncludes`. DCMI's own file never declares it. Only `SizeOrDuration` exists.

`dcterms:publisher` on each ontology is the absolute IRI `http://purl.org/dc/aboutdcmi#DCMI`, kept as a string.

# Effect on rdf and rdfs

`rdfs` and `rdf` were regenerated with Dublin Core loaded:

- Their CRDs gained closed `dc`, `dcam` and `dcterms` groups.
- Their `dcterms:title`, `dcterms:date` and `dcterms:description` statement predicates are now typed references (`rdf.chthonios.org/v1` `Property` in namespace `dcterms`).
- The hand-added `dcterms.name: Ontology` on `rdfs:rdf-schema` was dropped. `dcterms:name` isn't a DC term, and the closed `dcterms` group rejected it. `rdfs/resources.yaml` is now fully generated, so re-running `ttl-to-yaml` no longer loses anything.

# Regenerating

```sh
# Every loaded vocabulary, in load order. Add each new one to both lists.
ALL=(rdfs/resources.yaml rdf/resources.yaml dcam/resources.yaml dc/resources.yaml dcterms/resources.yaml dcmitype/resources.yaml xsd/resources.yaml owl/resources.yaml skos/resources.yaml skosxl/resources.yaml foaf/resources.yaml vann/resources.yaml prov/resources.yaml time/resources.yaml vcard/resources.yaml org/resources.yaml dcat/resources.yaml rfc/resources.yaml bcp14/resources.yaml)
VOCABS=(rdfs rdf dcam dc dcterms dcmitype xsd owl skos skosxl foaf vann prov time vcard org dcat rfc bcp14)
# 1. Untyped pass: resources.yaml (only needed when a .ttl changes). $ns/*.ttl: a vocabulary may have several
#    Turtle files (rfc/index.ttl and rfc/rfc-bcp14-example.ttl).
for ns in dcam dc dcterms dcmitype xsd owl skos skosxl foaf vann prov time vcard org dcat rfc bcp14; do groovy tools/ttl-to-yaml.groovy $ns $ns $ns/*.ttl; done
# 2. Kinds and typed resources, every vocabulary loaded each time
for ns in $VOCABS; do groovy tools/generate-crds.groovy $ns $ns $ALL; done
# 3. Typed statements
TYPED=(); for ns in $VOCABS; do TYPED+=($ns/classes.yaml $ns/properties.yaml $ns/instances.yaml); done
for ns in $VOCABS; do groovy tools/ttl-to-yaml.groovy $ns $ns $ns/*.ttl $TYPED; done
# 4. Validate
.venv/bin/python -I tools/validate.py .
```

In zsh, keep the lists in arrays as shown. A plain string variable isn't split into separate arguments.

# Apply order

`http-client.http` has one section for Dublin Core, after rdf and rdfs:

1. The `Statement` CRD (re-apply for the typed-literal object).
2. Namespaces `dcam`, `dc`, `dcterms` and `dcmitype` (`default/Namespace/index.yaml`).
3. Value schemas, then every vocabulary's CRDs. The rdf and rdfs CRDs are re-applied, because they gained the DC groups.
4. Typed resources, then statements, for all four namespaces. The rdfs instances and rdf and rdfs statements are re-applied too.
5. `index.md` and `index.ttl` for each namespace, uploaded to `/documents/<ns>`.

# Citations

[1] [DCMI Metadata Terms](http://purl.org/dc/terms/)
[2] [Dublin Core Metadata Element Set, Version 1.1](http://purl.org/dc/elements/1.1/)
[3] [Metadata terms for vocabulary description](http://purl.org/dc/dcam/)
[4] [DCMI Type Vocabulary](http://purl.org/dc/dcmitype/)
[5] [DCMI Metadata Terms (specification)](https://www.dublincore.org/specifications/dublin-core/dcmi-terms/)

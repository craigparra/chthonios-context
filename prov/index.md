---
okf_version: "0.3"
type: Reference
title: The prov namespace (PROV-O, the provenance ontology)
description: How chthonios holds PROV-O and its extensions, and the converter and generator changes PROV needed - several ontologies in one file, duplicate triples, OWL axiom annotations as statements about statements, inferred kinds, and values a kind can't hold.
tags: [prov, provenance, activity, entity, agent, owl, axiom, vocabulary, namespace, chthonios, statement]
status: draft
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-12-04T00:00:00Z
verified:
  - by: claude-code/claude-opus-5-5
    at: 2026-12-04T00:00:00Z
sources:
  - id: prov-o
    resource: http://www.w3.org/TR/prov-o/
    title: "PROV-O: The PROV Ontology"
  - id: prov-ns
    resource: http://www.w3.org/ns/prov#
    title: PROV namespace
  - id: owl2-annotations
    resource: http://www.w3.org/TR/owl2-syntax/#Annotations
    title: OWL 2 Structural Specification, Annotations
  - id: rdf12-reification
    resource: https://www.w3.org/TR/rdf12-concepts/
    title: RDF 1.2 Concepts and Abstract Syntax
---

PROV-O describes provenance. **Entities** (things) are generated and used by **activities**, and **agents** are responsible for both. It also has qualified forms (`Usage`, `Generation`, `Association` and so on), which describe one relationship in more detail.

The source, `prov/index.ttl`, is `org/w3c/prov.ttl`, unchanged. It's 1,789 triples, with 209 blank-node triples. It concatenates six ontology documents: PROV-O, its inverse names, PROV-AQ (access and query), the Dublin Core mapping, the dictionary extension and PROV-LINKS.

On 2026-12-04 everything validated (`tools/validate.py`, 114 checks) and was applied to the local chthonios service through the Bruno collection.

| File | Contents |
|---|---|
| `CustomResourceDefinitions.yaml` | 50 kinds in `prov.chthonios.org/v1`, for example `Entity`, `Activity`, `Agent`, `Plan`, `Collection`, `Usage`, `Generation`, `Association`, `Dictionary` |
| `ref-schemas.yaml` | A `<Class>Ref` and `<Class>Refs` for each of them |
| `classes.yaml` | The 50 classes, kind `Class` in `owl.chthonios.org/v1` |
| `properties.yaml` | 120 properties in `owl.chthonios.org/v1`: 94 `ObjectProperty`, 17 `AnnotationProperty`, 9 `DatatypeProperty` |
| `instances.yaml` | 7 `Ontology` headers: `prov:prov`, `prov-o`, `prov-o-inverses`, `prov-aq`, `prov-dc`, `prov-dictionary`, `prov-links` |
| `iris.yaml` | Names for the six ontology IRIs, which aren't in the `prov#` namespace (see below) |
| `statements.yaml` | 1,493 statements, 12 of them about other statements |

PROV uses OWL restrictions and unions heavily. 66 blank nodes are embedded (gap B), for example the domain of `prov:wasInfluencedBy`, which is the union of `Activity`, `Agent` and `Entity`.

# Converter changes

**Ontology IRIs outside the namespace: `iris.yaml`.** The ontology headers are `http://www.w3.org/ns/prov-o#`, `…/prov-aq#` and so on, and one is the relative `<#>`. None is in `http://www.w3.org/ns/prov#`. A vocabulary folder can now have an `iris.yaml` that maps such IRIs to CURIEs, and `tools/ttl-to-yaml.groovy` uses it for subjects and objects alike. Relative IRIs resolve against the fixed base `http://relative.invalid/` instead of the file's location, so in `iris.yaml` the key `'#'` means `<#>`. That's the PROV-O inverses ontology, which `rdfs:isDefinedBy <http://www.w3.org/ns/prov-o-inverses#>` names too, so both become `prov:prov-o-inverses`.

**Duplicate triples.** Concatenating the documents repeats declarations, such as `rdfs:label a owl:AnnotationProperty`. An RDF graph is a set, so the converter now drops duplicates: 125 here. SKOS (2) and FOAF (4) had some too. They used to become `…-2` statements, which were deleted from the service.

**OWL axiom annotations: statements about statements.** PROV annotates 8 of its own triples. For example, it explains why `prov:wasRevisionOf rdfs:subPropertyOf prov:wasDerivedFrom`:

```turtle
[] a owl:Axiom ;
   owl:annotatedSource prov:wasRevisionOf ; owl:annotatedProperty rdfs:subPropertyOf ;
   owl:annotatedTarget prov:wasDerivedFrom ;
   rdfs:comment "Revision is a derivation (see http://www.w3.org/TR/prov-dm/#term-Revision). ..." .
```

The annotated triple is already the Statement `wasRevisionOf-rdfs-subPropertyOf-prov-wasDerivedFrom`, so each annotation becomes a statement whose subject is that Statement. This is how RDF 1.2 reification works too. That gives 12 statements, named after the statement they annotate plus the annotation property, for example `…-prov-wasDerivedFrom-rdfs-comment`. The axiom's own blank node isn't kept. When the target is an anonymous class (2 axioms on `wasInfluencedBy`'s domain and range), it's matched to the statement whose embedded object has the same structure. The http-client entry `get statements about the prov wasRevisionOf subPropertyOf statement` queries one of them.

# Generator changes

**Kinds inferred from property domains.** The 37 inverse properties in PROV-O inverses (`hadDelegate`, `generalizationOf`, ...) declare no `rdf:type`, only `owl:inverseOf`. Under RDFS rule rdfs2, the domain of `owl:inverseOf` makes them `owl:ObjectProperty`. A term with no `rdf:type` now takes the types its properties' domains imply, so they're `ObjectProperty` rather than `Resource`, and every kind's closed `prov` group lists them.

**Values a kind can't hold.** Four ontology headers (`prov:prov`, `prov-o`, `prov-o-inverses`, `prov-links`) use PROV properties (`wasDerivedFrom`, `wasRevisionOf`, `specializationOf`). Their domain is `prov:Entity`, so under RDFS these headers are Entities as well as Ontologies. A resource has a single kind and its groups are closed, so kind `Ontology` can't hold them. The generator now leaves such a value out of the typed resource with a note, and its Statement still holds it. There are 8 such values, all on ontology headers.

**Names that differ only in case.** PROV has the classes `Activity`, `Agent`, `Entity` and `Dictionary`, and the properties `activity`, `agent`, `entity` and `dictionary`. chthonios matches names case-insensitively, so the properties are named `activity-2`, `agent-2`, `entity-2` and `dictionary-2`, with the real CURIE in the annotation `rdf.chthonios.org/curie` (see `foaf/index.md`). In a `spec`, the keys are still `prov: { activity: ... }`.

# Uploading the Turtle source

`prov/index.ttl` is 112,777 bytes. The service used to reject documents over 50,000 bytes, because chthonios's `DocumentStoresConf` set a fixed limit on the default document store and ignored `chthonios.service.iac.document.stores.default.max.size`. That was fixed on 2026-12-04, and the property is now set to 20,000,000 bytes in `application-default.properties`.

# Using PROV

```yaml
apiVersion: prov.chthonios.org/v1
kind: Activity
metadata:
  name: build-42
  namespace: context
spec:
  prov:
    used: { namespace: context, apiVersion: prov.chthonios.org/v1, kind: Entity, name: source-tree }
    wasAssociatedWith: { namespace: context, apiVersion: prov.chthonios.org/v1, kind: Agent, name: ci }
    startedAtTime: { value: "2026-12-04T10:00:00Z", datatype: xsd:dateTime }
```

`tools/validate.py` checks this example. It also rejects `used` pointing at an `Agent`, and `startedAtTime` on an `Entity`.

# Citations

[1] [PROV-O: The PROV Ontology](http://www.w3.org/TR/prov-o/)
[2] [PROV namespace](http://www.w3.org/ns/prov#)
[3] [OWL 2 Structural Specification: Annotations](http://www.w3.org/TR/owl2-syntax/#Annotations)
[4] [RDF 1.2 Concepts and Abstract Syntax](https://www.w3.org/TR/rdf12-concepts/)

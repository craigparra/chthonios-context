---
okf_version: "0.3"
type: Reference
title: The owl namespace (the OWL 2 Schema vocabulary)
description: How chthonios holds the OWL 2 vocabulary as kinds, typed resources and statements, how OWL's domains and ranges are read under the OWL 2 RDF-Based Semantics, and what loading OWL changed in the other namespaces.
tags: [owl, ontology, vocabulary, namespace, chthonios, statement]
status: draft
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-12-04T00:00:00Z
verified:
  - by: claude-code/claude-opus-5-5
    at: 2026-12-04T00:00:00Z
sources:
  - id: owl-ns
    resource: http://www.w3.org/2002/07/owl#
    title: The OWL 2 Schema vocabulary (OWL 2)
  - id: owl2-rdf-based-semantics
    resource: http://www.w3.org/TR/owl2-rdf-based-semantics/
    title: OWL 2 Web Ontology Language RDF-Based Semantics
  - id: owl2-mapping-to-rdf
    resource: http://www.w3.org/TR/owl2-mapping-to-rdf/
    title: OWL 2 Web Ontology Language Mapping to RDF Graphs
---

The `owl` namespace holds the OWL 2 Schema vocabulary: the classes and properties behind OWL ontologies, such as `owl:Class`, `owl:ObjectProperty`, `owl:sameAs`, `owl:imports` and `owl:Restriction`. The source, `owl/index.ttl`, is the W3C file `org/w3c/owl.ttl`, unchanged: 450 triples about 78 subjects, with no blank nodes.

On 2026-12-04 every typed resource and statement validated against the CRD schemas (`tools/validate.py`, 74 checks) and was applied to the local chthonios service, through the Bruno collection.

# What's in it

| File | Contents |
|---|---|
| `CustomResourceDefinitions.yaml` | 26 kinds in `owl.chthonios.org/v1`, one per OWL class |
| `ref-schemas.yaml` | `OntologyRef(s)`, for the range `owl:Ontology` (`owl:imports`, `owl:priorVersion`, ...) |
| `classes.yaml` | 26 classes: 24 typed `rdfs:Class` (stored as `rdfs` `Class`) and `owl:Thing` and `owl:Nothing`, typed `owl:Class` (stored as `owl` `Class`) |
| `properties.yaml` | 51 properties: 40 `rdf` `Property`, 5 `owl` `AnnotationProperty`, 2 each of `owl` `ObjectProperty`, `DatatypeProperty` and `OntologyProperty` |
| `instances.yaml` | The ontology `owl:owl`, kind `Ontology` |
| `statements.yaml` | 450 `Statement`s |

The kinds are `AllDifferent`, `AllDisjointClasses`, `AllDisjointProperties`, `Annotation`, `AnnotationProperty`, `AsymmetricProperty`, `Axiom`, `Class`, `DataRange`, `DatatypeProperty`, `DeprecatedClass`, `DeprecatedProperty`, `FunctionalProperty`, `InverseFunctionalProperty`, `IrreflexiveProperty`, `NamedIndividual`, `NegativePropertyAssertion`, `Nothing`, `ObjectProperty`, `Ontology`, `OntologyProperty`, `ReflexiveProperty`, `Restriction`, `SymmetricProperty`, `TransitiveProperty` and `Thing`.

`owl:Class` is a subclass of `rdfs:Class`, so the `owl` `Class` kind inherits `rdfs:subClassOf` and the other class properties, and the `rdfs` `ClassRef` schema now accepts the `owl` kinds `Class`, `DataRange`, `DeprecatedClass` and `Restriction`. `rdfs:Class` and `owl:Class` are both kind `Class`, in different API groups. Use `?apiVersion=` or a prefixed alias (`owl-class`).

# Decisions (gap C)

Decided on 2026-12-04.

**OWL's domains and ranges follow OWL 2 Full.** The OWL 2 RDF-Based Semantics, which this file describes, gives these OWL classes the same extension as their RDF(S) counterparts. `tools/generate-crds.groovy` (`OWL_FULL`) reads them that way for domains and ranges:

| OWL | Read as |
|---|---|
| `owl:Thing` | `rdfs:Resource` |
| `owl:Class` | `rdfs:Class` |
| `owl:DataRange` | `rdfs:Datatype` |
| `owl:ObjectProperty`, `owl:DatatypeProperty` | `rdf:Property` |

So `owl:sameAs` (domain `owl:Thing`) can be used on any resource, and `owl:disjointWith` (range `owl:Class`) can point at a dcterms or rdfs class. Properties whose domain is `owl:ObjectProperty`, such as `owl:inverseOf`, are allowed on any property kind and rejected on a class. The OWL terms still get their own kinds; the equivalence only decides where a property may be used and what it may point at. Read literally (DL-style), `owl:sameAs` would have been limited to `owl` `Thing` kinds.

**OWL property types narrow a property that has no range.** A property typed `owl:ObjectProperty` with no `rdfs:range` takes references only (`ResourceRefs`). One typed `owl:DatatypeProperty` takes literals only (`Literals`). An explicit `rdfs:range` still wins. OWL's own `topObjectProperty` and `bottomObjectProperty` declare range `owl:Thing`, so they take `Values`. The rule matters for FOAF, PROV and the later vocabularies, where most properties have an OWL type.

# What changed in the tools

- **`ttl-to-yaml.groovy`:** a namespace IRI without its trailing `#` or `/` now names the vocabulary too. OWL's ontology subject is `<http://www.w3.org/2002/07/owl>`, without the `#`, so it's `owl:owl`, the same resource that `rdfs:isDefinedBy <…/owl#>` names. `owl:imports <http://www.w3.org/2000/01/rdf-schema>` resolves to `rdfs:rdf-schema` the same way.
- **`generate-crds.groovy`:** adds the OWL 2 Full equivalences and the property-type narrowing above. Every typed reference schema (`<X>Ref`) now also accepts an absolute IRI, not type-checked, like a CURIE. That is how a term from a vocabulary that isn't loaded is written, for example `dcterms:creator owl:equivalentProperty <http://xmlns.com/foaf/0.1/maker>`.
- **Statement index policies** (`default/ResourceIndexPolicy/`): the string columns are `varchar(512)`, and long literals (OWL and DC comments, `skos:note`) overflowed them with a SQL error. Each indexed value is now cut to its first 512 characters. The statement itself keeps the full literal.

# Effect on the other namespaces

- **Ontology headers.** A header typed `owl:Ontology` (`rdfs:rdf-schema`, `rdf:22-rdf-syntax-ns`, `xsd:XMLSchema`, `owl:owl`) is now kind `Ontology` in `owl.chthonios.org/v1`, not kind `Resource` in `rdfs.chthonios.org/v1`. The three old `Resource` copies were deleted from the service. The DC headers have no `rdf:type`, so they stay `Resource`.
- **Closed `owl` group.** Every kind gained a closed `owl` group, listing the OWL properties whose domain (read as above) applies to it.
- **References.** `owl:Ontology`, `owl:deprecated` and `owl:equivalentProperty` are now typed references. The only CURIE strings left in any namespace are `skos:note` (15, until SKOS is loaded), `grddl:namespaceTransformation` (1) and `dcterms:Extent` (1, which DCMI never declares).

The OWL section of `http-client.http` (and of `bruno/`) re-applies the reference schemas, every kind, every typed resource and every statement, and deletes the three old headers. Run it in order: in Bruno, run the collection or each folder, not the files alphabetically.

# Statements by predicate

| Predicate | Statements |
|---|---|
| `rdf:type` | 81 |
| `rdfs:isDefinedBy` | 80 |
| `rdfs:comment` | 78 |
| `rdfs:label` | 77 |
| `rdfs:domain`, `rdfs:range` | 51 each |
| `rdfs:subClassOf` | 25 |
| `rdfs:seeAlso` | 2 |
| `dc:title`, `owl:imports`, `owl:versionIRI`, `owl:versionInfo`, `grddl:namespaceTransformation` | 1 each |

# Citations

[1] [The OWL 2 Schema vocabulary (OWL 2)](http://www.w3.org/2002/07/owl#)
[2] [OWL 2 Web Ontology Language RDF-Based Semantics](http://www.w3.org/TR/owl2-rdf-based-semantics/)
[3] [OWL 2 Web Ontology Language Mapping to RDF Graphs](http://www.w3.org/TR/owl2-mapping-to-rdf/)

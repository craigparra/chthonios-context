---
okf_version: "0.3"
type: Reference
title: The owl namespace (OWL 2)
description: The OWL 2 vocabulary in chthonios - ontology headers, OWL classes and property types, equivalence and restrictions - the kinds deployed in the owl namespace, and how OWL property types give most reference terms their kinds.
tags: [owl, ontology, rdfs, class, property, vocabulary, namespace, chthonios]
status: draft
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-12-04T00:00:00Z
sources:
  - id: owl-ns
    resource: http://www.w3.org/2002/07/owl#
    title: The OWL 2 Schema vocabulary (OWL 2)
  - id: owl2-rdf-based
    resource: http://www.w3.org/TR/owl2-rdf-based-semantics/
    title: OWL 2 Web Ontology Language RDF-Based Semantics
  - id: owl2-mapping
    resource: http://www.w3.org/TR/owl2-mapping-to-rdf/
    title: OWL 2 Web Ontology Language Mapping to RDF Graphs
---

Part of the [chthonios context reference](../context/index.md). The ingested Turtle is [`index.ttl`](index.ttl). Its current statements can be browsed as a graph in [`index.html`](index.html).

OWL 2 is the ontology layer above [RDFS](../rdfs/index.md). It adds ontology headers (`owl:Ontology`, `owl:imports`, `owl:versionInfo`), typed properties (`ObjectProperty`, `DatatypeProperty`, `AnnotationProperty`), property characteristics (`TransitiveProperty`, `SymmetricProperty`, `FunctionalProperty`, ...), equivalence and identity (`equivalentClass`, `equivalentProperty`, `sameAs`), disjointness, and class expressions (`Restriction`, `unionOf`, `intersectionOf`).

# Where it fits

Most reference vocabularies type their terms with OWL, so OWL's kinds hold most of the terms in the context base:
- Every ontology header is kind `Ontology`.
- The classes of [`skos`](../skos/index.md), [`foaf`](../foaf/index.md), [`prov`](../prov/index.md), [`time`](../time/index.md), [`vcard`](../vcard/index.md), [`org`](../org/index.md), [`dcat`](../dcat/index.md), [`rfc`](../rfc/index.md), [`bcp14`](../bcp14/index.md) and [`bibo`](../bibo/index.md) are kind `Class` in `owl.chthonios.org/v1`.
- Their properties are `ObjectProperty`, `DatatypeProperty`, `AnnotationProperty` or a more specific characteristic kind.

In your own data, OWL properties such as `owl.sameAs`, `owl.equivalentClass` and `owl.versionInfo` can link and annotate resources. chthonios doesn't reason over them.

# What's deployed

| Resources | Kind | Count | Query |
|---|---|---|---|
| Kinds in `owl.chthonios.org/v1` | `CustomResourceDefinition` | 26 | [list](../../kinds/CustomResourceDefinition?w=name%20like%20owl-chthonios-org-v1%25&offset=0&limit=25) |
| Classes | `Class` (`rdfs.chthonios.org/v1`) for 24, `Class` (`owl.chthonios.org/v1`) for `Thing` and `Nothing` | 26 | [rdfs Class](../../namespaces/owl/Class?apiVersion=rdfs.chthonios.org/v1&offset=0&limit=25), [owl Class](../../namespaces/owl/Class?apiVersion=owl.chthonios.org/v1&offset=0&limit=25) |
| Properties | 40 `Property` (`rdf`), 5 `AnnotationProperty`, 2 each of `ObjectProperty`, `DatatypeProperty` and `OntologyProperty` (`owl`) | 51 | [Property](../../namespaces/owl/Property?apiVersion=rdf.chthonios.org/v1&offset=0&limit=25), [AnnotationProperty](../../namespaces/owl/AnnotationProperty?apiVersion=owl.chthonios.org/v1&offset=0&limit=25), [DatatypeProperty](../../namespaces/owl/DatatypeProperty?apiVersion=owl.chthonios.org/v1&offset=0&limit=25), [ObjectProperty](../../namespaces/owl/ObjectProperty?apiVersion=owl.chthonios.org/v1&offset=0&limit=25), [OntologyProperty](../../namespaces/owl/OntologyProperty?apiVersion=owl.chthonios.org/v1&offset=0&limit=25) |
| The ontology `owl` | `Ontology` | 1 | [get](../../namespaces/owl/Ontology/owl?apiVersion=owl.chthonios.org/v1) |
| Statements | `Statement` (`context.chthonios.org/v1`) | 450 | [list](../../namespaces/owl/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) |
| The graph view `index-html`, and the Statements describing it (not counted above) | `Document` (`bibo.chthonios.org/v1`), `Statement` | 1 + 9 | [index.html](index.html), [get](../../namespaces/owl/Document/index-html?apiVersion=bibo.chthonios.org/v1), [statements](../../kinds/Statement?apiVersion=context.chthonios.org/v1&w=subject%20=%20bibo.chthonios.org/v1/owl/Document/index-html) |

Each query link lists with `apiVersion` (required: kind names repeat across vocabularies) and pages with `offset` and `limit`. Raise `offset` by `limit` for the next page.

The kinds are `AllDifferent`, `AllDisjointClasses`, `AllDisjointProperties`, `Annotation`, `AnnotationProperty`, `AsymmetricProperty`, `Axiom`, `Class`, `DataRange`, `DatatypeProperty`, `DeprecatedClass`, `DeprecatedProperty`, `FunctionalProperty`, `InverseFunctionalProperty`, `IrreflexiveProperty`, `NamedIndividual`, `NegativePropertyAssertion`, `Nothing`, `ObjectProperty`, `Ontology`, `OntologyProperty`, `ReflexiveProperty`, `Restriction`, `SymmetricProperty`, `TransitiveProperty` and `Thing`.

`owl:Class` is a subclass of `rdfs:Class`, so the `owl` `Class` kind has every `rdfs` class property, and a reference whose range is `rdfs:Class` accepts an `owl` `Class`. `rdfs` `Class` and `owl` `Class` are different kinds with the same name, so always give the `apiVersion`.

# How OWL is read

**Domains and ranges follow OWL 2 Full.** For deciding where a property may be used and what it may point at, these OWL classes are read as their RDF(S) counterparts:

| OWL | Read as |
|---|---|
| `owl:Thing` | `rdfs:Resource` |
| `owl:Class` | `rdfs:Class` |
| `owl:DataRange` | `rdfs:Datatype` |
| `owl:ObjectProperty`, `owl:DatatypeProperty` | `rdf:Property` |

So `owl:sameAs` (domain `owl:Thing`) can be used on any resource, and `owl:disjointWith` (range `owl:Class`) can point at any class.

**Property types narrow a property with no range.** An `owl:ObjectProperty` with no `rdfs:range` takes references only. An `owl:DatatypeProperty` with no range takes literals only. An explicit `rdfs:range` still decides.

**A term takes its most specific type.** FOAF types `foaf:knows` as both `rdf:Property` and `owl:ObjectProperty`, so it's kind `ObjectProperty`. SKOS's `skos:related` is `SymmetricProperty`. Its other types stay in `spec.rdf.type`.

**Class expressions are embedded.** An anonymous `owl:Restriction` or `owl:unionOf` is a blank node in RDF. It's held inside the value that uses it, as a map of prefix groups, and an RDF list is held as `{'@list': [...]}`. For example, `skos:member`'s range:

```yaml
rdfs:
  range: { rdf: { type: "owl:Class" }, owl: { unionOf: { "@list": [ "skos:Concept", "skos:Collection" ] } } }
```

**Axiom annotations are statements about statements.** An `owl:Axiom` that annotates a triple becomes a Statement whose subject is that triple's Statement (see [`prov`](../prov/index.md)).

# Using it

```yaml
apiVersion: owl.chthonios.org/v1
kind: Ontology
metadata:
  name: acme-model
  namespace: acme
spec:
  dcterms:
    title: { value: Acme domain model, language: en }
  owl:
    versionInfo: "1.0"
    imports: { namespace: org, apiVersion: owl.chthonios.org/v1, kind: Ontology, name: org }
```

# Citations

[1] [The OWL 2 Schema vocabulary (OWL 2)](http://www.w3.org/2002/07/owl#)
[2] [OWL 2 Web Ontology Language RDF-Based Semantics](http://www.w3.org/TR/owl2-rdf-based-semantics/)
[3] [OWL 2 Web Ontology Language Mapping to RDF Graphs](http://www.w3.org/TR/owl2-mapping-to-rdf/)

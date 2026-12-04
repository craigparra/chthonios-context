---
okf_version: "0.3"
type: Reference
title: The rdfs namespace (RDF Schema)
description: The W3C RDF Schema vocabulary in chthonios - classes, class and property hierarchies, domains, ranges, labels and comments - the kinds and terms deployed in the rdfs namespace, and how RDFS underpins every other reference vocabulary.
tags: [rdfs, rdf, schema, class, property, vocabulary, namespace, chthonios]
status: draft
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-12-04T00:00:00Z
sources:
  - id: rdfs-ns
    resource: http://www.w3.org/2000/01/rdf-schema#
    title: The RDF Schema vocabulary (RDFS)
  - id: rdf12-drafts
    resource: https://github.com/w3c/rdf-schema/tree/main/ns
    title: RDF Working Group RDF 1.2 vocabulary drafts
  - id: rdf12-schema
    resource: https://www.w3.org/TR/rdf12-schema/
    title: RDF 1.2 Schema
---

Part of the [chthonios context reference](../context/index.md). The ingested Turtle is [`index.ttl`](index.ttl). Its current statements can be browsed as a graph in [`index.html`](index.html).

RDF Schema is the W3C vocabulary for describing classes and properties: `rdfs:Class`, `rdfs:subClassOf`, `rdfs:subPropertyOf`, `rdfs:domain`, `rdfs:range`, `rdfs:label` and `rdfs:comment`.

# Where it fits

RDFS is the schema layer. Every other reference vocabulary uses it to describe its own terms, and the generated kinds come from its facts. A class becomes a kind, `rdfs:subClassOf` decides which properties a kind inherits, and `rdfs:domain` and `rdfs:range` decide which properties a kind accepts and what they may point at.

| Layer | Vocabulary | Namespace |
|---|---|---|
| Data model | RDF | [`rdf`](../rdf/index.md) |
| Schema | **RDFS** | `rdfs` (this namespace) |
| Ontology | OWL 2 | [`owl`](../owl/index.md) |
| Metadata | DCMI Terms | [`dcterms`](../dcterms/index.md) |
| Domain vocabularies | SKOS, FOAF, PROV-O, Time, vCard, ORG, DCAT, BIBO, ... | see the [index](../context/index.md#reference-namespaces) |

RDF and RDFS define each other. `rdf:type` has domain `rdfs:Resource`, `rdf:Property` is an `rdfs:Class`, and `rdfs:subPropertyOf` has domain and range `rdf:Property`. So statements in `rdfs` point at `rdf` terms, and the other way round.

The source is the RDF 1.2 working draft. It keeps every RDF 1.1 term and adds `rdfs:Proposition`, the range of `rdf:reifies`, which is how RDF 1.2 makes statements about statements.

# What's deployed

| Resources | Kind | Count | Query |
|---|---|---|---|
| Kinds in `rdfs.chthonios.org/v1` | `CustomResourceDefinition` | 6: `Resource`, `Class`, `Datatype`, `Container`, `ContainerMembershipProperty`, `Proposition` | [list](../../kinds/CustomResourceDefinition?w=name%20like%20rdfs-chthonios-org-v1%25&offset=0&limit=25) |
| Classes | `Class` (`rdfs.chthonios.org/v1`) | 7 | [list](../../namespaces/rdfs/Class?apiVersion=rdfs.chthonios.org/v1&offset=0&limit=25) |
| Properties | `Property` (`rdf.chthonios.org/v1`) | 9 | [list](../../namespaces/rdfs/Property?apiVersion=rdf.chthonios.org/v1&offset=0&limit=25) |
| The ontology `rdf-schema` | `Ontology` (`owl.chthonios.org/v1`) | 1 | [get](../../namespaces/rdfs/Ontology/rdf-schema?apiVersion=owl.chthonios.org/v1) |
| Statements | `Statement` (`context.chthonios.org/v1`) | 91 | [list](../../namespaces/rdfs/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) |
| The graph view `index-html`, and the Statements describing it (not counted above) | `Document` (`bibo.chthonios.org/v1`), `Statement` | 1 + 9 | [index.html](index.html), [get](../../namespaces/rdfs/Document/index-html?apiVersion=bibo.chthonios.org/v1), [statements](../../kinds/Statement?apiVersion=context.chthonios.org/v1&w=subject%20=%20bibo.chthonios.org/v1/rdfs/Document/index-html) |

Each query link lists with `apiVersion` (required: kind names repeat across vocabularies) and pages with `offset` and `limit`. Raise `offset` by `limit` for the next page.

`rdfs` `Resource` is the root kind for RDF data. It's separate from the built-in `iac.chthonios.org/v1` `Resource`, so always give its `apiVersion`. `rdfs` `Class` and `owl` `Class` are both kind `Class`, in different API groups. Datatypes, such as the [`xsd`](../xsd/index.md) ones, are stored as kind `Datatype`.

## Classes

| Name | Subclass of | Meaning |
|---|---|---|
| `Resource` | | Everything. The root class. |
| `Class` | `rdfs:Resource` | The class of classes. |
| `Literal` | `rdfs:Resource` | Literal values, such as strings and integers. |
| `Datatype` | `rdfs:Class` | Datatypes. Every datatype is a class of literals. |
| `Container` | `rdfs:Resource` | Containers (`rdf:Bag`, `rdf:Seq`, `rdf:Alt`). |
| `ContainerMembershipProperty` | `rdf:Property` | `rdf:_1`, `rdf:_2`, ..., all sub-properties of `rdfs:member`. |
| `Proposition` | `rdfs:Resource` | Propositions, the range of `rdf:reifies`. New in RDF 1.2. |

## Properties

| Name | Domain | Range | Meaning |
|---|---|---|---|
| `subClassOf` | `rdfs:Class` | `rdfs:Class` | The subject is a subclass of a class. |
| `subPropertyOf` | `rdf:Property` | `rdf:Property` | The subject is a sub-property of a property. |
| `domain` | `rdf:Property` | `rdfs:Class` | A class that every subject of the property belongs to. |
| `range` | `rdf:Property` | `rdfs:Class` | A class that every value of the property belongs to. |
| `label` | `rdfs:Resource` | `rdfs:Literal` | A human-readable name. |
| `comment` | `rdfs:Resource` | `rdfs:Literal` | A description. |
| `seeAlso` | `rdfs:Resource` | `rdfs:Resource` | Further information about the subject. |
| `isDefinedBy` | `rdfs:Resource` | `rdfs:Resource` | The definition of the subject. A sub-property of `seeAlso`. |
| `member` | `rdfs:Resource` | `rdfs:Resource` | A member of the subject. |

Because `label`, `comment`, `seeAlso` and `isDefinedBy` have domain `rdfs:Resource`, every kind in every vocabulary accepts them in its `spec.rdfs` group.

# How RDFS facts shape the kinds

| RDFS | Effect on a kind |
|---|---|
| Class `X` in vocabulary `p` | Kind `X` in `p.chthonios.org/v1` |
| `rdfs:subClassOf` (transitively) | The kind includes every super-class's properties, and the CRD annotations `<prefix>.chthonios.org/class` and `<prefix>.chthonios.org/super-classes` name the class and its super-classes |
| `rdfs:domain` | The property appears in the `spec.<prefix>` group of each kind in its domain (no domain means every kind) |
| `rdfs:range rdfs:Literal`, or a datatype | The value is a literal: a scalar, `{value, language}` or `{value, datatype}` |
| `rdfs:range` a class | The value is a reference to a resource of that kind or a subclass, or a CURIE or IRI |
| `rdfs:range rdfs:Resource`, or none | The value is a literal or any reference |
| No cardinality | One value or a non-empty array |

The facts are data, not rules. chthonios doesn't run RDFS entailment. A kind's schema is closed for every loaded vocabulary, the way a SHACL shape would be. In RDFS, by contrast, a domain or range would only let a reasoner infer a type.

# Container membership properties

Names can't start with `_`, so `rdf:_n` is held under the name of the container it's used in:

| RDF | chthonios name | Used in |
|---|---|---|
| `rdf:_n` | `seq_n` (`seq_1`, `seq_2`, ...) | `rdf:Seq`, where position means order |
| `rdf:_n` | `alt_n` (`alt_1`, `alt_2`, ...) | `rdf:Alt`, where `alt_1` is the default |

Each one keeps its RDF name in `rdfs:label` (`"_1"`) and is an `rdfs:subPropertyOf rdfs:member`. A bag's items use `rdfs:member` directly. Create `seq_n` and `alt_n` only up to the largest position you use. For ordered values, an RDF list (`{'@list': [...]}`) is usually simpler.

# Citations

[1] [The RDF Schema vocabulary (RDFS)](http://www.w3.org/2000/01/rdf-schema#)
[2] [RDF Working Group RDF 1.2 vocabulary drafts](https://github.com/w3c/rdf-schema/tree/main/ns)
[3] [RDF 1.2 Schema](https://www.w3.org/TR/rdf12-schema/)

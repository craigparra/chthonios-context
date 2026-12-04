---
okf_version: "0.3"
type: Reference
title: The rdf namespace (RDF Concepts vocabulary)
description: The W3C RDF vocabulary (RDF 1.2 draft) in chthonios - rdf:type, rdf:Property, lists, containers, rdf:Statement and the RDF 1.2 reification terms - the kinds and terms deployed in the rdf namespace, and how rdf:Statement relates to the context Statement.
tags: [rdf, rdfs, statement, reification, list, vocabulary, namespace, chthonios]
status: draft
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-12-04T00:00:00Z
sources:
  - id: rdf-ns
    resource: http://www.w3.org/1999/02/22-rdf-syntax-ns#
    title: The RDF Concepts Vocabulary (RDF)
  - id: rdf12-drafts
    resource: https://github.com/w3c/rdf-schema/tree/main/ns
    title: RDF Working Group RDF 1.2 vocabulary drafts
  - id: rdf12-concepts
    resource: https://www.w3.org/TR/rdf12-concepts/
    title: RDF 1.2 Concepts and Abstract Syntax
---

Part of the [chthonios context reference](../context/index.md). The ingested Turtle is [`index.ttl`](index.ttl). Its current statements can be browsed as a graph in [`index.html`](index.html).

The RDF vocabulary holds the data model's own terms: `rdf:type`, `rdf:Property`, lists (`rdf:List`, `rdf:first`, `rdf:rest`, `rdf:nil`), containers (`rdf:Bag`, `rdf:Seq`, `rdf:Alt`), `rdf:Statement`, and the datatypes `rdf:langString`, `rdf:HTML`, `rdf:XMLLiteral` and `rdf:JSON`.

# Where it fits

RDF is the bottom layer, and it pairs with [`rdfs`](../rdfs/index.md): each is defined in terms of the other. Two of its terms matter everywhere:

- **`rdf:type`**: a resource's kind is its main type. `spec.rdf.type` lists any additional classes.
- **`rdf:Property`**: plain RDF properties, such as most Dublin Core terms, are kind `Property` in `rdf.chthonios.org/v1`. OWL properties have more specific kinds in [`owl`](../owl/index.md).

The source is the RDF 1.2 working draft. Compared with RDF 1.1 it adds:
- **Triple terms and reification:** `rdf:reifies` (range `rdfs:Proposition`), and `rdf:PropositionForm` with `propositionFormSubject`, `propositionFormPredicate` and `propositionFormObject`.
- **Text direction:** `rdf:dirLangString`.
- **JSON-LD terms:** `rdf:JSON`, `rdf:CompoundLiteral`, `rdf:language` and `rdf:direction`.
- **Version identifiers:** `rdf:version-1.0`, `1.1`, `1.2` and `1.2-basic`.

# What's deployed

| Resources | Kind | Count | Query |
|---|---|---|---|
| Kinds in `rdf.chthonios.org/v1` | `CustomResourceDefinition` | 8: `Property`, `Statement`, `Bag`, `Seq`, `Alt`, `List`, `CompoundLiteral`, `PropositionForm` | [list](../../kinds/CustomResourceDefinition?w=name%20like%20rdf-chthonios-org-v1%25&offset=0&limit=25) |
| Classes | `Class` (`rdfs.chthonios.org/v1`) | 8 | [list](../../namespaces/rdf/Class?apiVersion=rdfs.chthonios.org/v1&offset=0&limit=25) |
| Datatypes | `Datatype` (`rdfs.chthonios.org/v1`) | 6: `HTML`, `langString`, `dirLangString`, `PlainLiteral`, `XMLLiteral`, `JSON` | [list](../../namespaces/rdf/Datatype?apiVersion=rdfs.chthonios.org/v1&offset=0&limit=25) |
| Properties | `Property` (`rdf.chthonios.org/v1`) | 13 | [list](../../namespaces/rdf/Property?apiVersion=rdf.chthonios.org/v1&offset=0&limit=25) |
| `nil` | `List` | 1, the empty list | [get](../../namespaces/rdf/List/nil?apiVersion=rdf.chthonios.org/v1) |
| Version identifiers | `Resource` (`rdfs.chthonios.org/v1`) | 4 | [list](../../namespaces/rdf/Resource?apiVersion=rdfs.chthonios.org/v1&offset=0&limit=25) |
| The ontology `22-rdf-syntax-ns` | `Ontology` (`owl.chthonios.org/v1`) | 1 | [get](../../namespaces/rdf/Ontology/22-rdf-syntax-ns?apiVersion=owl.chthonios.org/v1) |
| Statements | `Statement` (`context.chthonios.org/v1`) | 182 | [list](../../namespaces/rdf/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) |
| The graph view `index-html`, and the Statements describing it (not counted above) | `Document` (`bibo.chthonios.org/v1`), `Statement` | 1 + 9 | [index.html](index.html), [get](../../namespaces/rdf/Document/index-html?apiVersion=bibo.chthonios.org/v1), [statements](../../kinds/Statement?apiVersion=context.chthonios.org/v1&w=subject%20=%20bibo.chthonios.org/v1/rdf/Document/index-html) |

Each query link lists with `apiVersion` (required: kind names repeat across vocabularies) and pages with `offset` and `limit`. Raise `offset` by `limit` for the next page.

| Kind | Its own properties |
|---|---|
| `Property` | `rdfs:subPropertyOf`, `rdfs:domain`, `rdfs:range` |
| `Statement` | `rdf:subject`, `rdf:predicate`, `rdf:object` |
| `Bag`, `Seq`, `Alt` | none (they're `rdfs:Container`s) |
| `List` | `rdf:first`, `rdf:rest` (`rest` must reference a `List`) |
| `CompoundLiteral` | `rdf:language`, `rdf:direction` |
| `PropositionForm` | `propositionFormSubject`, `propositionFormPredicate` (a `Property`), `propositionFormObject` |

The datatypes have no kind: their instances are literal values, which have no names. A property whose range is one of them takes a literal.

# rdf:Statement and the context Statement

`rdf:Statement` describes a triple without asserting it (RDF reification). It's kind `Statement` in `rdf.chthonios.org/v1`, with `spec.rdf.subject`, `predicate` and `object`. The graph's own edges are the other `Statement` kind, in `context.chthonios.org/v1`. Those assert their triple, take an optional context and can themselves be described.

A bare `Statement` is ambiguous between the two, so always give the `apiVersion`. The [context index](../context/index.md#statements) explains the differences and the collision.

# Names that differ from RDF

| RDF | chthonios | Why |
|---|---|---|
| `rdf:version-1.2` | `version-1_2` | Names can't contain `.`. The RDF form is in `rdfs:label` (`"1.2"`). |
| `<http://www.w3.org/1999/02/22-rdf-syntax-ns#>` | `rdf/22-rdf-syntax-ns` | The ontology is the namespace IRI itself, named after its last path segment. |
| `rdf:_1`, `rdf:_2`, ... | `seq_n`, `alt_n` | Names can't start with `_`. See [`rdfs`](../rdfs/index.md#container-membership-properties). |

# Using RDF terms

A list value, with order kept:

```yaml
spec:
  bibo:
    authorList: { '@list': [ { namespace: acme, apiVersion: foaf.chthonios.org/v1, kind: Person, name: alice },
                             { namespace: acme, apiVersion: foaf.chthonios.org/v1, kind: Person, name: bob } ] }
```

An extra type alongside the kind:

```yaml
apiVersion: foaf.chthonios.org/v1
kind: Person
metadata: { name: alice, namespace: acme }
spec:
  rdf:
    type: { namespace: prov, apiVersion: owl.chthonios.org/v1, kind: Class, name: Agent }
```

# Citations

[1] [The RDF Concepts Vocabulary (RDF)](http://www.w3.org/1999/02/22-rdf-syntax-ns#)
[2] [RDF Working Group RDF 1.2 vocabulary drafts](https://github.com/w3c/rdf-schema/tree/main/ns)
[3] [RDF 1.2 Concepts and Abstract Syntax](https://www.w3.org/TR/rdf12-concepts/)

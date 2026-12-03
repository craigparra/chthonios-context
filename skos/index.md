---
okf_version: "0.3"
type: Reference
title: The skos and skosxl namespaces (SKOS and SKOS-XL)
description: How chthonios holds the SKOS vocabulary for concept schemes and its SKOS-XL label extension, how blank nodes are embedded (gap B), and the converter and generator changes they needed.
tags: [skos, skosxl, concept, taxonomy, thesaurus, blank-node, vocabulary, namespace, chthonios]
status: draft
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-12-04T00:00:00Z
verified:
  - by: claude-code/claude-opus-5-5
    at: 2026-12-04T00:00:00Z
sources:
  - id: skos-ns
    resource: http://www.w3.org/2004/02/skos/core#
    title: SKOS Vocabulary
  - id: skosxl-ns
    resource: http://www.w3.org/2008/05/skos-xl#
    title: SKOS XL Vocabulary
  - id: skos-reference
    resource: http://www.w3.org/TR/skos-reference/
    title: SKOS Simple Knowledge Organization System Reference
  - id: json-ld-lists
    resource: https://www.w3.org/TR/json-ld11/#lists
    title: JSON-LD 1.1, Lists
---

SKOS describes concept schemes: thesauri, taxonomies, classification schemes and subject heading lists. A `skos:Concept` has labels (`prefLabel`, `altLabel`, `hiddenLabel`), documentation notes (`definition`, `scopeNote`, ...) and links to other concepts (`broader`, `narrower`, `related`, and the `*Match` mapping properties). SKOS-XL makes labels resources of their own (`skosxl:Label`).

| Prefix | Namespace IRI | chthonios namespace | Triples | Kinds | Typed resources |
|---|---|---|---|---|---|
| `skos` | `http://www.w3.org/2004/02/skos/core#` | `skos` | 254 | `Concept`, `ConceptScheme`, `Collection`, `OrderedCollection` | 4 classes, 28 properties, the ontology `skos:core` |
| `skosxl` | `http://www.w3.org/2008/05/skos-xl#` | `skosxl` | 60 | `Label` | 1 class, 5 properties, the ontology `skosxl:skos-xl` |

The sources are `org/w3c/skos.ttl` and `org/w3c/skos-xl.ttl`, unchanged. On 2026-12-04 everything validated (`tools/validate.py`, 93 checks) and was applied to the local chthonios service through the Bruno collection. `skosxl/index.md` points here.

The SKOS classes are typed `owl:Class`, so their instances are kind `Class` in `owl.chthonios.org/v1`. The properties are `owl` `ObjectProperty` (17 in SKOS, 4 in SKOS-XL), `AnnotationProperty` (10, the label and note properties) and `DatatypeProperty` (`skos:notation`, `skosxl:literalForm`).

# Blank nodes (gap B): embedded

Decided on 2026-12-04. Blank nodes in these vocabularies are anonymous structure owned by one triple: OWL class expressions, restrictions and RDF lists. They aren't data anyone refers to on their own. So `tools/ttl-to-yaml.groovy` embeds each one in the value that uses it, following Turtle's `[ ... ]` and JSON-LD:

- **A blank node** becomes a map of prefix groups, the same shape as a `spec`.
- **An RDF list** (`rdf:first`/`rdf:rest` … `rdf:nil`) becomes `{'@list': [...]}`. A plain array already means several values of a property, so a list needs a marker.

SKOS has one of each:

```yaml
# skos:member rdfs:range [ a owl:Class ; owl:unionOf ( skos:Concept skos:Collection ) ]
rdfs:
  range: {"rdf":{"type":"owl:Class"},"owl":{"unionOf":{"@list":["skos:Concept","skos:Collection"]}}}

# skosxl:Label rdfs:subClassOf [ a owl:Restriction ; owl:onProperty skosxl:literalForm ; owl:cardinality 1 ]
rdfs:
  subClassOf: {"rdf":{"type":"owl:Restriction"},"owl":{"onProperty":"skosxl:literalForm","cardinality":{"value":"1","datatype":"xsd:nonNegativeInteger"}}}
```

The 9 triples inside these blank nodes (6 in SKOS, 3 in SKOS-XL) become part of their parent's value. They aren't resources or statements of their own, which is why `skos/statements.yaml` has 248 statements for 254 triples, and `skosxl/statements.yaml` 57 for 60. The parent statement's object is the embedded node: `member-rdfs-range` and `Label-rdfs-subClassOf`.

**Schemas.** `rdfs/schemas.yaml` adds `Node` (prefix groups whose values are `Values`) and `List` (`{'@list': [Value, ...]}`). Every reference schema, the generic `ResourceRef` and the typed `<X>Ref`s, accepts either one, so an anonymous class can be a range or a super-class. The `Statement` CRD's `object` accepts them too. A `Node` can't be confused with a `ResourceReference`, whose values are strings, or with a literal (`{value, ...}`). A `List` has the single key `@list`.

**Limits:**
- An embedded node's contents aren't checked against the kind of its `rdf:type`: validation stops at the node.
- An index column holds an embedded object only as its Map text, cut to 512 characters.
- The generator reads no range, domain or super-class out of an embedded node. A range that's an anonymous union, such as `skos:member`'s, is treated as no range: `skos:member` is an `owl:ObjectProperty`, so it takes any reference.
- A blank node used more than once, or a cycle, stops the conversion with an error. If a later vocabulary needs that, add naming as a fallback then.

# Other changes

- **Prefixes.** The SKOS files use SPARQL-style `PREFIX` lines, and write DCMI Terms as `dct:`. `ttl-to-yaml.groovy` now reads `PREFIX` as well as `@prefix`. It also applies the canonical prefixes in `tools/prefixes.yaml`, one per namespace IRI, in place of a file's own, so `dct:title` becomes `dcterms:title`. Add a line there before loading a new vocabulary. Re-running every earlier vocabulary with these changes produced no differences.
- **Inherited ranges and domains.** A property with no `rdfs:range` or `rdfs:domain` of its own now takes the nearest one declared on a super-property (RDFS rules rdfs7 with rdfs2/rdfs3). So `skos:prefLabel`, `altLabel` and `hiddenLabel` (sub-properties of `rdfs:label`) take literals only. And `broader`, `narrower`, `related` and the `*Match` properties (sub-properties of `skos:semanticRelation`) need a `skos:Concept` subject and object. Only SKOS properties changed.
- **OWL property types** (gap C) at work: `skos:notation` is an `owl:DatatypeProperty` with no range, so it takes literals only.
- **`dc` statements.** The 15 `skos:note` predicates on the DC 1.1 elements are now typed references.

# Using SKOS for your own schemes

A concept is a `skos` `Concept` in any namespace:

```yaml
apiVersion: skos.chthonios.org/v1
kind: Concept
metadata:
  name: sales
  namespace: context
spec:
  skos:
    prefLabel: { value: Sales, language: en }
    broader: { namespace: context, apiVersion: skos.chthonios.org/v1, kind: Concept, name: finance }
    inScheme: { namespace: context, apiVersion: skos.chthonios.org/v1, kind: ConceptScheme, name: departments }
```

`tools/validate.py` checks examples like this one. It also rejects `inScheme` pointing at a `Concept`, and a reference as a `prefLabel`.

# Citations

[1] [SKOS Vocabulary](http://www.w3.org/2004/02/skos/core#)
[2] [SKOS XL Vocabulary](http://www.w3.org/2008/05/skos-xl#)
[3] [SKOS Simple Knowledge Organization System Reference](http://www.w3.org/TR/skos-reference/)
[4] [JSON-LD 1.1: Lists](https://www.w3.org/TR/json-ld11/#lists)

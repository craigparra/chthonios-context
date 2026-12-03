---
okf_version: "0.3"
type: Reference
title: The rdfs namespace and the RDF Schema vocabulary
description: How the chthonios `rdfs` namespace holds the W3C RDF Schema (RDFS) vocabulary as Resource and Statement documents, where RDFS sits among the other semantic web vocabularies, and which namespaces it depends on.
tags: [rdf, rdfs, owl, dcterms, vocabulary, namespace, chthonios, statement]
status: draft
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-12-03T00:00:00Z
verified:
  - by: claude-code/claude-opus-5-5
    at: 2026-12-03T00:00:00Z
sources:
  - id: rdfs-ns
    resource: http://www.w3.org/2000/01/rdf-schema#
    title: The RDF Schema vocabulary (RDFS)
  - id: rdf-ns
    resource: http://www.w3.org/1999/02/22-rdf-syntax-ns#
    title: The RDF Concepts Vocabulary (RDF)
  - id: rdf12-drafts
    resource: https://github.com/w3c/rdf-schema/tree/main/ns
    title: RDF Working Group RDF 1.2 vocabulary drafts
  - id: owl-ns
    resource: http://www.w3.org/2002/07/owl#
    title: The OWL 2 Schema vocabulary (OWL 2)
  - id: dcterms
    resource: http://purl.org/dc/terms/
    title: DCMI Metadata Terms
---

The `rdfs` namespace holds the RDF Schema vocabulary, the W3C vocabulary for describing classes and properties. It's the first vocabulary loaded into chthonios. RDF, OWL and Dublin Core come next, and the namespaces for them are already declared in `default/Namespace/index.yaml`.

On 2026-12-03, `rdfs/resources.yaml` parsed as 17 `Resource` documents and `rdfs/statements.yaml` as 91 `Statement` documents. Both match the 91 triples in `rdfs/index.ttl`. These documents haven't yet been applied to a chthonios service.

# Files

| File | Contents |
|---|---|
| `rdfs/index.ttl` | The source: the RDFS vocabulary in Turtle. 17 subjects and 91 triples. |
| `rdfs/resources.yaml` | One `Resource` (`iac.chthonios.org/v1`) per Turtle subject. The node view. |
| `rdfs/statements.yaml` | One `Statement` (`context.chthonios.org/v1`) per Turtle triple. The edge view. Its references point at the typed resources (`classes.yaml`, `properties.yaml`, `instances.yaml`), not at `resources.yaml`. |
| `rdfs/schemas.yaml` | Shared `ResourceSchema`s for RDF values: references, literals, values, CURIEs and IRIs. Used by every vocabulary. Written by hand. |
| `rdfs/ref-schemas.yaml` | Reference schemas for the RDFS range classes (`ClassRef(s)`, `PropositionRef(s)`). Generated. |
| `rdfs/CustomResourceDefinitions.yaml` | One CRD per RDFS class: a chthonios kind for each class. Generated. |
| `rdfs/classes.yaml` | The 7 RDFS classes as instances of kind `Class`. Generated. |
| `rdfs/properties.yaml` | The 9 RDFS properties as instances of kind `Property` (`rdf.chthonios.org/v1`). Generated. |
| `rdfs/instances.yaml` | The ontology `rdf-schema`, as kind `Resource`. Generated. |
| `rdfs/examples.yaml` | Hand-written samples, including `seq_1` and `alt_1`. `Class`, `Datatype` and `rdf-schema` duplicate generated instances, so apply one or the other. |
| `tools/ttl-to-yaml.groovy` | Converts the Turtle into `resources.yaml` and `statements.yaml`. |
| `tools/generate-crds.groovy` | Generates the CRDs, reference schemas and instance files. |
| `rdfs/index.md` | This file. |

# Where RDFS sits in the semantic web

The semantic web vocabularies build on each other in layers. Each layer uses the terms of the layer below to define its own:

| Layer | Vocabulary | Namespace | What it adds | chthonios namespace |
|---|---|---|---|---|
| Data model | RDF | `http://www.w3.org/1999/02/22-rdf-syntax-ns#` | Triples, `rdf:type`, `rdf:Property`, lists, containers, reification (`rdf:reifies` in 1.2) | `rdf` (`rdf`) |
| Schema | **RDFS** | `http://www.w3.org/2000/01/rdf-schema#` | Classes, class and property hierarchies, domains and ranges, labels and comments | **`rdfs`** (this namespace) |
| Ontology | OWL 2 | `http://www.w3.org/2002/07/owl#` | Equivalence, disjointness, cardinality, property characteristics, ontology headers (`owl:Ontology`) | `owl` (declared, empty) |
| Validation | SHACL | `http://www.w3.org/ns/shacl#` | Shapes that data must conform to (a closed-world check, unlike RDFS and OWL) | not declared |
| Metadata | DCMI Terms | `http://purl.org/dc/terms/` | Title, creator, date, licence and other descriptive properties | `dcterms`, with `dc`, `dcam` and `dcmitype` |

RDF and RDFS define each other. `rdf:type` has `rdfs:domain rdfs:Resource`, `rdfs:Class` is itself an `rdfs:Class`, and `rdfs:subClassOf` has `rdfs:Class` as both domain and range. That's why some statements in this namespace point at `rdf` resources and the RDF vocabulary will point back at `rdfs` resources. Neither namespace makes sense on its own.

RDFS terms also turn up in every vocabulary above it. OWL, SHACL, SKOS, Dublin Core, schema.org and the rest all use `rdfs:label`, `rdfs:comment`, `rdfs:subClassOf`, `rdfs:domain` and `rdfs:range` to describe their own terms. Loading RDFS first gives every later namespace something to refer to.

## Version

`rdfs/index.ttl` is the RDF 1.2 working draft from the RDF Working Group repository, not the RDF 1.1 file the namespace URL serves. It keeps every RDF 1.1 term and adds one: `rdfs:Proposition`, the class of propositions. RDF 1.2 uses it as the range of `rdf:reifies`, which is how statements about statements work in RDF 1.2. That's relevant here because chthonios `Statement` documents are themselves resources that can be described.

## Vocabulary, not rules

The documents declare terms. They don't make chthonios infer anything. The RDFS entailment rules (`rdfs1`–`rdfs13` in the RDF Semantics specification) say, for example, that if `rdfs:Datatype rdfs:subClassOf rdfs:Class`, every datatype is also a class. Applying those rules is a job for a reasoner or a chthonios rule set (`RuleSet` is an aliased kind), not for these files.

# How Turtle maps to chthonios resources

| Turtle | chthonios |
|---|---|
| Prefix (`rdfs:`, `rdf:`, `owl:`, `dcterms:`) | A `Namespace` named after the prefix |
| Term IRI (`rdfs:subClassOf`) | `namespace: rdfs`, `kind: Resource`, `name: subClassOf` |
| Ontology IRI `<http://www.w3.org/2000/01/rdf-schema#>` | `namespace: rdfs`, `name: rdf-schema` |
| A subject and all its triples | One `Resource`. Its `spec` groups the predicates by prefix (`spec.rdf.type`, `spec.rdfs.label` and so on), with values written as prefixed names (`rdfs:Resource`) |
| One triple | One `Statement` with `subject`, `predicate` and `object` |
| A resource as subject, predicate or object | A reference to its typed resource: `namespace`, `apiVersion`, `kind` and `name` (`rdfs:label` is `apiVersion: rdf.chthonios.org/v1`, `kind: Property`). A term from a vocabulary that isn't loaded (`owl:Ontology`, `dcterms:title`) is a CURIE string |
| A literal as object | `object` as a plain string |

`resources.yaml` is now only the input to `tools/generate-crds.groovy`; it isn't applied to the service, because every entry has a typed counterpart. The typed resources and `statements.yaml` hold the same facts twice: the typed resources keep each term readable on its own, and `statements.yaml` makes every edge a resource that can be listed, indexed and described.

## Statement names

A statement's `metadata.name` is built from its subject, predicate and object:

- `<subject>-<prefix>-<predicate>-<prefix>-<object>` when the object is a resource, for example `isDefinedBy-rdfs-subPropertyOf-rdfs-seeAlso`.
- `<subject>-a-<prefix>-<class>` for `rdf:type`, after Turtle's `a`, for example `Resource-a-rdfs-Class`.
- `<subject>-<prefix>-<predicate>` when the object is a literal, for example `Resource-rdfs-label`. Each subject has at most one value per literal predicate, so these names are unique.

## Statements by predicate

| Predicate | Statements | Object |
|---|---|---|
| `rdf:type` | 17 | resource |
| `rdfs:isDefinedBy` | 16 | `rdfs/rdf-schema` |
| `rdfs:label` | 16 | literal |
| `rdfs:comment` | 16 | literal |
| `rdfs:domain` | 9 | resource |
| `rdfs:range` | 9 | resource |
| `rdfs:subClassOf` | 6 | resource |
| `rdfs:subPropertyOf` | 1 | resource |
| `dcterms:title` | 1 | literal |

33 statements have a literal object. The other 58 point at a resource.

# Terms

The ontology resource `rdf-schema` (`rdf.type: owl:Ontology`, `dcterms.title: "The RDF Schema vocabulary (RDFS)"`) stands for the vocabulary itself. Every term names it with `rdfs.isDefinedBy`.

## Classes

| Name | Subclass of | Meaning |
|---|---|---|
| `Resource` | | Everything. The root class. |
| `Class` | `rdfs:Resource` | The class of classes. |
| `Literal` | `rdfs:Resource` | Literal values, such as strings and integers. |
| `Datatype` | `rdfs:Class` | RDF datatypes. Every datatype is a class of literals. |
| `Container` | `rdfs:Resource` | RDF containers (`rdf:Bag`, `rdf:Seq`, `rdf:Alt`). |
| `ContainerMembershipProperty` | `rdf:Property` | The properties `rdf:_1`, `rdf:_2` and so on, all sub-properties of `rdfs:member`. |
| `Proposition` | `rdfs:Resource` | Propositions: a relationship between two entities. New in RDF 1.2. |

## Properties

All are `rdf:Property`.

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

# References to other namespaces

The `rdf` namespace (`rdf`) now defines `rdf/type` and `rdf/Property`, so those references resolve. On 2026-12-03 the 18 `rdf/Type` and `dcterms/Title` predicates were changed to the real lower-case RDF names, `rdf/type` and `dcterms/title`. That's the form `tools/ttl-to-yaml.groovy` produces.

`dcterms/title` has resolved since Dublin Core was loaded on 2026-12-04 (see `dcterms/index.md`). Still unresolved, until OWL is loaded:

| Target | Referenced as | Used by |
|---|---|---|
| `owl/Ontology` | Object | The type of `rdf-schema` |

# Open questions for validation

These are places where the documents may not match the current schemas. Applying them to the service will show which matter.

- **Names (checked 2026-12-03).** The `dns-label-rfc-1123` schema in `default/ResourceSchema/index.yaml` uses the pattern `^[a-zA-Z0-9]([-_a-zA-Z0-9]*[a-zA-Z0-9])?$`. It allows upper case and underscores, unlike a strict RFC 1123 label. So case-sensitive RDF names such as `Resource`, `subClassOf` and `Resource-a-rdfs-Class` are valid names.
- **Predicate, object and context shapes (resolved 2026-12-03).** The `Statement` CRD now takes `spec.predicate` and `spec.context` as either a string of any length or a `namespace`/`kind`/`name` reference. `context` may also be null. `spec.object` is either a literal (string, number or boolean) or a reference. Both the reference predicates here and the phrase predicate in `context/resources/index.yaml` are valid. Literals carry no datatype or language tag. If a statement needs those, such as `"chat"@fr` or `"5"^^xsd:integer`, the CRD will need a typed-literal form such as `{value, datatype, language}`.
- **Prefixed names in Resource specs.** Values such as `rdfs:Resource` in `resources.yaml` are strings that look like prefixed names. Nothing resolves them yet. The matching statements carry the same links as structured references.
- **Apply order.** `http-client.http` applies the `Namespace` documents (`default/Namespace/index.yaml`), then `rdfs/statements.yaml`, then the kinds and typed resources. The `rdfs/resources.yaml` entry is commented out (redundant since 2026-12-03). It also uploads `index.md` and `index.ttl` to `/documents/rdfs`. Apply the `Statement` CRD first, using its existing entry. Every document sets `metadata.namespace: rdfs`.

# Classes as kinds (draft)

Each `rdfs:Class` can become a chthonios kind. Its instances are then documents of that kind, and the CRD schema checks their properties. `tools/generate-crds.groovy` generates `rdfs/CustomResourceDefinitions.yaml` from `resources.yaml`. It has six kinds in `rdfs.chthonios.org/v1`: `Resource`, `Class`, `Datatype`, `Container`, `ContainerMembershipProperty` and `Proposition`. The same run writes every RDFS term as an instance of its kind: `classes.yaml` (7, including `Literal`), `properties.yaml` (9) and `instances.yaml` (the ontology). To regenerate, load both vocabularies in each run:

```sh
groovy tools/ttl-to-yaml.groovy    rdfs rdfs rdfs/index.ttl rdfs/classes.yaml rdfs/properties.yaml rdfs/instances.yaml rdf/classes.yaml rdf/properties.yaml rdf/instances.yaml     # only when index.ttl changes
groovy tools/generate-crds.groovy  rdfs rdfs        rdfs/resources.yaml rdf/resources.yaml
groovy tools/generate-crds.groovy  rdf  rdf rdfs/resources.yaml rdf/resources.yaml
```

The arguments are the target namespace, the output folder and the vocabulary files to load. Each run emits reference schemas only for range classes in its own namespace, so `rdfs` and `rdf` never both emit the same `$id`. `resources.yaml` is fully generated: the hand-written `dcterms.name: Ontology` on `rdf-schema` was dropped on 2026-12-04, because `dcterms:name` isn't a DC term. Pass the typed files as the extra arguments so the statements reference typed resources; generate them first, because `generate-crds` reads `resources.yaml`. The `Class` CRD is the JSON schema for `rdfs:Class`. Its instances are class descriptions, and a generator can turn each one into a CRD. So the RDFS vocabulary describes how its own CRDs are built.

How a class maps to a CRD:

| RDFS | CRD |
|---|---|
| Class `rdfs:X` | Kind `X` in `apiVersion: rdfs.chthonios.org/v1`. The API group carries the vocabulary, so `rdfs:Class` and a later `owl:Class` are both kind `Class`, in different groups. The CRD `metadata.name` and `$id` (`rdfs-chthonios-org-v1-X`) and the aliases (`rdfs-x`, `rdfsx`) keep the prefix, so they don't clash with the built-in `Resource` kind or its `resources` alias. chthonios resolves a CRD by `spec.apiVersion` and `spec.kind` (`ResourceRegistry.customResourceType`), but stores it under its name, so two bare `Class` CRDs would overwrite each other. Look RDF kinds up by URL with `?apiVersion=` or a prefixed alias. A bare `Resource` always resolves to the built-in kind, and a bare `Class` becomes ambiguous once OWL is loaded. References include `apiVersion` wherever the kind name alone is ambiguous, such as `Resource`. |
| `rdfs:comment` | Schema `description` |
| `rdfs:subClassOf` (transitively) | Annotation `rdfs.chthonios.org/super-classes`. The properties of every super-class are copied into the CRD rather than reached with `$ref`/`allOf`, which is awkward with nested property groups and `additionalProperties`. |
| Property `rdfs:p` with `rdfs:domain` the class or a super-class | `spec.rdfs.p` |
| Range `rdfs:Literal` | `Literals`: a JSON scalar, `{value, datatype}` or `{value, language}` |
| Range `rdfs:Class`, `rdf:Property` or any other class | `<Local>Refs` in `ref-schemas.yaml`, for example `ClassRefs`: a CURIE, or a `ResourceReference` whose kind is the range class or a loaded subclass of it |
| Range `rdfs:Resource`, or no range | `Values`: a literal or any reference (a CURIE, an absolute IRI or a `ResourceReference`). Literals are resources too: `rdfs:Literal` is a subclass of `rdfs:Resource`. |
| Range in a vocabulary that isn't loaded | `ResourceRefs`: any reference |
| Range a subclass of `rdfs:Literal` (`rdf:langString`, ...) | `Literals` |
| No cardinality in RDFS | Every property takes one value or a non-empty array. None is required. |
| `rdf:type` | Implied by the kind. `spec.rdf.type` lists any additional classes. |

The CRDs make three choices that RDFS itself doesn't make:

- **Closed world within a vocabulary.** In RDFS, `rdfs:domain` and `rdfs:range` are rules for inferring a type, not constraints. Putting `rdfs:subClassOf` on a container would make a reasoner conclude that the container is a class, not report an error. These CRDs reject it, the way a SHACL shape would, by closing the `spec.rdfs` group.
- **Open world across vocabularies.** `spec` allows a group for any vocabulary that isn't loaded (`dcterms`, `owl`, ...). The groups for loaded vocabularies (`rdf`, `rdfs`) are closed.
- **CURIEs are not checked.** `rdfs:Resource` written as a CURIE is accepted wherever a reference is. Only the `ResourceReference` form has its kind checked.

Left out on purpose:

- `rdfs:Literal` and its subclasses (the `rdf` datatypes), because literals are values, not named resources. They still appear as instances of kind `Class` or `Datatype` in `classes.yaml`.

A class from a vocabulary that isn't loaded, such as `rdf:Property`, is treated as a direct subclass of `rdfs:Resource`. So `ContainerMembershipProperty` gets the `rdfs:Resource` properties plus `subPropertyOf`, `domain` and `range`, whose domain is `rdf:Property`. Its `subPropertyOf` values must reference kind `Property` in `rdf.chthonios.org/v1` or kind `ContainerMembershipProperty` in `rdfs.chthonios.org/v1`. The reference schemas list the allowed kinds for each API group. A reference without `apiVersion` passes if its kind is allowed in any of those groups. `Property` is a forward reference to a kind the `rdf` vocabulary will generate.

The reference kind lists only cover the vocabularies that were loaded. Once `owl:Class` (a subclass of `rdfs:Class`) becomes a kind, re-run the generator with OWL loaded so that `ClassRef` accepts it.

**Deviation: container membership property names.** The `dns-label-rfc-1123` pattern requires the first character to be a letter or digit, so `rdf:_1`, `rdf:_2`, ... can't be stored under their RDF names. Decided 2026-12-03: name them after the kind of container they're used in, and accept that this differs from RDF.

| RDF | chthonios name | Used in |
|---|---|---|
| `rdf:_n` | `seq_n` (`seq_1`, `seq_2`, ...) | `rdf:Seq`, where position means order |
| `rdf:_n` | `alt_n` (`alt_1`, `alt_2`, ...) | `rdf:Alt`, where `alt_1` is the default |

What this changes:

- **One RDF term becomes two chthonios resources.** `seq_1` and `alt_1` both stand for `rdf:_1`. Converting back to RDF maps both to `rdf:_1`. Nothing is lost, because the container's own type still says whether it's a sequence or a set of alternatives.
- **Each resource keeps its RDF name in `rdfs:label`** (`"_1"`) and declares `rdfs:subPropertyOf rdfs:member`. See `seq_1` in `rdfs/examples.yaml`.
- **`rdf:Bag` has no prefix.** A bag is unordered, so its items can use `rdfs:member` directly. Converting a bag back to RDF then gives `rdfs:member` triples instead of `rdf:_n`. RDFS treats those as equivalent, because every `rdf:_n` is a sub-property of `rdfs:member`.
- **Create the resources as needed.** RDF defines `rdf:_n` for every positive number. Create `seq_n` and `alt_n` resources only up to the largest position in use.

# Next namespaces

1. **`rdf`**: done, in `rdf`. See `rdf/index.md`.
2. **`owl`**: needs at least `Ontology`.
3. **`dcterms`**: done, with `dc`, `dcam` and `dcmitype`, on 2026-12-04. See `dcterms/index.md`.

# Citations

[1] [The RDF Schema vocabulary (RDFS)](http://www.w3.org/2000/01/rdf-schema#)
[2] [The RDF Concepts Vocabulary (RDF)](http://www.w3.org/1999/02/22-rdf-syntax-ns#)
[3] [RDF Working Group RDF 1.2 vocabulary drafts](https://github.com/w3c/rdf-schema/tree/main/ns)
[4] [The OWL 2 Schema vocabulary (OWL 2)](http://www.w3.org/2002/07/owl#)
[5] [DCMI Metadata Terms](http://purl.org/dc/terms/)

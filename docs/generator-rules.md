# Generator rules

How `tools/ttl-to-yaml.groovy` and `tools/generate-crds.groovy` turn Turtle into kinds, terms and Statements. To run
them, see [Change a vocabulary](change-a-vocabulary.md#regenerate).

## Namespaces and prefixes

- Each prefix has one namespace and one API group, `<prefix>.chthonios.org/v1`.
- `tools/prefixes.yaml` gives one prefix for each namespace IRI. It replaces the prefix a Turtle file uses, so `dct:`
  becomes `dcterms:`.
- `iris.yaml` files apply to every vocabulary. Relative keys, such as `'#'` in PROV, apply only to their own.
- Relative IRIs resolve against `http://relative.invalid/`.

## Kinds

- Each class has one kind. Subclasses of `rdfs:Literal` have none, because their instances are values.
- A kind is named after its class, starting with a capital. The server allows no `_` in a kind name, so `implements_0`
  becomes `Implements0` and `belongs_to` becomes `BelongsTo`. The class and its properties keep their names. The generator
  stops if two classes would share a kind.
- A kind copies the properties of all its superclasses. It does not use `$ref`.
- Each kind has a closed group for every loaded vocabulary, empty if nothing applies. Groups for other prefixes are open.

## Domains

- A property with no `rdfs:domain` belongs to `rdfs:Resource`, so every kind has it.
- A property with no domain or range of its own takes the nearest from a superproperty.
- `schema:domainIncludes` and `schema:rangeIncludes` are read where the `rdfs:` ones are absent.

## Ranges

| Range | Accepts |
|-------|---------|
| `rdfs:Literal` or a subclass, an `rdfs:Datatype`, any `xsd:` term | Literals |
| A loaded class | References to that kind or a subclass |
| A class that is not loaded | Any reference |
| `rdfs:Resource`, or none | Any value |
| None, on an `owl:ObjectProperty` | References only |
| None, on an `owl:DatatypeProperty` | Literals only |
| Several | The union, in a schema for that property |

## OWL terms

Domains and ranges follow OWL 2 Full.

| In a domain or range | Read as |
|----------------------|---------|
| `owl:Thing` | `rdfs:Resource` |
| `owl:Class` | `rdfs:Class` |
| `owl:DataRange` | `rdfs:Datatype` |
| `owl:ObjectProperty`, `owl:DatatypeProperty` | `rdf:Property` |

## The kind of a term

- A term with several types takes the kind of the most specific one. `owl:NamedIndividual`, `owl:Thing` and
  `rdfs:Resource` lose to any other.
- A term with no type takes the types implied by the domains of its properties, and by the ranges of properties that
  point at it.
- If a property does not apply to the chosen kind, its value is left out of the resource, with a note. The Statement
  still holds it.

## Names

- `.` becomes `_`, so `version-1.2` is `version-1_2`.
- `rdf:_n` becomes `seq_n` or `alt_n`.
- An ontology is named after the last segment of its IRI. If that is a version, the segment before it is kept, as in
  `dc:elements-1_1`.
- The server ignores case in names. When two terms differ only in case, the first in ASCII order keeps its name. The
  others get `-2`, `-3` and so on, and the annotation `rdf.chthonios.org/curie` holds the real name.

## Statements

- Duplicate triples are dropped.
- A Statement about another vocabulary's term stays in the vocabulary that makes it, and its name starts with the
  subject's prefix. It is skipped if the other vocabulary is not loaded.
- An OWL axiom annotation becomes a Statement whose subject is the annotated Statement.

## Blank nodes and lists

A blank node is embedded in the value that uses it, as a map of prefix groups. An RDF list becomes `{'@list': [...]}`.
A blank node that is used more than once stops the conversion.

## Shape files

A vocabulary may have a `shape.yaml`. It maps a kind to JSON Schema keywords, and the generator merges them into that
kind's group for the vocabulary, `spec.<prefix>`. Without the file, the kinds are generated as described above.

| In a kind's entry | Does |
|-------------------|------|
| `properties.<name>: {…}` | Replaces the schema the range gives that property. The description is kept |
| `properties.<name>: false` | Forbids the property as a field. Its term stays, so a Statement can still use it |
| `required` | Requires those fields. The kind then also requires `spec` and the group itself |
| Any other keyword, such as `allOf`, `dependentRequired` or `not` | Is written into the group as it is |

- A key that starts with `x-` names no kind. Use it to hold YAML anchors.
- A property the shape names must be one the Turtle gives that kind. `tools/test_shape.py` checks it.
- A kind in another vocabulary that inherits the property keeps the schema its range gives.

## Verbs files

A vocabulary may have a `verbs.yaml`. It maps a kind to `uri` and `verbs`. Without the file, a kind has the standard
verbs only.

| In a kind's entry | Does |
|-------------------|------|
| `uri` | Is where the kind's advice sends the extra verbs, such as `direct:flow-verbs?block=false` |
| `verbs.<name>: {…}` | Adds the verb to the kind. Its value is the JSON Schema of the verb's body |

- The generator writes each body's schema into `ref-schemas.yaml`, as a `ResourceSchema` named
  `<prefix>-chthonios-org-v1-<Kind>-<verb>`. The server checks the verb's body against it. A verb with no such schema
  has its body checked as a whole resource of the kind.
- Close each schema with `additionalProperties: false`, so that the server refuses a misspelt field.
- A Route must consume the `uri`. Without one, the verb fails with a 500 and every other verb works.
- The generator stops when the file names a kind the vocabulary doesn't have.

## Index policies

`default/ResourceIndexPolicy/` cuts each indexed string to 512 characters, the width of the index column.

# Design

The context pack is a set of YAML resources and Markdown documents. Most of the YAML is generated from Turtle, the
text format for RDF. An installer sends the pack to a Chthonios server, and from then on the server does the work.

```text
index.ttl ──> generators ──> kinds, terms, Statements ──┐
                                                        ├──> installer ──> Chthonios server
index.md ───────────────────────────────────────────────┘                        │
                                                                                 └── eval service (optional)
```

## Vocabularies

A vocabulary is a directory named after its prefix, such as `foaf/`. Loading it creates a namespace with that name and
an API group such as `foaf.chthonios.org/v1`.

[`vocabularies.yaml`](../vocabularies.yaml) lists the vocabularies in load order. The generators, the validator and the
installer all read it.

| In RDF | On the server |
|--------|---------------|
| A class, `foaf:Person` | A kind, `Person` in `foaf.chthonios.org/v1` |
| A term, `foaf:knows` | A resource called `knows` in the `foaf` namespace |
| A triple | A `Statement` in `context.chthonios.org/v1` |

The [context reference](../context/index.md#how-rdf-becomes-chthonios-resources) has the full mapping.

`schema` is a namespace without a vocabulary. It exists so that names such as `schema:domainIncludes` have a prefix.

## Validation

The server does not reason over RDF. The generators read the domains, ranges and subclasses once and write them into
each kind's JSON Schema. The server then checks every write against that schema.

A kind's `spec` has one group for each loaded vocabulary. Those groups are closed, so a misspelt `foaf.nmae` is
rejected. A group for any other prefix is open and accepted unchecked.

Because every kind has a group for every vocabulary, adding a vocabulary regenerates all the kinds.

## Two kinds of Statement

`context.chthonios.org/v1` `Statement` asserts a fact. `rdf.chthonios.org/v1` `Statement` is RDF's own class and only
describes one. Many other kind names repeat too, so references and requests always give `apiVersion`.

## Load order

Each step needs the one before it.

1. The pack's value schemas, which every kind refers to.
2. The `Statement` kind and its index policies.
3. Namespaces.
4. Shared value schemas and each vocabulary's reference schemas.
5. Kinds, ten to a request.
6. Terms.
7. The curation statuses, revision predicates and eval gates.
8. Statements.
9. Documents.
10. The eval Routes and index policy, if eval is used.

The server replies to a request within 60 seconds or returns 504, possibly after doing part of the work. The installer
and `tools/apply.py` send small batches, list what arrived and send again what is missing.

The server supplies its own API groups, value schemas, log policies and `Event` index policy. The pack does not contain
them.

## What the installer records

The installer keeps no state on your machine. It writes `installed-manifest.json` to the `context` namespace, listing
the version and every entry. `upgrade` compares that list with its own to decide what to delete. `verify`, `status` and
`uninstall` read it too.

A pack namespace belongs to the pack. `uninstall --force` deletes everything in it, including what other people added.
Keep your own resources in your own namespaces.

## Eval

Eval is a separate Python service that scores the evidence for a Statement. It uses fixed arithmetic and no language
model. The pack works without it, but nothing is scored and the Statement verbs `similar` and `rescore` fail.

1. An agent or a person writes an `Evidence` resource and a Statement that links it with `eval:supports` or
   `eval:refutes`.
2. The server publishes an event. A Route forwards it to eval.
3. Eval reads the evidence, then writes an `Assessment` and a gate, which is the Statement's status.

Eval has no authentication, so it sits on a private network that only Chthonios can reach. Agents call it through the
server. Its Routes differ between a single server and a stack with a broker, so they are rendered from a template for
each [deployment](../deploy/README.md).

Eval never changes a status that a person set.

## Profiles

A kind's schema checks one resource. A [graph profile](../profiles/README.md) describes links that must exist between
several, such as the single owner a revision needs. Profiles and their readers run offline, in the tests. The installer
does not load them.

## What is left out

| Vocabulary | Reason |
|------------|--------|
| schema.org | It repeats types that other vocabularies define, and a subset makes 15 MB of kinds |
| SHACL | The kinds already check shapes, and other checks belong in advice on the `Statement` kind |
| VoID, UDC, IATA ONE Record | Out of scope |
| SPARQL Service Description | Not loaded |

BIBO and the OSLC vocabularies are subsets. Each has a `subset.yaml` that lists what is kept.

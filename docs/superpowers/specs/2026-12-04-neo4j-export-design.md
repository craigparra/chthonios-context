# Neo4j export skill: design

Date: 2026-12-04. Status: awaiting approval.

## Intent

The context base and corpora are `context.chthonios.org/v1` Statements on the chthonios service, which stores them in Postgres. The service answers questions through its `w=` index filters (`subject`, `predicate`, `object`, `context`), so it can't answer multi-hop questions: paths, closures, neighbourhoods, patterns across namespaces. Loading the Statements into Neo4j makes them queryable with Cypher. Neo4j runs as a service in `chthonios/compose.yml`, and the user is adding it there.

This work adds a skill, `neo4j-export`, with a script that bulk-loads any set of Statements into Neo4j, reruns idempotently, and can replace a namespace wholesale.

## Goals

- Load everything (about 9,300 Statements today), one namespace, one corpus, or the result of a query, from the same inputs `graph-view` accepts.
- Graph shape C, as chosen: each Statement is a **typed relationship** between subject and object for everyday Cypher, and also a **`:Statement` node** that other Statements can point at.
- Keep chthonios identity exactly: a node is keyed by (namespace, apiVersion, kind, name). Kind names collide across groups, so the key is never the name alone.
- Idempotent: rerunning the same input changes nothing. `--replace` makes Neo4j match the input for the namespaces it covers.
- Fast: batched `UNWIND … MERGE` with a Bolt driver, so the full base loads in seconds to tens of seconds.
- A `SKILL.md` that documents the graph model and has example Cypher queries.

## Non-goals

- No writes back to chthonios. Neo4j is a read-only projection, and chthonios stays the source of truth.
- No RDF semantics in Neo4j (no n10s, no inference, no IRIs as keys).
- No live sync (change-data capture or events). Loads are explicit runs.
- No changes to `compose.yml` (the user is doing that) or to the service.

## Anti-goals

- Two different chthonios resources merged into one node because they share a name or a kind (for example `rdfs:Class` and `rdf:Statement`, or `context:Statement`).
- Duplicate nodes or relationships after a rerun.
- A Statement that can't be found from the Statements about it (its PROV provenance, its `-status` companion, its `context:status`).
- Printing or committing the Neo4j password.

## Constraints

- The Statement shape is fixed by `default/CustomResourceDefinitions/Statement.yaml`. `subject` and `predicate` are references. `object` is one of: a plain literal (string, number or boolean); `{value, language|datatype}`; a reference; or an embedded blank node or `@list` (53 of them across bibo, dcat, prov, org, skos, vcard and time). `context` is null, free text, or a reference.
- A Statement can be the subject or object of another Statement: the reference is `{namespace, apiVersion: context.chthonios.org/v1, kind: Statement, name}`.
- Paging the service: `offset`/`limit`, plus `metadata.continue`. That's already implemented in `graph-view/scripts/render.py` (`fetch`, `load`, `statements_in`).
- Run with `.venv/bin/python -I` from the repo root. The new dependency is `neo4j` (the official driver), added to the `.venv` setup line in AGENTS.md and README.
- Target: Neo4j 5 Community, as typically run in compose. Community has uniqueness constraints but not node-key constraints, hence the single `uid` property below.

## Approaches

1. **A Python loader with the Neo4j driver (chosen).** It reuses graph-view's inputs and paging, writes in `UNWIND` batches, and is incremental and idempotent. It costs one pip dependency.
2. **CSV files plus `neo4j-admin database import`.** It's the fastest for huge graphs, but only builds an offline database from scratch, which doesn't fit per-namespace or per-corpus loads into a running container.
3. **A generated `.cypher` file piped to `cypher-shell`.** It needs no driver, but it's slower, brittle on escaping, and needs `cypher-shell` or `docker exec`.

The user picked approach 1 as the way to build it, and shape C as the graph model.

## Graph model

### Nodes

Every referenced resource (subject, predicate, reference object, reference context) is a node:

- Labels: `:Resource`, plus the kind (`:Class`, `:Property`, `:Person`, `:Statement`, …) as a convenience label. A kind label alone isn't an identity.
- Properties: `uid` (`"<apiVersion>/<namespace>/<kind>/<name>"`, unique), `namespace`, `apiVersion`, `kind`, `name`, `curie` (`"<namespace>:<name>"`).
- Constraint: `CREATE CONSTRAINT resource_uid IF NOT EXISTS FOR (r:Resource) REQUIRE r.uid IS UNIQUE`, plus indexes on `:Resource(curie)` and `:Resource(namespace)`.

**Statements are nodes too.** Each loaded Statement is the `:Resource:Statement` node with `uid` `context.chthonios.org/v1/<ns>/Statement/<name>`. That's the same node another Statement's reference resolves to, which is how statements about statements connect. Extra properties:

- `predicate`: the predicate's curie
- `object_kind`: `ref`, `literal` or `blank`
- for literals: `value`, `datatype`, `language`
- for blank nodes and lists: `object_json` (the embedded object as compact JSON)
- `context_text`: when the context is free text
- `loaded_at`: the run timestamp

Relationships from the Statement node: `[:SUBJECT]`, `[:PREDICATE]`, and `[:OBJECT]` for reference objects, all pointing at resource nodes, plus `[:CONTEXT]` to the named-graph resource when the context is a reference.

### Direct relationships (the everyday layer)

For a **reference object**: `(subject)-[r:`<predicate curie>`]->(object)`, for example ``(:Resource {curie:'foaf:Person'})-[:`rdfs:subClassOf`]->(…)``. Properties: `statement` (the Statement node's `uid`), `namespace` (the Statement's namespace), `context` (the context's `uid` or free text). It's merged on (start, type, end, `statement`), so two Statements asserting the same triple in different named graphs stay two relationships.

For a **literal object** (my call): there's no relationship, since literals aren't nodes. The value goes on the subject node as a list property named for the predicate curie (`` `rdfs:label` ``, `` `dcterms:title` ``), holding values only. It's lossy by design, for quick reads like `n.`rdfs:label``. The full value, with its language and datatype, stays on the Statement node. Lists are de-duplicated on merge.

For a **blank or `@list` object** (my call): there's no direct relationship, only the Statement node with `object_json`. Expanding blank nodes into nodes can come later if queries need it.

Relationship types with `:` need backticks in Cypher. That's accepted, because it keeps the CURIE readable and matches the rest of the repo.

## Script: `.claude/skills/neo4j-export/scripts/load.py`

```sh
.venv/bin/python -I .claude/skills/neo4j-export/scripts/load.py [INPUT ...] [--all] [--replace] [options]
```

| Option | Meaning |
|---|---|
| `INPUT` | Same as graph-view: Statements YAML, a `ResourceList` JSON or YAML (MCP `save_statements` output), an API list URL, or a `w=` query URL |
| `--all` | Every Statement on the service: `$BASE/kinds/Statement?apiVersion=context.chthonios.org/v1` |
| `--base` | Default `http://localhost:8080/iac` |
| `--uri` | Default `$NEO4J_URI`, else `bolt://localhost:7687` |
| `--user` / password | `$NEO4J_USER` (default `neo4j`) and `$NEO4J_PASSWORD`. The password is never a flag value and never printed |
| `--database` | Default `neo4j` |
| `--replace` | Before loading, delete the Statement nodes and direct relationships whose `namespace` is one the input covers, then remove orphaned `:Resource` nodes |
| `--wipe` | Delete everything in the database first. It asks for confirmation unless `--yes` is given |
| `--batch` | Default 1000 |
| `--dry-run` | Parse and report counts without connecting |

Steps: load and de-duplicate inputs by (namespace, name), using graph-view's `load`/`statements_in`, imported via a sibling path or copied into a small shared module (the builder's call). Then create constraints and indexes, optionally replace, then run batched writes in three passes: resource nodes, Statement nodes with their `SUBJECT`/`PREDICATE`/`OBJECT`/`CONTEXT` links, and direct relationships and literal properties. Direct relationship types vary by predicate, which plain Cypher can't parameterise, so batches are grouped by predicate and the backticked type is interpolated after validation (it must match `^[A-Za-z0-9_.-]+:[A-Za-z0-9_.-]+$`, otherwise that Statement is skipped and reported). The run ends with a summary: nodes and relationships created and updated, Statements skipped, and elapsed time.

## Skill: `.claude/skills/neo4j-export/SKILL.md`

It covers when to use the skill, the requirements (Neo4j reachable, env vars, `pip install neo4j`), how to load (everything, a namespace, a corpus, a query, or an MCP `save_statements` file for authenticated servers), the graph model above, and a set of example Cypher queries:

- the transitive `rdfs:subClassOf` closure of `foaf:Person`
- every property whose `rdfs:domain` is a class or a superclass of it
- Statements with `context:status` candidate in a corpus namespace, with their evidence
- the provenance chain of a Statement (statements about statements)
- the shortest path between two entities
- predicate usage counts per namespace

Plus: AGENTS.md's Skills table gets a row, and the `.venv` setup lines in AGENTS.md and README gain `neo4j`.

## Testing

- `--dry-run` over `*/statements.yaml` reports counts matching `grep -c '^kind: Statement'`.
- Unit tests (pytest, or plain asserts if the repo has no runner) for the row mapping: each object shape, references to Statements, uid building, predicate-type validation.
- Against a running Neo4j: load everything, rerun, and check that node and relationship counts are unchanged; run `--replace` on one namespace and check that its counts are restored; run each example query in SKILL.md and check it returns rows.

## Left to the builder

- Whether to share graph-view's loading code through an import or a small common module.
- The exact batch grouping and transaction sizes.
- The test runner, which should follow whatever the repo uses.

# Neo4j export skill Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A `neo4j-export` skill whose script bulk-loads `context.chthonios.org/v1` Statements into Neo4j as graph shape C (typed relationships plus `:Statement` nodes), idempotently.

**Architecture:** `mapping.py` turns Statements into plain rows (pure, unit-tested). `load.py` reads the inputs, reusing graph-view's `load`, de-duplicates them, and writes the rows to Neo4j in `UNWIND` batches over Bolt. `SKILL.md` documents the model and the example Cypher queries.

**Tech Stack:** Python 3.9 (`.venv`), `pyyaml`, `neo4j` driver `>=5,<6` (6.x drops Python 3.9), stdlib `unittest`.

**Spec:** `docs/superpowers/specs/2026-12-04-neo4j-export-design.md`

## Global Constraints

- Run from the repo root with `.venv/bin/python -I`. With `-I`, scripts add their own directory to `sys.path` explicitly.
- Python 3.9 syntax: no `match`, and no `X | Y` type unions.
- Node identity: `uid = "<apiVersion>/<namespace>/<kind>/<name>"`, and `curie = "<namespace>:<name>"`. A Statement's uid is `context.chthonios.org/v1/<ns>/Statement/<name>`.
- Constraint: `CREATE CONSTRAINT resource_uid IF NOT EXISTS FOR (r:Resource) REQUIRE r.uid IS UNIQUE`. Indexes on `:Resource(curie)` and `:Resource(namespace)`.
- A direct relationship type is the predicate curie, backticked, and must match `^[A-Za-z0-9_.-]+:[A-Za-z0-9_.-]+$`. Anything else is skipped and reported.
- The password comes only from `$NEO4J_PASSWORD`. It's never a flag and never printed. Defaults: `$NEO4J_URI` or `bolt://localhost:7687`, `$NEO4J_USER` or `neo4j`, database `neo4j`, base `http://localhost:8080/iac`, batch 1000.
- Neo4j 5 Community.

## Review Focus

- A Statement whose subject or object is another Statement must resolve to that Statement's own node, not a second node. Test: `test_statement_reference_is_statement_uid`.
- The same name in different groups (`rdfs:Class` vs `owl:Class`, `context` Statement vs `rdf` Statement) must give different nodes. Test: `test_same_name_different_group_distinct`.
- A rerun must not duplicate nodes, relationships or literal list values. Covered by the integration check in Task 2, Step 6 (counts unchanged after a rerun), and `test_literal_values_deduplicated`.
- A Kind-label or relationship-type string must never be injected into Cypher unvalidated. Test: `test_bad_predicate_skipped` and `test_kind_label_validated`.
- The same Statement in two inputs (a file and the API) must load once. Test: `test_dedupe_by_namespace_and_name`.

---

### Task 1: Statement-to-row mapping

**Files:**
- Create: `.claude/skills/neo4j-export/scripts/mapping.py`
- Test: `.claude/skills/neo4j-export/scripts/test_mapping.py`

**Interfaces:**
- Produces:
  - `uid(ref: dict) -> str` and `curie(ref: dict) -> str`
  - `REL_TYPE = re.compile(r"^[A-Za-z0-9_.-]+:[A-Za-z0-9_.-]+$")` and `LABEL = re.compile(r"^[A-Za-z][A-Za-z0-9_]*$")`
  - `dedupe(statements: list) -> list`, keeping the first by `(metadata.namespace, metadata.name)`
  - `build_rows(statements: list, loaded_at: str) -> Rows`, where `Rows` is a dataclass with:
    - `resources: dict[str, dict]`: uid to `{uid, namespace, apiVersion, kind, name, curie}`, for every subject, predicate, reference object and reference context, and every Statement itself
    - `statements: list[dict]`: `{uid, predicate, object_kind, value, datatype, language, object_json, context_text, loaded_at, subject_uid, predicate_uid, object_uid, context_uid}`. Unused fields are `None`.
    - `rels: dict[str, list[dict]]`: rel type to `[{start, end, statement, namespace, context}]`
    - `literals: dict[str, list[dict]]`: predicate curie to `[{uid, value}]`, de-duplicated per (uid, value)
    - `skipped: list[tuple[str, str]]`: (statement uid, reason)
  - Object classification: a plain scalar, or a dict with `value`, is `literal`. A dict with `namespace`, `kind` and `name` is `ref`. Anything else (a blank node, `@list`) is `blank`, with `object_json = json.dumps(obj, sort_keys=True, separators=(",", ":"))`. A context that's a string is `context_text`. A context that's a ref dict is `context_uid`, and the direct rel's `context` is that uid, or the text, or `None`.
  - A Statement with a predicate failing `REL_TYPE` still produces its Statement row and resource rows, but no rel or literal entry, and is added to `skipped`. A resource whose kind fails `LABEL` gets no kind label (its `kind` property is kept), and Task 2 reads `LABEL` to decide.

- [ ] **Step 1: Write the failing tests** in `test_mapping.py`, using `unittest`, with `sys.path.insert(0, str(Path(__file__).resolve().parent))`. Build small Statement dicts inline:
  - `test_uid_and_curie`: `{namespace:"owl", apiVersion:"rdfs.chthonios.org/v1", kind:"Class", name:"Ontology"}` gives `"rdfs.chthonios.org/v1/owl/Class/Ontology"` and `"owl:Ontology"`.
  - `test_ref_object_makes_rel`: there's one entry in `rels["rdf:type"]`, with `start`, `end` and `statement` equal to the expected uids, and `namespace` equal to the Statement's namespace. The Statement row has `object_kind == "ref"` and `object_uid` set.
  - `test_literal_object`: for `object: {value: "x", language: "en"}` and predicate `rdfs:label`, there's no rel, `literals["rdfs:label"] == [{"uid": subj_uid, "value": "x"}]`, and the Statement row has `value == "x"`, `language == "en"` and `object_kind == "literal"`. Also a plain string, `True` and `3`.
  - `test_blank_object`: for `object: {"owl": {"unionOf": {"@list": ["rdf:List"]}}}`, `object_kind == "blank"`, and `json.loads(object_json)` equals the input. There's no rel and no literal.
  - `test_statement_reference_is_statement_uid`: Statement B's subject is a ref to Statement A, so `B.subject_uid == A.uid`, and `len(resources)` counts A once.
  - `test_same_name_different_group_distinct`: `Class` in rdfs vs owl apiVersion gives two resources.
  - `test_context_ref_and_text`: a ref gives `context_uid` and the rel's `context` equal to that uid. A string gives `context_text`, and the rel's `context` equal to the string.
  - `test_bad_predicate_skipped`: a predicate name `"bad name"` gives no rel, one `skipped` entry, and the Statement row still present.
  - `test_kind_label_validated`: `LABEL.match("Class")` is truthy, and `LABEL.match("Bad-Kind")` is falsy.
  - `test_literal_values_deduplicated`: two Statements with the same subject, predicate and value give one literal entry.
  - `test_dedupe_by_namespace_and_name`: the same Statement twice loads once, and the first wins.
  - `test_real_files_parse`: `build_rows` over every `*/statements.yaml`, loaded with graph-view's `load` (insert `.claude/skills/graph-view/scripts` on `sys.path`, `from render import load`). Its `len(statements)` is `9084` minus the 2 in `context/resources/index.yaml`. Compute the expected count by counting `^kind: Statement` lines in those files rather than hard-coding it. `skipped == []`.

- [ ] **Step 2: Run the tests and verify they fail.** Run `.venv/bin/python -I .claude/skills/neo4j-export/scripts/test_mapping.py -v`. Expected: an `ImportError` for `mapping`.

- [ ] **Step 3: Implement `mapping.py`** with the interfaces above. `build_rows` is one pass over the de-duplicated Statements.

- [ ] **Step 4: Run the tests and verify they pass.** Same command. Expected: all OK.

- [ ] **Step 5: Commit**

```bash
git add .claude/skills/neo4j-export/scripts/mapping.py .claude/skills/neo4j-export/scripts/test_mapping.py
git commit -m "feat(neo4j-export): map Statements to node and relationship rows"
```

### Task 2: Loader CLI and Neo4j writer

**Files:**
- Create: `.claude/skills/neo4j-export/scripts/load.py`
- Modify: `AGENTS.md:10` and `README.md:43`, so the venv line installs `pyyaml 'neo4j>=5,<6'`

**Interfaces:**
- Consumes: `mapping.dedupe`, `mapping.build_rows`, `mapping.REL_TYPE`, `mapping.LABEL`, and `render.load(src) -> list` from graph-view (path-inserted).
- Produces: the CLI `load.py [INPUT ...] [--all] [--base URL] [--uri URI] [--user USER] [--database DB] [--replace] [--wipe] [--yes] [--batch N] [--dry-run]`. It exits 0 on success, 1 when Statements were skipped, and 2 on usage or connection errors.

- [ ] **Step 1: Install the driver.** Run `.venv/bin/pip install 'neo4j>=5,<6'`. Expected: it installs cleanly on Python 3.9.

- [ ] **Step 2: Implement `load.py` input handling and `--dry-run`.** With `--all`, append `f"{base}/kinds/Statement?apiVersion=context.chthonios.org/v1"`. With no input and no `--all`, it's a usage error. `--dry-run` prints `statements`, `resources`, `rels` (total and per type, top 10), `literals`, `skipped` and the namespaces covered, and never imports or connects to Neo4j. (Import `neo4j` lazily, so dry runs work without it.)

- [ ] **Step 3: Verify the dry run.** Run `.venv/bin/python -I .claude/skills/neo4j-export/scripts/load.py --dry-run */statements.yaml`. Expected: the Statement count equals `cat */statements.yaml | grep -c '^kind: Statement'`, with `skipped 0`. Then run `... --dry-run --all`. Expected: the count equals the server's `metadata.count`.

- [ ] **Step 4: Implement the writer.** It connects with `GraphDatabase.driver(uri, auth=(user, os.environ["NEO4J_PASSWORD"]))`. If the variable is missing, print `set NEO4J_PASSWORD` and exit 2. Order:
  1. The constraint and two indexes (Global Constraints).
  2. `--wipe`: prompt `Delete everything in <database>? [y/N]` unless `--yes`, then `CALL { MATCH (n) DETACH DELETE n } IN TRANSACTIONS OF 10000 ROWS`, in an auto-commit session.run.
  3. `--replace`: for each covered namespace, delete Statement nodes `MATCH (s:Statement {namespace:$ns}) WHERE s.apiVersion='context.chthonios.org/v1'` (detach) and the direct relationships `MATCH ()-[r]->() WHERE r.namespace=$ns`. Then delete orphaned `:Resource` nodes with no relationships. Strip each subject node's literal properties set from that namespace too: track this by storing literal values on the subject as a list, and on replace recompute. **Simplification (decided here):** on `--replace`, remove the literal list properties named by predicates this input uses from subjects in the input, before reloading. Document this in SKILL.md.
  4. Resources: `UNWIND $rows AS r MERGE (n:Resource {uid:r.uid}) SET n.namespace=r.namespace, n.apiVersion=r.apiVersion, n.kind=r.kind, n.name=r.name, n.curie=r.curie`. Then the kind labels, grouped by kind where `LABEL` matches: `` UNWIND $uids AS u MATCH (n:Resource {uid:u}) SET n:`<Kind>` ``.
  5. Statements: `MERGE (s:Resource {uid:r.uid}) SET s += <scalar fields>`, then `MERGE` the `SUBJECT`, `PREDICATE`, `OBJECT` (when `object_uid`) and `CONTEXT` (when `context_uid`) relationships to `MATCH`ed resource nodes.
  6. Direct relationships, per type: `` UNWIND $rows AS r MATCH (a:Resource {uid:r.start}),(b:Resource {uid:r.end}) MERGE (a)-[x:`<type>` {statement:r.statement}]->(b) SET x.namespace=r.namespace, x.context=r.context ``.
  7. Literals, per predicate: `` UNWIND $rows AS r MATCH (n:Resource {uid:r.uid}) SET n.`<curie>` = CASE WHEN r.value IN coalesce(n.`<curie>`,[]) THEN n.`<curie>` ELSE coalesce(n.`<curie>`,[]) + r.value END ``. Values go in as strings (`str(value)`; booleans as `"true"`/`"false"`), so each list is one type.

  Each batch of `--batch` rows is one `session.execute_write`. At the end it prints a summary: counts per phase (from `result.consume().counters`), the skipped Statements (uid and reason), and elapsed seconds. Exit 1 if anything was skipped.

- [ ] **Step 5: Verify against Neo4j.** This needs the compose Neo4j running. If it isn't up yet, stop and report that this step is pending; don't fake it. Run `NEO4J_PASSWORD=… load.py --all --wipe --yes`, then record `MATCH (n) RETURN count(n)` and `MATCH ()-[r]->() RETURN count(r)`. Expected: the Statement node count equals the server count.

- [ ] **Step 6: Verify idempotence and replace.** Rerun `load.py --all`. Expected: both counts unchanged. Run `load.py --replace "$BASE/namespaces/foaf/Statement?apiVersion=context.chthonios.org/v1"`. Expected: both counts again unchanged.

- [ ] **Step 7: Commit**

```bash
git add .claude/skills/neo4j-export/scripts/load.py AGENTS.md README.md
git commit -m "feat(neo4j-export): batch loader for Neo4j with replace and dry run"
```

### Task 3: SKILL.md, example queries and docs

**Files:**
- Create: `.claude/skills/neo4j-export/SKILL.md`
- Modify: `AGENTS.md`, adding a row to the Skills table: `neo4j-export` | "Loading Statements (all, a namespace, a corpus, a query) into Neo4j to query them with Cypher"

**Interfaces:**
- Consumes: the `load.py` CLI from Task 2.

- [ ] **Step 1: Write SKILL.md.** Use frontmatter `name: neo4j-export` and a description that starts "Use when someone wants to query chthonios context Statements with Cypher, load them into Neo4j, …", in the style of graph-view's. Sections:
  - Overview: Neo4j is a read-only projection, and chthonios is the source of truth.
  - Requirements: the venv line, the three env vars, and a reachable Neo4j.
  - Loading: everything, one namespace, a corpus file, a `w=` query, or MCP `save_statements` JSON for servers with auth headers.
  - Options: a table copied from the design.
  - Graph model: nodes, Statement nodes, direct relationships, literals, blank nodes, and the `--replace` literal rule from Task 2.
  - Example Cypher (below).
  - Common mistakes: forgetting backticks, matching on `name` without `apiVersion`/`namespace` (use `curie` or `uid`), and expecting literals as nodes.

- [ ] **Step 2: Write the example queries and run each against the loaded graph.** Each must return at least one row. If Neo4j isn't available, mark this step pending.
  - The subclass closure: ``MATCH (c:Resource {curie:'foaf:Person'})-[:`rdfs:subClassOf`*1..]->(sup) RETURN DISTINCT sup.curie``
  - The properties whose domain is Person or one of its superclasses, via ``(p)-[:`rdfs:domain`]->(d)`` with `d` in the closure
  - The candidates in a namespace: a `-status` companion Statement has the curated Statement as its subject, so the direct layer gives ``(s:Statement {namespace:$ns})-[:`context:status`]->(c:Resource {curie:'context:candidate'})``. Confirm the concept's curie in `context/status.yaml`, and return `s.uid` and `s.predicate`.
  - Provenance: the Statements whose SUBJECT is a given Statement node, from `prov/statements.yaml`
  - `shortestPath` between two resources by curie
  - Predicate usage per namespace: `MATCH ()-[r]->() WHERE r.statement IS NOT NULL RETURN r.namespace, type(r), count(*) ORDER BY 3 DESC`

- [ ] **Step 3: Commit**

```bash
git add .claude/skills/neo4j-export/SKILL.md AGENTS.md
git commit -m "docs(neo4j-export): skill guide with graph model and example Cypher"
```

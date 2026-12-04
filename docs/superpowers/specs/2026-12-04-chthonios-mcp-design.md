# chthonios MCP server: design

Date: 2026-12-04. Status: awaiting approval.

## Intent

An ontologist models a corpus with the `corpus-to-statements` skill and looks at it with the `graph-view` skill. Throughout, they ask the chthonios service questions ("which Statements in `acme` are still candidates?", "what does FOAF say a Person can have?", "who heads Acme, and on what evidence?"). Today the agent answers by hand-building `curl` URLs with `w=` filters and exact `apiVersion/ns/Kind/name` references, and by running `terms.py` over this repo's YAML, so term lookup only works inside this repo.

The MCP server gives the agent a typed, configurable interface to the service and a cached catalogue of the reference vocabularies. The agent (the model already in the conversation) translates the ontologist's questions into structured queries using these tools. The MCP doesn't call an LLM itself.

The MCP, the two skills and the service make up one working set: the skills say *how* to model and view, and the MCP is *how they talk to the service*, from any repo.

## Goals

- Configurable server URL and HTTP headers (authorization included), with named profiles.
- A cache of the reference set (every term's exact reference, kind, label, comment, domain, range, super-terms; every kind's accepted properties). It's built from the server, stored per server outside any repo, and reusable from any repo.
- Tools that make a correct query easy and a wrong one hard: CURIEs resolve to exact references, `apiVersion` is always supplied, `w=` is encoded correctly, and pagination is handled.
- Read and write: apply resources, set a Statement's curation status, delete, and upload documents. Authorization is the server's job (RBAC). The MCP doesn't add its own guard.
- Plain JavaScript (ES modules, Node ≥ 20), no build step, minimal dependencies.
- The skills use the MCP when it's present, and keep their scripts as a fallback inside this repo.

## Non-goals

- No LLM inside the MCP (no sampling, no API key). The agent translates questions into queries.
- No graph rendering in the MCP. `graph-view`'s `render.py` stays the renderer. The MCP feeds it data.
- No reasoning (subclass closure in queries, inference). Super-terms are reported, not applied.
- No replacement of `check.py`. It stays the corpus checker.

## Anti-goals (failures even if it "works")

- A tool that silently drops `apiVersion`, or returns a Statement from `rdf.chthonios.org/v1` when `context.chthonios.org/v1` was meant.
- References made up from labels rather than looked up. When a CURIE is ambiguous or unknown, the tool says so and lists the candidates. It never guesses.
- Secrets in config files committed to repos, or in logs and tool output.
- A stale cache shown as truth with no way to tell. Every cache answer carries its build time and server.

## Constraints (from the service and this repo)

- Every list, get or delete by kind needs `?apiVersion=`. Kind names collide (`Statement`, `Resource`, `Class`, `Person` ...).
- Statement queries: `GET /kinds/Statement?apiVersion=context.chthonios.org/v1&w=...` (all namespaces) or `/namespaces/<ns>/Statement?...`. Index columns are `subject`, `predicate`, `object`, `context`, plus the flags `bounded` and `boundedPredicate`. A reference in a `w=` is `apiVersion/ns/Kind/name`, and a literal is its value cut to 512 characters. Combine conditions by repeating `w=` (an `and` inside one `w=` returns nothing). `like` with `%` works on names.
- A list response is `{metadata: {count, continue?, size?}, spec: {items: [...]}}`, paged by `offset`/`limit`.
- `POST /apply` takes multi-document YAML (`Content-Type: application/yaml`). About 1,000 documents or more outlast the 60-second reply and return 504, possibly partway. So applies are batched and then verified (as in `tools/apply.py`).
- Documents: `POST /documents/<ns>` multipart (`document=@file;type=...`), `GET /documents/<ns>/<file>`.
- Kinds: `GET /kinds/CustomResourceDefinition?w=name like <group-with-dashes>%`. A CRD's `spec...schema.properties.spec.properties` holds its prefix groups and properties.
- Names are matched case-insensitively. Some terms are renamed (`org:organization` → `organization-2`, real CURIE in the annotation `rdf.chthonios.org/curie`).

## Approaches considered

1. **The agent translates, the MCP offers typed tools and a term cache** (chosen). Cheap, easy to inspect, no second model, and the ontologist can see the exact query.
2. **The MCP translates with an LLM** (`ask(question)` via sampling or an API key). Self-contained, but it adds a second model, costs more, and its translation is harder to check. Rejected.
3. **A mix**: typed tools plus an `ask` that matches words to terms without an LLM. Not chosen, but `search_terms` and the `query-guide` prompt cover most of its value.

On writes: unrestricted read and write was chosen. RBAC on the chthonios server decides what a profile's headers may do.

## Design

### Package and layout

In this repo at `mcp/`, package `chthonios-mcp`, `"type": "module"`, `bin: chthonios-mcp`. Dependencies: `@modelcontextprotocol/sdk`, `zod` (the SDK's schema peer) and `yaml` (to split and batch applies, and read apply files). It talks to the server with Node's built-in `fetch`, over stdio transport.

```
mcp/
  package.json
  README.md               install, config, tools, using it from another repo
  bin/chthonios-mcp.js    entry: parse args, load config, start server
  src/config.js           profiles, ${ENV} interpolation, redaction
  src/client.js           HTTP: base URL + headers, list paging, apply batching, upload
  src/refs.js             CURIE <-> reference <-> index key; literal handling
  src/cache.js            build/load/refresh the term catalogue and kind schemas
  src/tools/*.js          one module per tool group (terms, statements, resources, write, documents, cache)
  src/prompts.js          query-guide prompt
  test/*.test.js          node:test; a fake server for client and tool tests
```

Other repos use it through their `.mcp.json`: `{"mcpServers": {"chthonios": {"command": "node", "args": ["/path/to/chthonios-context/mcp/bin/chthonios-mcp.js"]}}}`, or `npx` once published. This repo gets a checked-in `.mcp.json` pointing at `mcp/`.

### Config

Lookup order: `--config <file>`, then `$CHTHONIOS_MCP_CONFIG`, then `~/.config/chthonios-mcp/config.json`. If there's none, a single implicit profile uses `http://localhost:8080/iac` with no headers.

```json
{
  "profile": "local",
  "profiles": {
    "local": { "baseUrl": "http://localhost:8080/iac", "headers": {} },
    "shared": {
      "baseUrl": "https://chthonios.example.org/iac",
      "headers": { "Authorization": "Bearer ${CHTHONIOS_TOKEN}" },
      "referenceNamespaces": ["rdfs", "rdf", "..."]
    }
  },
  "cacheDir": "~/.cache/chthonios-mcp",
  "timeoutMs": 120000,
  "applyBatch": 150
}
```

- Choosing the profile: `--profile`, then `$CHTHONIOS_PROFILE`, then `profile`. Every tool also takes an optional `profile` argument, so one session can compare servers.
- `${VAR}` is interpolated in `baseUrl` and header values from the environment. An unset variable is a config error that names the variable.
- `referenceNamespaces` defaults to the 21 namespaces this repo loads (`context` plus the 20 vocabularies).
- Header values are never echoed. `config_info` shows header *names* only.

### The term cache

Built from the server, one file per server and reference-namespace set: `<cacheDir>/<host>_<port><path-slug>_<8-hex hash of the sorted referenceNamespaces>/catalogue.json`, with `builtAt`, `baseUrl`, `serverCounts` and `missingNamespaces` (reference namespaces the server doesn't have, skipped).

**Build.** For each reference namespace, list its Statements (`/namespaces/<ns>/Statement?apiVersion=context.chthonios.org/v1`, paged). The whole reference set is about 9,100 Statements. Each Statement's subject is the term's exact reference. The cache gathers, per subject:
- `ref` `{namespace, apiVersion, kind, name}` and `curie` (from the `rdf.chthonios.org/curie` annotation if renamed, else `ns:name`),
- `types` (`rdf:type` objects), `label` (`rdfs:label`, `skos:prefLabel`), `comment`/`definition` (`rdfs:comment`, `skos:definition`),
- `domain`, `range`, `subClassOf`, `subPropertyOf`, `inverseOf`, `broader`, `inScheme`, `deprecated`.

Statements in the reference namespaces whose subject is in another namespace (allowed by the generator rules) are attached to that subject. `category` is `class`, `property` or `individual`, from the kind (as in `terms.py`).

**Kind schemas.** Fetched lazily per API group from the CRDs and cached alongside (`kinds/<group>.json`): each kind's prefix groups and properties with their value type (`Literals`, `<X>Refs`, `Values`, ...).

**Freshness.** The cache loads on first use. It's rebuilt when it's missing, when `refresh_cache` is called, or when it's older than `cacheTtlHours` (default 168), in which case it's rebuilt in the background while the old copy keeps serving. Every tool result that comes from the cache includes `cache: {builtAt, baseUrl}`.

**Local terms.** `search_terms`/`get_term` can also take `includeNamespaces: ["acme"]`, which reads those namespaces live (not cached), so a corpus's proposed terms are found. This replaces `terms.py --with`.

### Reference resolution (src/refs.js)

Inputs anywhere a reference is expected may be:
- a CURIE `org:headOf` (looked up in the cache; renamed terms resolve by their real CURIE as well as their name),
- `ns:name` for a non-reference namespace, with `kind` and `apiVersion` given alongside, or the namespace's resources searched live,
- a full reference object,
- an index key `apiVersion/ns/Kind/name`.

Ambiguity (one CURIE, several references) and misses return an error listing the candidates (from `search_terms`). Nothing is guessed.

Output references are always full objects with `apiVersion`, plus their `curie` for display.

### Tools

Read:

| Tool | Does |
|---|---|
| `config_info` | Active profile, base URL, header names, cache status (built at, term count, namespaces) |
| `search_terms` | `query` words (all must match name, label, comment or definition; name > label > comment ranking), `category` class/property/individual, `namespaces`, `includeNamespaces`, `limit` |
| `get_term` | One term in full: exact reference, types, label, comment, domain, range, super- and sub-terms, and the kinds whose spec accepts it |
| `kind_properties` | `apiVersion`, `kind`: the spec's prefix groups and properties and their value types |
| `query_statements` | `subject`, `predicate`, `object`, `context` (each a CURIE, reference, index key or literal), `bounded`, `boundedPredicate`, `namespace` (omit for all namespaces), `where` (extra raw `w=` clauses), `limit` (default 100), `offset`, `all` (follow pages up to `maxItems`, default 2000). Returns the count, compact rows (`s`, `p`, `o`, `c` as CURIEs/literals, name, namespace, evidence and claim annotations), and the **exact URL** queried, so the ontologist can see and reuse it |
| `describe` | One resource: its spec, its Statements out (subject = it) and in (object = it), and the Statements about those Statements (status, source), grouped by predicate |
| `list_by_status` | `namespace`, `status` (CURIE; core or gate concepts), optional `context` graph: the status Statements and the Statements they're about |
| `get_resource` / `list_resources` | Any kind by `apiVersion`, `kind`, `namespace`, `name` or `w=` |
| `get_document` | `/documents/<ns>/<file>` as text (size-capped) |
| `save_statements` | Runs a `query_statements` query (all pages) and writes the result as a `ResourceList` JSON file to `path`, for `render.py`. The graph view then works against servers that need auth headers, which `render.py`'s own URL fetching can't send |

Write (the server's RBAC decides what's allowed):

| Tool | Does |
|---|---|
| `apply` | `yaml` text or `files` (paths). Splits documents, posts in batches of `applyBatch`, then lists each kind/namespace touched and re-applies what's missing once (the `tools/apply.py` logic). Reports per-kind counts and any still missing |
| `set_status` | `statement` (reference or `ns`/`name`), `status` CURIE, optional `context`. Writes or replaces `<statement>-status` with the given status, keeping its existing `spec.context` when none is given |
| `delete` | By `apiVersion`, `kind`, `namespace`, `name`. `deleteStatusToo` (default true for a context Statement) also deletes `<name>-status` |
| `upload_document` | `namespace`, `path`, `contentType` (inferred from the extension): multipart upload, then a GET to confirm 200 |
| `refresh_cache` | Rebuilds the catalogue (and drops cached kind schemas) for the profile |

Errors return the HTTP status, the server's message, and the request method and URL (without headers).

### Prompt and resources

- Prompt `query-guide`: how to turn a question into tool calls. Find terms first (`search_terms` → `get_term`). Prefer `query_statements` with CURIEs. Name the graph with `context`. Find status with `list_by_status`. Show the URL to the user. Includes the patterns: statements about statements, the `rdf` vs `context` `Statement` collision, and paging.
- Resource `chthonios://context/index.md`: `/documents/context/index.md` from the server, the reader-facing overview.

### Skills integration

- `corpus-to-statements`: the Requirements say "use the chthonios MCP tools when available; otherwise the scripts". The tool equivalents go next to each `terms`/`curl`/`apply.py` command: `search_terms`/`get_term`/`kind_properties` for `terms.py`, `query_statements`/`list_by_status` for the queries, `apply`/`set_status`/`delete` for Phase 9, `upload_document` for Phase 1. `check.py` is unchanged (it reads the repo YAML catalogue; outside this repo it isn't available, which the skill says).
- `graph-view`: adds "with the MCP, `save_statements` then `render.py <file>`", and `upload_document` + `apply` for publishing.
- `AGENTS.md`: a line under Tools, and the `.mcp.json`.

### Testing

`node --test`. Unit tests for config (profiles, interpolation, redaction), refs (CURIE/key/object round trips, renamed terms, ambiguity) and the cache build (from a fixture of Statements). Tool tests against an in-process fake server (`node:http`) that records requests: `apiVersion` always present, `w=` encoding, paging, apply batching and the missing-resource re-apply. Then a manual smoke test against the local service once it's running: build the cache, compare term counts with this repo's YAML (`classes`/`properties`/`instances`), run the `context/index.md` example queries, and do a round trip of apply, `set_status` and delete in a scratch namespace (only with the user's go-ahead, because the service is shared).

## Left to the builder

- Exact zod schemas and tool descriptions. Keep the descriptions precise about `apiVersion` and CURIEs, because they're what the agent reads.
- Compact row format details, and size caps on tool output (truncate with a count and the URL to page on).
- Ranking ties in `search_terms`.
- How the background cache rebuild is serialised (one build at a time per profile).

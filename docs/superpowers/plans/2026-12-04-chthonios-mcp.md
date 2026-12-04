# chthonios MCP server Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A stdio MCP server in plain JavaScript that lets an agent query and change a chthonios service through typed tools, using a cached catalogue of the reference vocabularies built from the server.

**Architecture:** `mcp/` package. Pure modules (`config`, `refs`, `catalogue`) are unit-tested. `client` wraps `fetch` with the profile's base URL and headers. `cache` builds the catalogue from reference-namespace Statements and persists it per server. Tool modules register on an `McpServer` and are tested against an in-process fake chthonios server.

**Tech Stack:** Node ≥ 20 (ES modules, built-in `fetch`, `node:test`), `@modelcontextprotocol/sdk`, `zod`, `yaml`.

**Spec:** `docs/superpowers/specs/2026-12-04-chthonios-mcp-design.md`

## Global Constraints

- Plain JavaScript ES modules, `"type": "module"`, no build step, `"engines": {"node": ">=20"}`.
- Dependencies are exactly `@modelcontextprotocol/sdk`, `zod` and `yaml`. No HTTP library (use `fetch`).
- Every by-kind request carries `apiVersion`. The context Statement is `context.chthonios.org/v1`, never `rdf.chthonios.org/v1` unless asked.
- References are `{namespace, apiVersion, kind, name}`. Index keys are `apiVersion/namespace/Kind/name`. Literals in `w=` are the value cut to 512 characters.
- Combine filters by repeating `w=`, never with `and` inside one.
- Header values never appear in tool output, errors or logs. Only header names do.
- Config lookup: `--config`, then `$CHTHONIOS_MCP_CONFIG`, then `~/.config/chthonios-mcp/config.json`, then the implicit profile `{baseUrl: "http://localhost:8080/iac", headers: {}}`. Profile: `--profile`, then `$CHTHONIOS_PROFILE`, then `profile`.
- Defaults: `cacheDir` `~/.cache/chthonios-mcp`, `timeoutMs` 120000, `applyBatch` 150, `cacheTtlHours` 168, query `limit` 100, `all` cap `maxItems` 2000.
- Default `referenceNamespaces`: `context rdfs rdf dcam dc dcterms dcmitype xsd owl skos skosxl foaf vann prov time vcard org dcat rfc bcp14 bibo`.
- The MCP adds no write guard. The server's RBAC decides.
- Ambiguous or unknown CURIEs are errors that list candidates. Never guess.
- Run tests with `cd mcp && npm test` (`node --test`).

## Review Focus

1. **Server down or returning non-JSON (HTML 404/504 pages).** Expect a tool error naming the method, URL and status, not a crash or a JSON parse stack. Tested in Task 3 (`client: non-JSON error body`).
2. **A `${VAR}` in config that isn't set.** Expect a startup error naming the variable and no request sent with a literal `${VAR}`. Tested in Task 1.
3. **A corrupt or partial cache file** (killed mid-write). Expect a rebuild, not a crash. Writes are atomic (temp file + rename). Tested in Task 4.
4. **A renamed term** (`org:organization` → name `organization-2`). Expect it to resolve by its real CURIE, and `org:organization-2` to resolve too. Tested in Task 2/4.
5. **A large result** (a whole namespace's Statements). Expect a truncated tool result with the total count and the URL to page on, not megabytes of text. Tested in Task 6.

---

## File structure

```
mcp/package.json, mcp/README.md, mcp/.gitignore (node_modules)
mcp/bin/chthonios-mcp.js       entry
mcp/src/config.js              loadConfig, getProfile, redact
mcp/src/refs.js                pure reference/CURIE/key/literal helpers
mcp/src/client.js              Client: get, list, listAll, applyYaml, upload, del
mcp/src/catalogue.js           pure: buildCatalogue(statements), search, getTerm
mcp/src/cache.js               CatalogueCache: load/refresh/persist per profile; kindSchemas
mcp/src/resolve.js             Resolver: CURIE/ref/key -> reference, with candidates on error
mcp/src/server.js              createServer(ctx) -> McpServer (tools, prompt, resource)
mcp/src/tools/terms.js         config_info, search_terms, get_term, kind_properties, refresh_cache
mcp/src/tools/statements.js    query_statements, describe, list_by_status, save_statements
mcp/src/tools/resources.js     get_resource, list_resources, get_document
mcp/src/tools/write.js         apply, set_status, delete, upload_document
mcp/src/tools/util.js          result(obj), error(e), truncate(rows, cap)
mcp/src/prompts.js             query-guide text
mcp/test/fake-server.js        in-process chthonios stand-in
mcp/test/fixtures/statements.json   ~40 reference Statements (foaf, org, rdfs, dcterms, context status)
mcp/test/*.test.js
.mcp.json                      this repo's registration
```

---

### Task 1: Package scaffold and config

**Files:**
- Create: `mcp/package.json`, `mcp/.gitignore`, `mcp/src/config.js`
- Test: `mcp/test/config.test.js`

**Interfaces:**
- Produces: `loadConfig({configPath?, env?, argv?}) -> Config` where `Config = {profile: string, profiles: {[name]: Profile}, cacheDir, timeoutMs, applyBatch, cacheTtlHours}`. `getProfile(config, name?) -> Profile` where `Profile = {name, baseUrl (no trailing slash), headers: {[k]: string}, referenceNamespaces: string[]}`, interpolated. `redact(profile) -> {name, baseUrl, headerNames: string[], referenceNamespaces}`.

- [ ] **Step 1: Write `package.json`** with `name: chthonios-mcp`, `type: module`, `bin: {"chthonios-mcp": "bin/chthonios-mcp.js"}`, `scripts.test: "node --test test/"`, engines node >=20, and the three dependencies. Run `cd mcp && npm install`. Expected: installs, `package-lock.json` written.
- [ ] **Step 2: Write the failing tests**

```js
test('no config file gives implicit local profile', () => {
  const c = loadConfig({ configPath: '/nonexistent.json', env: {} });
  const p = getProfile(c);
  assert.equal(p.baseUrl, 'http://localhost:8080/iac');
  assert.deepEqual(p.headers, {});
  assert.equal(p.referenceNamespaces.length, 21);
});
test('interpolates ${VAR} in baseUrl and headers', ...)   // env {T:'abc'} -> headers.Authorization === 'Bearer abc'
test('unset ${VAR} throws naming the variable', ...)      // assert.throws(..., /CHTHONIOS_TOKEN/)
test('profile precedence: argv --profile > env CHTHONIOS_PROFILE > file', ...)
test('config path precedence: argv --config > env CHTHONIOS_MCP_CONFIG > ~/.config/...', ...)
test('redact shows header names only', () => {
  const r = redact({ name: 'x', baseUrl: 'u', headers: { Authorization: 'secret' }, referenceNamespaces: [] });
  assert.deepEqual(r.headerNames, ['Authorization']);
  assert.ok(!JSON.stringify(r).includes('secret'));
});
test('trailing slash stripped from baseUrl; ~ expanded in cacheDir', ...)
test('unknown profile name throws listing known profiles', ...)
```

- [ ] **Step 3: Run** `cd mcp && node --test test/config.test.js`. Expected: FAIL (module not found).
- [ ] **Step 4: Implement `mcp/src/config.js`.** Interpolation happens in `getProfile`, so an unused profile's unset variables don't fail startup.
- [ ] **Step 5: Run the tests.** Expected: PASS.
- [ ] **Step 6: Commit** `feat(mcp): package scaffold and profile config`

### Task 2: Reference helpers

**Files:**
- Create: `mcp/src/refs.js`
- Test: `mcp/test/refs.test.js`

**Interfaces:**
- Produces:
  - `isRef(x) -> boolean` (an object with `namespace`, `apiVersion`, `kind`, `name`)
  - `refToKey(ref) -> "apiVersion/ns/Kind/name"`
  - `keyToRef(key) -> ref | null` (a key has exactly 4 `/`-separated parts and its first part contains `.chthonios.org` or a `.`; else null)
  - `refCurie(ref, annotations?) -> "ns:name"` (uses `annotations['rdf.chthonios.org/curie']` when present)
  - `parseCurie(s) -> {prefix, local} | null` (no `/`, a single `:`, not starting with `http`)
  - `literalKey(v) -> string` (scalar → String; `{value}` → String(value); cut to 512)
  - `indexValue(x) -> string` (ref → key, else `literalKey`)
  - `compactTerm(x) -> string` for display (ref → curie, `{value,language}` → `"v"@lang`, `{value,datatype}` → `"v"^^dt`, scalar → JSON)

- [ ] **Step 1: Write failing tests**: round trip `refToKey`/`keyToRef` on `{namespace:'org',apiVersion:'owl.chthonios.org/v1',kind:'ObjectProperty',name:'headOf'}` ↔ `owl.chthonios.org/v1/org/ObjectProperty/headOf`. `keyToRef('a/b')` is null. `refCurie` with the annotation `org:organization` on name `organization-2` returns `org:organization`. `parseCurie('http://x')` is null. `literalKey('x'.repeat(600)).length === 512`. `compactTerm({value:'Acme',language:'en'}) === '"Acme"@en'`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(mcp): reference, CURIE and index-key helpers`

### Task 3: HTTP client and fake server

**Files:**
- Create: `mcp/src/client.js`, `mcp/test/fake-server.js`
- Test: `mcp/test/client.test.js`

**Interfaces:**
- Consumes: `Profile` (Task 1).
- Produces:
  - `class ChthoniosError extends Error {status, method, url, body}`. The message is `"<METHOD> <url> -> <status>: <server message or first 300 chars of body>"`.
  - `new Client(profile, {timeoutMs, applyBatch})` with:
    - `url(path, params?) -> string`. `params` is an object whose array values repeat the key (`{w: ['a = 1','b = 2']}` → `w=a%20%3D%201&w=b%20%3D%202`).
    - `async get(path, params?) -> json`, `async getText(path) -> string`
    - `async list(path, params) -> {items, count, url}` (one page)
    - `async listAll(path, params, maxItems) -> {items, count, truncated, url}`. Pages with `offset`/`limit=1000` until a short page or `maxItems`.
    - `async applyYaml(docs: object[]) -> {applied, batches: [{size,status}], missing: ref[], reapplied: number}`. Posts YAML (`yaml.stringify` of each doc joined by `---\n`) in `applyBatch` chunks to `/apply`, then for each namespaced `(namespace, apiVersion, kind)` lists `/namespaces/<ns>/<Kind>?apiVersion=<api>` (all pages) and re-posts the missing docs once.
    - `async upload(namespace, filePath, contentType) -> {status, url}`, multipart via `FormData` + `Blob`, field `document`, then GET `/documents/<ns>/<basename>` to confirm.
    - `async del(path, params) -> {status}`
  - Every request sends `profile.headers`. Non-2xx throws `ChthoniosError`. A non-JSON body on a JSON call throws `ChthoniosError` too.
- `fake-server.js` exports `startFake({statements, resources, documents, crds}) -> {baseUrl, requests: [{method, url, headers, body}], close()}`. It implements: GET list for `/kinds/Statement` and `/namespaces/<ns>/<Kind>` with `apiVersion` required (400 otherwise), `w=` filtering on `subject|predicate|object|context = <value>` and `name like <pat>` (`%` wildcard), `offset`/`limit`, a response `{metadata:{count}, spec:{items}}`; GET single `/namespaces/<ns>/<Kind>/<name>`; `POST /apply` (YAML; it stores the docs, and `failAfter` in its options drops docs after N to simulate a partial 504); `DELETE`; `POST /documents/<ns>` multipart and `GET /documents/<ns>/<file>`; GET `/kinds/CustomResourceDefinition`. It indexes a Statement's s/p/o/c with `refs.indexValue`.

- [ ] **Step 1: Write failing tests**
  - `sends profile headers on every request` (fake records `authorization: Bearer t`)
  - `url encodes repeated w=`
  - `listAll pages until short page and reports truncated at maxItems` (2,500 fixture Statements, maxItems 2000 → 2000 items, truncated true)
  - `non-JSON error body` (fake returns `text/html` 504 → `ChthoniosError` with status 504 and the URL in its message, no `SyntaxError`)
  - `applyYaml batches and re-applies missing` (300 docs, batch 150, fake `failAfter: 200` on the first pass → `reapplied === 100`, `missing.length === 0`)
  - `upload posts multipart and confirms`
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement `fake-server.js` then `client.js`.**
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(mcp): HTTP client with paging, batched apply and fake server`

### Task 4: Catalogue and cache

**Files:**
- Create: `mcp/src/catalogue.js`, `mcp/src/cache.js`, `mcp/test/fixtures/statements.json`
- Test: `mcp/test/catalogue.test.js`, `mcp/test/cache.test.js`

**Fixture:** About 40 Statements copied, with their exact shape, from this repo's `foaf/statements.yaml`, `org/statements.yaml`, `dcterms/statements.yaml`, `rdfs/statements.yaml` and `context/status.yaml`: `foaf:Person` (type, label, comment, subClassOf), `foaf:name`, `org:headOf` (domain, range), `org:organization-2` with its `rdf.chthonios.org/curie` annotation (find it with `grep -n organization-2 org/*.yaml`), `dcterms:title`, `context:status`, `context:candidate`. Convert them with a one-off `python3 -c` (yaml → json), not by hand.

**Interfaces:**
- Produces (catalogue.js, pure):
  - `buildCatalogue(statements, {baseUrl, builtAt}) -> Catalogue` where `Catalogue = {baseUrl, builtAt, terms: {[key]: Term}, byCurie: {[lowercase curie]: key[]}}` and `Term = {key, ref, curie, category, types[], label, comment, definition, domain[], range[], subClassOf[], subPropertyOf[], inverseOf[], broader[], inScheme[], deprecated}`. Values are reference keys or display strings. Predicates are matched by key suffix `/<ns>/<Kind>/<name>`. Statement subjects are the terms. `byCurie` indexes both the annotation CURIE and `ns:name`.
  - `category(kind) -> 'class'|'property'|'individual'` (`Class`, `Datatype` → class; kind contains `Property` → property).
  - `searchTerms(cat, words[], {category?, namespaces?, limit=20}) -> Term[]`. Every word must occur (case-insensitive) in the name, label, comment or definition. The score is 3 per word in the name, 2 in the label, 1 in the comment or definition. Sort by score desc, then curie.
  - `getTerm(cat, curieOrKey) -> {term} | {candidates: Term[]}`. `candidates` holds all `byCurie` hits when there's more than one, or the top 5 `searchTerms` on the local name when there are none.
  - `subTerms(cat, key) -> key[]` (terms whose subClassOf/subPropertyOf contains key).
- Produces (cache.js):
  - `new CatalogueCache(client, profile, {cacheDir, cacheTtlHours})`
  - `dir() -> <cacheDir>/<host>_<port><path with / -> _>`
  - `async get() -> Catalogue`. Loads from disk. Builds when the file is missing or invalid. When stale, returns the old copy and starts one background rebuild (single-flight promise).
  - `async refresh() -> Catalogue`. Lists `/namespaces/<ns>/Statement?apiVersion=context.chthonios.org/v1` for every reference namespace (listAll, no cap), builds and writes `catalogue.json` atomically (`.tmp` + `rename`), and deletes `kinds/`.
  - `async kindSchema(apiVersion, kind) -> {groups: {[prefix]: {[prop]: valueType}}} | null`. Fetches `/kinds/CustomResourceDefinition` with `w=name like <group with . → ->%`, finds the kind's CRD and reads `spec.versions[0].schema.openAPIV3Schema.properties.spec.properties` (check the real path against `foaf/CustomResourceDefinitions.yaml` and `terms.py cmd_props`; use whichever that file shows). valueType is the `$ref` basename or `type`. Cached per group in `kinds/<group>.json`.

- [ ] **Step 1: Write failing catalogue tests**
  - `foaf:Person is a class with label and subClassOf`
  - `org:organization resolves to name organization-2; org:organization-2 resolves too`
  - `search "head" property finds org:headOf first`
  - `getTerm unknown returns candidates, never a term`
  - `getTerm ambiguous returns all candidates` (add two fixture subjects with the same curie, different kinds)
- [ ] **Step 2: Write failing cache tests** (with fake server + temp dir)
  - `refresh lists every reference namespace with apiVersion and writes catalogue.json`
  - `get reuses the file without network` (second `get` makes 0 requests)
  - `corrupt catalogue.json triggers a rebuild`
  - `stale cache returns old copy and rebuilds once in background` (two concurrent `get`s → one rebuild)
  - `kindSchema reads groups from fake CRD` (use one CRD from `foaf/CustomResourceDefinitions.yaml` converted to JSON as a fixture)
- [ ] **Step 3: Run.** Expected: FAIL.
- [ ] **Step 4: Implement `catalogue.js`, then `cache.js`.**
- [ ] **Step 5: Run.** Expected: PASS.
- [ ] **Step 6: Commit** `feat(mcp): term catalogue built from the server, cached per server`

### Task 5: Resolver

**Files:**
- Create: `mcp/src/resolve.js`
- Test: `mcp/test/resolve.test.js`

**Interfaces:**
- Consumes: `CatalogueCache.get`, `getTerm`, `keyToRef`, `isRef`, `parseCurie`, `Client.list`.
- Produces: `class ResolveError extends Error {candidates: {curie, ref}[]}`. `new Resolver(cache, client)` with:
  - `async ref(input, {kind?, apiVersion?} = {}) -> ref`. A ref object passes through. A key goes through `keyToRef`. A CURIE: first the catalogue (`getTerm`). Otherwise, when `kind` and `apiVersion` are given, `{namespace: prefix, apiVersion, kind, name: local}` (no lookup). Otherwise GET `/namespaces/<prefix>/Statement?apiVersion=context.chthonios.org/v1&w=subject like %/<prefix>/%/<local>` (limit 5) to find the resource's ref from Statements about it. Several distinct refs or none → `ResolveError` with candidates.
  - `async indexValue(input) -> string`. A ref, key or CURIE goes to `refToKey(await ref(input))`. An object `{literal: v}` or a non-CURIE string goes to `literalKey`.
- [ ] **Step 1: Failing tests:** `CURIE from catalogue`, `renamed CURIE`, `key passthrough`, `corpus CURIE found via Statements` (fake has `acme` Statements about `acme:alice` as `foaf.chthonios.org/v1/acme/Person/alice`), `unknown CURIE throws ResolveError with candidates`, `"Acme Ltd" is a literal` (has a space, so not a CURIE).
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(mcp): resolve CURIEs, keys and literals to index values`

### Task 6: Server, read tools, prompt and resource

**Files:**
- Create: `mcp/src/server.js`, `mcp/src/tools/util.js`, `mcp/src/tools/terms.js`, `mcp/src/tools/statements.js`, `mcp/src/tools/resources.js`, `mcp/src/prompts.js`
- Test: `mcp/test/tools-read.test.js`

**Interfaces:**
- Consumes: everything above.
- Produces:
  - `createServer({config, ctxFor}) -> McpServer`, where `ctxFor(profileName?) -> {profile, client, cache, resolver}` is memoised per profile. Each tool takes an optional `profile` string.
  - `util.result(obj) -> {content:[{type:'text', text: JSON.stringify(obj, null, 1)}]}`, `util.error(e) -> {isError:true, content:[...]}` (for `ResolveError` it includes the candidates; for `ChthoniosError` the status, method and URL), `util.cap(rows, n=200) -> {rows, truncated, total}`.
  - Tool registration: `server.registerTool(name, {description, inputSchema: zodShape}, handler)`. Each group module exports `register(server, ctxFor)`.
  - Statement rows: `{name, namespace, s, p, o, c?, evidence?, claim?}` with s, p, o and c from `compactTerm` (annotations `context.chthonios.org/evidence`, `context.chthonios.org/claim`).
- Tools (inputs as in the spec's tool table):
  - `config_info`, `search_terms`, `get_term` (adds `subTerms`; `includeNamespaces` on search/get reads those namespaces' Statements live and merges them through `buildCatalogue`), `kind_properties`, `refresh_cache`.
  - `query_statements`. Builds `w=` from the resolved s/p/o/c (`subject = <indexValue>` ...), `bounded`/`boundedPredicate` (`bounded = true`), plus raw `where[]`. Path `/namespaces/<ns>/Statement` or `/kinds/Statement`, always `apiVersion=context.chthonios.org/v1`. Returns `{url, count, rows (capped 200), truncated}`.
  - `describe`. Resolves the input. GETs the resource. Statements with subject = it and object = it (cross-namespace, `/kinds/Statement`), then Statements whose subject is each of those (status, source), grouped by predicate CURIE.
  - `list_by_status`. `w=predicate = owl.chthonios.org/v1/context/ObjectProperty/status` and `w=object = <status key>` (plus `context` if given), then fetches each subject Statement. Rows plus status.
  - `save_statements`. Same filters as `query_statements` and `listAll` with `maxItems` (default 50000). Writes `{apiVersion:'iac.chthonios.org/v1', kind:'ResourceList', metadata:{count}, spec:{items}}` to `path` (resolved against the MCP process cwd and returned absolute). Returns `{path, count, url}`.
  - `get_resource`, `list_resources` (requires `apiVersion`), `get_document` (text, capped at 200,000 characters with `truncated`).
  - Prompt `query-guide` (from `prompts.js`) and resource `chthonios://context/index.md` (`getText('/documents/context/index.md')`).
- [ ] **Step 1: Failing tests**, using the SDK's in-memory transport (`InMemoryTransport.createLinkedPair()` from `@modelcontextprotocol/sdk/inMemory.js`, a `Client` from `@modelcontextprotocol/sdk/client/index.js`) against the fake server:
  - `tools/list contains the 12 read and cache tools` (config_info, search_terms, get_term, kind_properties, refresh_cache, query_statements, describe, list_by_status, save_statements, get_resource, list_resources, get_document)
  - `query_statements predicate org:headOf sends w=predicate = owl.chthonios.org/v1/org/ObjectProperty/headOf and apiVersion=context.chthonios.org/v1` (assert on `fake.requests`)
  - `query_statements unknown CURIE returns isError with candidates`
  - `query_statements caps rows at 200 with total and url` (fixture with 500 Statements in `acme`)
  - `list_by_status candidate returns the candidate Statements`
  - `describe returns out, in and statements-about grouped by predicate`
  - `save_statements writes a ResourceList render.py can load`: then run `.venv/bin/python -I .claude/skills/graph-view/scripts/render.py <file> --title t --out <tmp>.html` from the repo root inside the test via `child_process.execFileSync`. Skip the test when `.venv` is absent.
  - `config_info shows header names, not values`
  - `get_prompt query-guide mentions apiVersion and search_terms`
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement util, prompts, the three tool modules and server.js.** Tool descriptions state: inputs accept CURIEs (`org:headOf`), reference objects or `apiVersion/ns/Kind/name` keys. Statements are `context.chthonios.org/v1`. Find terms with `search_terms` before querying.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(mcp): read tools, query guide prompt and context resource`

### Task 7: Write tools

**Files:**
- Create: `mcp/src/tools/write.js`
- Modify: `mcp/src/server.js` (register write tools)
- Test: `mcp/test/tools-write.test.js`

**Interfaces:**
- Consumes: `Client.applyYaml/upload/del/get`, `Resolver.ref`.
- Tools:
  - `apply {yaml?: string, files?: string[]}`. Parses with `yaml.parseAllDocuments` (skips empty docs). Files are concatenated in order. Calls `applyYaml`, and returns its report plus per-kind counts.
  - `set_status {statement, status, context?}`. Resolves the statement (a CURIE `ns:name` means kind `Statement`, `apiVersion` `context.chthonios.org/v1`) and the status (catalogue, or the namespace's Concepts for gates). GETs the existing `<name>-status` (404 → none). Applies `{apiVersion:'context.chthonios.org/v1', kind:'Statement', metadata:{name:'<name>-status', namespace}, spec:{subject, predicate: context:status ref, object: status ref, context: given ?? existing.spec.context ?? statement's spec.context}}`. Returns before and after.
  - `delete {apiVersion, kind, namespace, name, deleteStatusToo?}`. `DELETE /namespaces/<ns>/<Kind>/<name>?apiVersion=`. For a `context.chthonios.org/v1` `Statement`, `deleteStatusToo` defaults true and also deletes `<name>-status` (a 404 there is fine).
  - `upload_document {namespace, path, contentType?}`. Content type from the extension: `.md` text/markdown, `.ttl` text/turtle, `.html` text/html, `.json` application/json, `.yaml`/`.yml` application/yaml, else application/octet-stream.
- [ ] **Step 1: Failing tests:** `apply from files reports counts`, `apply re-applies after partial 504`, `set_status creates -status with candidate→accepted, keeping context`, `set_status to a gate concept in the corpus namespace`, `delete Statement also deletes -status`, `upload_document infers text/markdown`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(mcp): apply, set_status, delete and upload_document`

### Task 8: Entry point, registration, docs and skills

**Files:**
- Create: `mcp/bin/chthonios-mcp.js`, `mcp/README.md`, `.mcp.json`
- Modify: `.claude/skills/corpus-to-statements/SKILL.md`, `.claude/skills/graph-view/SKILL.md`, `AGENTS.md`
- Test: `mcp/test/bin.test.js`

**Interfaces:**
- `bin/chthonios-mcp.js`: `#!/usr/bin/env node`. Parses `--config`, `--profile`. Runs `loadConfig`, then `createServer`, then `StdioServerTransport`. Logs only to stderr. A config error prints its message to stderr and exits 1.
- `.mcp.json`: `{"mcpServers": {"chthonios": {"command": "node", "args": ["mcp/bin/chthonios-mcp.js"]}}}`.

- [ ] **Step 1: Failing test** `bin starts and answers tools/list over stdio` (spawn with `StdioClientTransport`, env `CHTHONIOS_MCP_CONFIG` pointing at a temp config with the fake server's URL). Also `bin exits 1 naming an unset variable`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement the bin. `chmod +x`.**
- [ ] **Step 4: Run all tests** `cd mcp && npm test`. Expected: all PASS.
- [ ] **Step 5: Write `mcp/README.md`**: install (`npm install`), config (the spec's example, the lookup order, `${VAR}`), registering it in another repo's `.mcp.json` with an absolute path, the tool table, the cache location and `refresh_cache`.
- [ ] **Step 6: Edit the skills.** In `corpus-to-statements/SKILL.md` Requirements: "If the `chthonios` MCP server is connected, use its tools; the scripts below are the fallback inside this repo". Add a mapping table (`terms search`→`search_terms`, `terms get`→`get_term`, `terms props`→`kind_properties`, curl queries→`query_statements`/`list_by_status`, `apply.py`→`apply`, status flips→`set_status`, DELETE→`delete`, document upload→`upload_document`). Note that `check.py` needs this repo. In `graph-view/SKILL.md` Inputs/Publishing: "with the MCP: `save_statements` to a file, then `render.py <file>`; publish with `upload_document` and `apply`". Keep the existing wording otherwise.
- [ ] **Step 7: AGENTS.md**: add a `mcp/` row to the Tools table and a sentence on `.mcp.json` and the config file.
- [ ] **Step 8: Commit** `feat(mcp): stdio entry, registration, README and skill integration`

### Task 9: Live smoke test (needs the service running; ask before writing)

- [ ] **Step 1:** With the service up, call `refresh_cache`, then `config_info`. Expected: term count equals the number of documents in `*/classes.yaml */properties.yaml */instances.yaml` plus `context/status.yaml` terms, within the few cross-namespace subjects. Report any difference.
- [ ] **Step 2:** Run the `context/index.md` Access-table queries through `query_statements`/`get_term`/`describe`. Expected: non-empty results matching the curl output for the same URL.
- [ ] **Step 3 (only with the user's OK):** In a scratch namespace `mcp-smoke`, `apply` `context/resources/index.yaml`-style sample data, `set_status` to accepted, `delete`, and confirm with `query_statements`. Then delete the namespace's resources.
- [ ] **Step 4:** Report the results. Commit only fixes, as `fix(mcp): ...`.

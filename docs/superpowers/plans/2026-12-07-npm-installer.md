# The context pack as an npm installer: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Publish `@chthonios/context`, an npm package that carries the context pack and installs, upgrades, rewires (eval) and uninstalls it on a chthonios server through a wizard or flags, plus the `chthonios/context-eval` image and a `compose` command.

**Architecture:** A Node build script in `installer/` turns the repository's generated files into `installer/bundle/` with `plan.json` (ordered steps), `manifest.json` (every resource and document the plan creates) and `bundle.json`. A small engine executes the plan against the server's REST API. All install state lives on the server: the canary CRD and an installed-manifest document in `context`.

**Tech Stack:** Node ≥ 20 (ES modules, built-in `fetch`, `FormData`, `node:test`), `yaml`, `@clack/prompts`. No other runtime dependencies.

**Spec:** `docs/superpowers/specs/2026-12-07-npm-installer-design.md`

## Global Constraints

- Package name `@chthonios/context`; bin `chthonios-context`; versions `0.major.minor`; published with `npm publish --tag next`. Never `latest`, never `1.x`.
- Eval image `chthonios/context-eval:<package version>`. Server image stays `craigparra/chthonios` (tag pinned in `bundle.json`); it must contain chthonios commit `f3c5e64` ("Fix delete namespace").
- Default server `http://localhost:8080/iac`. Every request by kind carries `?apiVersion=`. Names compare case-insensitively.
- Apply batches: 150 documents by default, 10 for `CustomResourceDefinitions.yaml`. After each file: list what's on the server, re-apply what's missing once, fail if anything is still missing.
- The pack never applies or deletes the server's seeded core (API groups, iac ResourceSchemas, `iac-system`, aliases, log policies, the `Event` index policy). `default/ApiGroup`, `default/ResourceSchema/index.yaml`, `default/ResourceIndexPolicy/Event.yaml` and `default/ResourceLogPolicy` are not in the plan.
- The pack's own schemas `iac-chthonios-org-v1-dns-label-rfc-1123-context`, `iac-chthonios-org-v1-Metadata-context`, `iac-chthonios-org-v1-ResourceReference-context` (in `default/ResourceSchema/context.yaml`) are applied by the first plan step and referenced by every pack kind instead of the seeded `Metadata` and `ResourceReference`.
- Canary: `CustomResourceDefinition` `rdfs-chthonios-org-v1-Class` (`iac.chthonios.org/v1`, cluster-scoped).
- Installed manifest: document `installed-manifest.json` in namespace `context`.
- Routes are deleted and created, never updated.
- Nothing is applied during `npm install` (no lifecycle scripts). The CLI keeps no local state.
- Uninstall touches only the manifest's namespaces and cluster-scoped entries.

## Review Focus

1. **A server URL with a trailing slash or without `/iac`** (`http://host:8080/iac/`): should behave like `http://host:8080/iac`; a URL that answers but isn't chthonios should get "not a chthonios server", not a stack trace. → Task 3, `client normalises the base URL` and `probe rejects a non-chthonios server`.
2. **An install interrupted partway, then rerun**: it should resume, not be refused as "loaded another way". → Task 5, `an installing marker classifies as resumable`; Task 6, `install resumes after a failure`.
3. **A 504 on a batch that actually landed on the server**: the verify pass must count it, not double-fail. → Task 4, `a 504 batch that landed is not re-applied`.
4. **Upgrade where a namespace disappears from the new pack**: the namespace and everything in it go, using the same paged emptying as uninstall. → Task 6, `upgrade removes a dropped namespace`.
5. **The server's document size limit is too low** (code default 50,000): stop before applying anything, naming the setting `chthonios.service.iac.document.stores.default.max.size`. → Task 3, `probe reports the document size limit`.

---

## File structure

```
vocabularies.yaml                  # the single vocabulary list, in load order (new; repo root)
installer/
  package.json                     # @chthonios/context, bin, files: [bin, src, bundle], engines node>=20
  .gitignore                       # bundle/
  README.md                        # the npm package page: npx usage, flags, compose
  bin/chthonios-context.js         # argv → commands or wizard
  src/
    build/vocabularies.js          # read + check vocabularies.yaml
    build/plan.js                  # the plan steps
    build/manifest.js              # entries from the plan's files
    build/bundle.js                # copy files, write plan/manifest/bundle.json (npm run bundle)
    kinds.js                       # plural(), listPath()
    client.js                      # REST client for chthonios
    engine.js                      # run steps: apply+verify, upload, routes
    state.js                       # canary + installed manifest → state
    commands.js                    # install, upgrade, uninstall, verify, status, plan, eval
    compose.js                     # compose file text
    wizard.js                      # @clack/prompts flow
  test/
    fake-server.js                 # in-memory chthonios for unit tests
    *.test.js
    integration.test.js            # opt-in, against a real container
  scripts/release.sh               # build → throwaway server → views → bundle → tests
```

Data shapes, used by every task:

```js
// plan.json
{ version: "0.1.0", steps: [Step] }
// Step: { id: "kinds", phase: "kinds", type: "apply" | "upload" | "routes",
//         files?: ["rdfs/CustomResourceDefinitions.yaml", ...],   // apply
//         batch?: 10,                                              // apply
//         documents?: [{ file: "rdfs/index.md", namespace: "rdfs", contentType: "text/markdown" }], // upload
//         profiles?: { standalone: "eval/routes-standalone.yaml", full: "eval/routes-full.yaml" },  // routes
//         when?: "eval" }                                          // run only if eval != none
// manifest.json
{ entries: [Entry] }
// Entry: { step: "kinds", apiVersion, kind, namespace: string | null, name }      // resource
//      | { step: "documents", document: "index.md", namespace: "rdfs" }          // document
// installed-manifest.json (on the server)
{ state: "installing" | "installed", version, hash, eval: "none" | "standalone" | "full",
  installedAt: ISO string, entries: [Entry] }
```

---

### Task 1: The package, the vocabulary list, and the plan

**Files:**
- Create: `vocabularies.yaml`, `installer/package.json`, `installer/.gitignore`, `installer/src/build/vocabularies.js`, `installer/src/build/plan.js`
- Test: `installer/test/plan.test.js`

**Interfaces:**
- Produces: `readVocabularies(repoRoot: string): string[]` (throws if a directory with `CustomResourceDefinitions.yaml` is missing from the list, or a listed one has no directory); `buildPlan(repoRoot: string, vocabs: string[]): {steps: Step[]}`.

`vocabularies.yaml` is `vocabularies: [rdfs, rdf, dcam, dc, dcterms, dcmitype, xsd, owl, skos, skosxl, foaf, vann, prov, time, vcard, org, dcat, rfc, bcp14, bibo, eval, oslc, oslc-rm, oslc-qm, oslc-cm, oslc-config, sdlc]` (the `VOCABS` of `AGENTS.md`).

`package.json`: `"type": "module"`, `"bin": {"chthonios-context": "bin/chthonios-context.js"}`, `"files": ["bin", "src", "bundle", "README.md"]`, `"engines": {"node": ">=20"}`, `"publishConfig": {"access": "public", "tag": "next"}`, scripts `test` (`node --test test/`), `test:integration` (`CHTHONIOS_IT=1 node --test test/integration.test.js`), `bundle` (`node src/build/bundle.js`). Dependencies `yaml`, `@clack/prompts`. No `install`/`postinstall` scripts. `"chthonios": {"serverImage": "craigparra/chthonios:unstable"}` (the release updates the tag).

The steps, in order (ids are the phases):

| id | type | contents |
|---|---|---|
| `statement-kind` | apply | `default/CustomResourceDefinitions/Statement.yaml`, `default/ResourceIndexPolicy/context-chthonios-org-v1-Statement.yaml`, `default/ResourceIndexPolicy/rdf-chthonios-org-v1-Statement.yaml` |
| `namespaces` | apply | `default/Namespace/context.yaml`, `default/Namespace/index.yaml` |
| `value-schemas` | apply | `rdfs/schemas.yaml`, then each `<vocab>/ref-schemas.yaml` that has a document |
| `kinds` | apply, batch 10 | each `<vocab>/CustomResourceDefinitions.yaml` |
| `typed-resources` | apply | per vocab: `instances.yaml`, `classes.yaml`, `properties.yaml` (those that exist) |
| `status` | apply | `context/status.yaml`, `eval/gates.yaml` |
| `statements` | apply | each `<vocab>/statements.yaml` |
| `documents` | upload | `index.md` (text/markdown) and `index.ttl` (text/turtle) for `context`, each vocab, and `schema`; plus `rfc/rfc-bcp14-example.ttl` |
| `views` | upload + apply | per namespace with `<ns>/view.yaml`: upload `<ns>/index.html` (text/html), then apply `<ns>/view.yaml`. Two steps: `views-html` (upload) then `views` (apply) |
| `eval` | routes, when `eval` | `deploy/eval/assessment-index-policy.yaml` applied, then the profile's Routes |

- [ ] **Step 1: Write the failing tests** in `installer/test/plan.test.js`, against the real repository root (`new URL('../..', import.meta.url)`):
  - `readVocabularies returns the 27 vocabularies in order` — first `rdfs`, last `sdlc`, length 27.
  - `readVocabularies rejects an unlisted vocabulary` — on a temp copy of `vocabularies.yaml` without `sdlc`, throws with a message containing `sdlc`.
  - `the plan starts with the Statement kind and never applies the server core` — `steps[0].id === 'statement-kind'`; no step file matches `default/(ApiGroup|ResourceSchema|ResourceLogPolicy)/` or `ResourceIndexPolicy/Event.yaml`.
  - `kinds apply 10 at a time` — the `kinds` step has `batch: 10`.
  - `the eval step is conditional and carries both profiles` — `when === 'eval'`, `profiles` has keys `standalone` and `full`.
  - `every file the plan names exists` — except the `eval/routes-*.yaml` and view files, which are build outputs.
- [ ] **Step 2: Run** `cd installer && npm install && npm test` — Expected: FAIL (modules not found).
- [ ] **Step 3: Implement** `vocabularies.js` and `plan.js` (pure functions over the file system; `yaml` package to parse).
- [ ] **Step 4: Run** `npm test` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(installer): package skeleton, vocabulary list, load plan`.

### Task 2: The manifest and the bundle build

**Files:**
- Create: `installer/src/build/manifest.js`, `installer/src/build/bundle.js`, `installer/src/kinds.js`
- Test: `installer/test/manifest.test.js`, `installer/test/kinds.test.js`

**Interfaces:**
- Consumes: `readVocabularies`, `buildPlan` (Task 1).
- Produces: `buildManifest(root: string, plan): {entries: Entry[]}`; `buildBundle({repoRoot, outDir, version, commit, serverImage}): Promise<{hash: string}>`; `plural(kind: string): string`; `listPath(apiVersion: string, kind: string): string`. `bundle/bundle.json` = `{version, commit, hash, serverImage, evalImage: "chthonios/context-eval:<version>", canary: {apiVersion: "iac.chthonios.org/v1", kind: "CustomResourceDefinition", name: "rdfs-chthonios-org-v1-Class"}}`.

`plural` and `listPath` port `tools/apply.py` exactly: `Statement` → `statements`; `iac.*` → the Kind; otherwise `<group>-<plural>` with `owl ObjectProperty` → `owl-object-properties`.

The bundle copies every file the plan names to `bundle/<same path>`; renders `bundle/eval/routes-standalone.yaml` and `routes-full.yaml` by substituting only `${EVAL_TOPIC_URI}`, `${EVAL_QUEUE_URI}`, `${EVAL_URI}` in `deploy/eval/routes.yaml.tmpl` from the `.env` files (as `deploy/eval/render.sh` does: other `${...}` survive); drops view steps for namespaces with no `view.yaml` unless `--release`, which fails instead; computes `hash` as SHA-256 over the sorted paths and contents of `bundle/` excluding `bundle.json`.

- [ ] **Step 1: Write the failing tests:**
  - `plural matches apply.py` — `ObjectProperty`→`object-properties`, `Class`→`classes`, `Entity`→`entities`, `Day`→`days`; `listPath('owl.chthonios.org/v1','ObjectProperty') === 'owl-object-properties'`, `listPath('iac.chthonios.org/v1','Route') === 'Route'`, `listPath('context.chthonios.org/v1','Statement') === 'statements'`.
  - `the manifest lists the canary` — an entry `{apiVersion:'iac.chthonios.org/v1', kind:'CustomResourceDefinition', namespace:null, name:'rdfs-chthonios-org-v1-Class', step:'kinds'}`.
  - `the manifest counts every Statement` — entries with kind `Statement` and `step === 'statements'` equal the number of `^kind: Statement` lines across `<vocab>/statements.yaml` (11,058 today; compute, don't hard-code).
  - `routes render only the EVAL variables` — the rendered standalone file contains `seda:EVAL.EVIDENCE.V1` and still contains `${header[` or `${body}` wherever the template does.
  - `the bundle hash is stable` — two builds into two temp dirs give the same `hash`.
- [ ] **Step 2: Run** `npm test` — Expected: FAIL.
- [ ] **Step 3: Implement** `kinds.js`, `manifest.js`, `bundle.js` (with a CLI entry: `node src/build/bundle.js [--release]`, version from `package.json`, commit from `git rev-parse HEAD`).
- [ ] **Step 4: Run** `npm test && npm run bundle && ls bundle/plan.json bundle/manifest.json bundle/bundle.json` — Expected: PASS, three files listed.
- [ ] **Step 5: Commit** `feat(installer): manifest and bundle build`.

### Task 3: The chthonios client and the fake server

**Files:**
- Create: `installer/src/client.js`, `installer/test/fake-server.js`
- Test: `installer/test/client.test.js`

**Interfaces:**
- Produces `createClient({base: string, headers?: Record<string,string>, timeoutMs?: number})` returning:
  - `apply(docs: object[]): Promise<number>` — POST `/apply`, `Content-Type: application/yaml`, YAML multi-document; returns the HTTP status (never throws on 4xx/5xx; 504 is a status).
  - `listNames(namespace, apiVersion, kind): Promise<Set<string>>` — pages `limit=1000&offset=` on `listPath`, names lower-cased.
  - `exists(apiVersion, kind, namespace: string|null, name): Promise<boolean>` — GET `/namespaces/<ns or default>/<Kind>/<name>?apiVersion=`.
  - `deleteResource(apiVersion, kind, namespace|null, name): Promise<number>`.
  - `listNamespace(namespace, limit): Promise<{apiVersion, kind, name}[]>` — GET `/namespaces/<ns>?limit=`.
  - `deleteCollection(namespace, apiVersion, kind, limit): Promise<number>` — DELETE `/namespaces/<ns>/<listPath>?apiVersion=&limit=`.
  - `deleteNamespace(namespace): Promise<number>` — DELETE `/namespaces/<ns>`.
  - `upload(namespace, filename, contentType, body: Buffer|string): Promise<number>` — multipart field `document`.
  - `getDocument(namespace, filename): Promise<string|null>` — null on 404.
  - `deleteDocument(namespace, filename)` — DELETE `/namespaces/<ns>/Document/<filename>?apiVersion=iac.chthonios.org/v1`.
  - `probe(): Promise<{ok: boolean, reason?: string, maxDocumentSize?: number}>` — GET `/namespaces/default/ApiGroup/iac.chthonios.org?apiVersion=iac.chthonios.org/v1` must be 200 with that name; then uploads a 1 MB scratch document to `iac-system` as `.chthonios-context-probe`, deletes it, and reports `maxDocumentSize` too small if refused.
- Produces `startFakeServer(): Promise<{base: string, state, close()}>` in `test/fake-server.js`: in-memory resources keyed by `(apiVersion, kind, namespace, lower(name))` and documents keyed by `(namespace, filename)`, implementing exactly the calls above with the real server's behaviours: a CRD must exist before an instance is applied (400 otherwise, whole request); deleting a CRD keeps instances; `deleteNamespace` deletes at most 1,000 contents then the Namespace; `listPath` routing; a `failNext(n, status)` hook to make the next n applies return `status` while still storing (or not, `land: boolean`) the documents.

- [ ] **Step 1: Write the failing tests** (against the fake):
  - `client normalises the base URL` — `http://x/iac/` and `http://x/iac` produce the same request URLs.
  - `apply returns 504 without throwing`.
  - `listNames pages past 1,000` — 2,500 Statements in a namespace are all listed.
  - `probe rejects a non-chthonios server` — against a plain `http.createServer` answering 200 `hello`: `ok === false`, reason contains `not a chthonios server`.
  - `probe reports the document size limit` — fake configured with `maxDocumentSize: 50000`: `ok === false`, reason contains `chthonios.service.iac.document.stores.default.max.size`.
  - `headers are sent` — `headers: {Authorization: 'Bearer t'}` arrives on every request.
- [ ] **Step 2: Run** `npm test` — Expected: FAIL.
- [ ] **Step 3: Implement** the fake, then `client.js` with `fetch` and `FormData`/`Blob`.
- [ ] **Step 4: Run** `npm test` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(installer): chthonios client and test fake`.

### Task 4: The step engine

**Files:**
- Create: `installer/src/engine.js`
- Test: `installer/test/engine.test.js`

**Interfaces:**
- Consumes: `createClient` (Task 3), `plural`/`listPath` (Task 2), plan shapes.
- Produces: `runStep(client, bundleDir: string, step: Step, opts: {eval: 'none'|'standalone'|'full', onProgress?: (event) => void}): Promise<{ok: boolean, missing: Entry[]}>`; `runPlan(client, bundleDir, plan, opts): Promise<{ok, failedStep?: string, missing: Entry[]}>` (stops at the first failed step).

Apply steps follow `tools/apply.py`: per file, batches of `step.batch ?? 150`; then for each `(namespace, apiVersion, kind)` in the file, `listNames` and re-apply the missing once in batches; list again; the remaining are `missing`. Cluster-scoped documents (no `metadata.namespace`) are checked with `exists`. Upload steps upload each document and fail on a non-2xx. Routes steps: skip unless `opts.eval !== 'none'`; apply the Assessment index policy; for each Route in the profile file, `deleteResource` then apply. Steps with `when: 'eval'` are skipped when `opts.eval === 'none'`.

- [ ] **Step 1: Write the failing tests** (fake server, a tiny bundle written into a temp dir):
  - `apply re-applies what a failed batch dropped` — `failNext(1, 504, {land: false})`: ends `ok`, all names present.
  - `a 504 batch that landed is not re-applied` — `failNext(1, 504, {land: true})`: ends `ok`, and the fake records exactly one apply of those documents.
  - `apply reports what is still missing` — `failNext(99, 500, {land: false})`: `ok === false`, `missing` names the documents.
  - `kinds before instances` — a CRD file then an instance file in one step both land.
  - `routes are deleted and created, never updated` — the fake's log for each Route shows `delete` then `create`, no `update`.
  - `the eval step is skipped without eval` — `eval: 'none'`: no Route and no Assessment policy on the fake.
- [ ] **Step 2: Run** `npm test` — Expected: FAIL.
- [ ] **Step 3: Implement** `engine.js`.
- [ ] **Step 4: Run** `npm test` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(installer): step engine`.

### Task 5: Server state

**Files:**
- Create: `installer/src/state.js`
- Test: `installer/test/state.test.js`

**Interfaces:**
- Consumes: `createClient`.
- Produces: `readState(client, canary): Promise<State>` where `State = {kind: 'empty' | 'resumable' | 'installed' | 'foreign' | 'broken', installed?: InstalledManifest}`; `writeInstalled(client, manifest: InstalledManifest): Promise<void>`; `deleteInstalled(client): Promise<void>`; `compareVersions(a: string, b: string): -1|0|1` (semver, numeric parts).

Classification (the spec's canary table, plus the resume marker):

| canary | installed manifest | State |
|---|---|---|
| absent | absent | `empty` |
| any | `state: "installing"` | `resumable` |
| present | `state: "installed"` | `installed` |
| present | absent | `foreign` |
| absent | `state: "installed"` | `broken` |

- [ ] **Step 1: Write the failing tests:** one per table row (names `classifies <kind>`), plus `an installing marker classifies as resumable` with the canary present, and `compareVersions('0.10.0','0.9.3') === 1`.
- [ ] **Step 2: Run** `npm test` — Expected: FAIL.
- [ ] **Step 3: Implement** `state.js` (manifest stored as `application/json` under `context/installed-manifest.json`).
- [ ] **Step 4: Run** `npm test` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(installer): server state from canary and installed manifest`.

### Task 6: Commands

**Files:**
- Create: `installer/src/commands.js`
- Test: `installer/test/commands.test.js`

**Interfaces:**
- Consumes: Tasks 3–5.
- Produces, each `(ctx: {client, bundleDir, bundle, plan, manifest, log}, opts) => Promise<{ok: boolean, code: number, summary: object}>`:
  - `install(ctx, {eval})`: allowed in `empty` and `resumable` (resume keeps the stored `eval` unless given). Writes the installed manifest with `state: "installing"` immediately after the `namespaces` step succeeds, runs the rest, then rewrites it `state: "installed"` and runs `verify`. Refuses `installed` (code 3, "already installed: use upgrade"), `foreign` (code 4, the message says the pack was loaded another way and the installer won't manage this server), `broken` (code 5, "run uninstall --force").
  - `upgrade(ctx, {eval?})`: only `installed` with an older version (equal: code 3 "already at <v>"; newer: code 6 "server has a newer pack <v>; downgrade isn't supported"). Marks `installing` with `entries` = old ∪ new (so a resumed run still knows what to remove; `install` in `resumable` state removes marker entries not in the bundle's manifest the same way), runs the plan with the stored `eval` unless given, deletes removals (entries in the old manifest, not the new) in reverse step order — whole namespaces via `emptyNamespace`, documents via `deleteDocument`, resources via `deleteResource` — then writes `installed`.
  - `uninstall(ctx, {force})`: without `force`, prints counts per step and kind, code 2. With `force`, in `installed`, `resumable` or `broken`: for each namespace entry, in reverse step order, `emptyNamespace`; then cluster-scoped entries in reverse step order with `deleteResource`; then `deleteInstalled` last — except that `context` holds the installed manifest, so `context` is emptied last of the namespaces and `deleteInstalled` is skipped if `context` is gone.
  - `emptyNamespace(client, ns)`: loop `listNamespace(ns, 500)`; for each distinct `(apiVersion, kind)` call `deleteCollection(ns, apiVersion, kind, 500)`; repeat until the listing is empty; then `deleteNamespace(ns)` and require 2xx.
  - `verify(ctx)`: every manifest entry (filtered by the installed `eval`) exists; code 1 with the missing listed.
  - `status(ctx)`: CLI version, `bundle.serverImage`, server state, installed version and eval, and what `upgrade` would add and remove (counts).
  - `plan(ctx, {command})`: the same summary the wizard confirms, without running.
  - `setEval(ctx, {eval})`: only `installed`; `none` deletes the Routes and the Assessment index policy; otherwise runs the `eval` step for the profile; rewrites the installed manifest's `eval`.

- [ ] **Step 1: Write the failing tests** (fake server, small bundles built in temp dirs with versions `0.1.0` and `0.2.0`):
  - `install on an empty server installs and verifies` — state `installed`, canary present, `verify` ok.
  - `install refuses a foreign server` — canary pre-created, no manifest: code 4, nothing applied.
  - `install resumes after a failure` — first run with a step that fails (`failNext(99,500,{land:false})` at `statements`), state `resumable`; second run ok.
  - `upgrade applies the new plan and removes dropped resources` — `0.2.0` drops one Statement: it's gone, everything else present.
  - `upgrade removes a dropped namespace` — `0.2.0` drops namespace `xsd` with 1,200 resources: none left, `Namespace` gone.
  - `upgrade refuses a downgrade` — installed `0.2.0`, bundle `0.1.0`: code 6.
  - `uninstall without force deletes nothing` — code 2, all present.
  - `uninstall --force deletes only the pack` — a user Statement in namespace `corpus` referencing `rdfs/Class` survives; every pack namespace and CRD is gone; the core seed in the fake (an `iac.chthonios.org` ApiGroup) survives.
  - `setEval none removes the Routes` and `setEval standalone adds them`.
- [ ] **Step 2: Run** `npm test` — Expected: FAIL.
- [ ] **Step 3: Implement** `commands.js`.
- [ ] **Step 4: Run** `npm test` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(installer): install, upgrade, uninstall, verify, status, eval`.

### Task 7: The CLI, the wizard and compose

**Files:**
- Create: `installer/bin/chthonios-context.js`, `installer/src/wizard.js`, `installer/src/compose.js`, `installer/README.md`
- Test: `installer/test/cli.test.js`, `installer/test/compose.test.js`

**Interfaces:**
- Consumes: Task 6 commands; `bundle/bundle.json`.
- Produces: `parseArgs(argv: string[]): {command: string|null, server, eval, force, yes, headers, json, serverImage}` (via `node:util` `parseArgs`); `composeFile({serverImage, evalImage, eval: boolean, port: number}): string`; `runWizard(ctx factory): Promise<number>`.

Commands: `install | upgrade | uninstall | verify | status | plan <command> | eval <none|standalone|full> | compose`; no command → wizard (or, with `--yes` and no command, an error asking for one). Flags: `--server` (default `http://localhost:8080/iac`), `--eval none|standalone|full`, `--force`, `--yes`, `--header 'Name: value'` (repeatable), `--json`, `--server-image`, `--port` (compose, default 8080), `--version`, `--help`. Every command except `compose`, `--version` and `--help` first prints `@chthonios/context <version> (bundle <hash 12 chars>) · server <url> · tested with <serverImage>` and runs `probe`. Exit code is the command's `code`; `--json` prints the command's `summary` as JSON on stdout and nothing else.

Wizard (spec, "The wizard"): server URL → probe → `readState` → offer only what the state allows (`empty`: install; `resumable`: resume install; `installed` older: upgrade; `installed` same: nothing to do, show `status`; `installed` newer: explain; `foreign`: explain, exit 4; `broken`: explain `uninstall --force`, exit 5) → for install/upgrade ask "Is the eval service running beside this server?" with *No*, *Yes — standalone compose*, *Yes — full stack (the eval URL is the site property `chthonios.eval.uri`)* (upgrade preselects the stored choice) → show the `plan` summary → confirm → run with a spinner per phase → `verify`. Uninstall is never offered.

`compose`: chthonios service (`serverImage`, env `CHTHONIOS_SERVICE_IAC_DOCUMENT_STORES_DEFAULT_MAX_SIZE: "20000000"`, `SPRING_PROFILES_ACTIVE: standalone`, port `<port>:8080`, network `context`); with `--eval`, the `eval` service (`evalImage`, env `CHTHONIOS_BASE: http://chthonios:8080/iac`, `restart: unless-stopped`, no ports, same network). Mirrors `deploy/compose.yml`.

- [ ] **Step 1: Write the failing tests:**
  - `parseArgs defaults` — no args: `command === null`, `server === 'http://localhost:8080/iac'`, `eval` undefined.
  - `--yes without a command is an error` — exit code 2, message names the commands.
  - `--json prints only JSON` — `status --json` against the fake: stdout parses as JSON.
  - `compose without eval has one service`; `compose --eval publishes no eval port` — the YAML parses; `services.eval.ports` is undefined; `services.eval.image === 'chthonios/context-eval:<version>'`.
- [ ] **Step 2: Run** `npm test` — Expected: FAIL.
- [ ] **Step 3: Implement** `bin/chthonios-context.js` (`#!/usr/bin/env node`), `compose.js`, `wizard.js`; write `installer/README.md` (the npm page: what it is, `npx @chthonios/context@next`, the commands and flags, the canary/foreign rule, that uninstall leaves dangling user records for the admin).
- [ ] **Step 4: Run** `npm test` and `node bin/chthonios-context.js --help` — Expected: PASS; help lists every command.
- [ ] **Step 5: Commit** `feat(installer): CLI, wizard and compose`.

### Task 7a: The pack's own schemas

Added after Task 8's first run found that the pack's names and references need looser rules than the server's seeded schemas (spec, "The pack's own schemas, beside the server's").

**Files:**
- Create: `default/ResourceSchema/context.yaml` (hand-written)
- Modify: `tools/generate-crds.groovy:263,332,366`, `rdfs/schemas.yaml:19`, `default/CustomResourceDefinitions/Statement.yaml:56,63,69,91,106`, `default/ResourceSchema/index.yaml` (becomes an exact copy of the server's seed, from `chthonios/api-iac/src/main/resources/org/chthonios/iac/resource-schema/`), `tools/validate.py` (also loads `context.yaml`), `installer/src/build/plan.js` (first step `pack-schemas` applies `default/ResourceSchema/context.yaml`), `installer/test/plan.test.js`, `AGENTS.md`/`README.md` (hand-written exceptions list)
- Regenerate: every `<vocab>/CustomResourceDefinitions.yaml` and `ref-schemas.yaml` (README "Pipeline" steps 2–3), then `tools/validate.py .`

- [ ] **Step 1:** write `context.yaml`: the three schemas in the spec's table, each a full ResourceSchema with `title` `iac.chthonios.org/v1/ResourceSchema/<name>` and `$id` matching the seed's convention; nullables as `{type: "null"}`, never the bare string `"null"`.
- [ ] **Step 2:** switch the references (generator, `rdfs/schemas.yaml`, Statement CRD) to `iac-chthonios-org-v1-Metadata-context` and `iac-chthonios-org-v1-ResourceReference-context`; regenerate; `grep -rn 'iac-chthonios-org-v1-\(Metadata\|ResourceReference\)"' --include='*.yaml' .` prints only `default/ResourceSchema/`.
- [ ] **Step 3:** plan test `the plan starts with the pack's own schemas` — `steps[0].id === 'pack-schemas'`, files `['default/ResourceSchema/context.yaml']`, `steps[1].id === 'statement-kind'`; and the manifest contains the three schemas (cluster-scoped, `step: 'pack-schemas'`).
- [ ] **Step 4:** `.venv/bin/python -I tools/validate.py .` passes (including `bcp14` `MUST_NOT` and `rdf` `version-1_2`); `cd installer && npm test` passes.
- [ ] **Step 5: Commit** `feat(context): the pack's own -context schemas beside the server's; kinds reference them`.

### Task 8: Against a real server

**Files:**
- Create: `installer/test/integration.test.js`

**Interfaces:**
- Consumes: the whole CLI; Docker.

Runs only with `CHTHONIOS_IT=1`. Starts `docker run -d --rm -p 8190:8080 -e CHTHONIOS_SERVICE_IAC_DOCUMENT_STORES_DEFAULT_MAX_SIZE=20000000 <bundle.serverImage>`, waits until `probe` is ok (up to 180 s), stops the container in `after`.

- [ ] **Step 1: Write the tests**, run in order:
  - `the client's assumptions hold` — on a namespace `it-check`: a JSON document uploads, reads back, is replaced by a re-upload and deletes; `listNamespace` lists its resources; `deleteCollection` by kind works; `deleteNamespace` answers 2xx and removes the `Namespace` (fails on an image without `f3c5e64`).
  - `install --eval none --yes` — exit 0; `verify` exit 0; per vocabulary, the Statement count on the server equals the manifest's (plus the view's entries).
  - `install again is refused` — exit 3.
  - `uninstall --force --yes` — exit 0; the canary is gone; no pack namespace lists anything; `GET /namespaces/default/ApiGroup/iac.chthonios.org` still 200.
- [ ] **Step 2: Run** `cd installer && npm run bundle && npm run test:integration` — Expected: PASS. If `the client's assumptions hold` fails, fix `client.js` (and the fake, so unit tests model the real server) before going on.
- [ ] **Step 3: Commit** `test(installer): end to end against a chthonios container`.

### Task 9: Eval image, release script, and the repository's docs

**Files:**
- Create: `installer/scripts/release.sh`
- Modify: `deploy/compose.yml:16-17`, `deploy/k8s/eval.yaml:13-14`, `deploy/k8s/kustomization.yaml:4`, `deploy/README.md`, `AGENTS.md` ("Loading into a fresh, empty service", "The eval deployment", Tools table), `README.md` (Layout: `installer/`, `vocabularies.yaml`; Pipeline: `VOCABS` comes from `vocabularies.yaml`), `.gitignore` (`installer/bundle/`, `installer/node_modules/`)
- Delete: `default/ApiGroup/index.yaml`, `default/ResourceIndexPolicy/Event.yaml`, `default/ResourceLogPolicy/index.yaml` (seeded by the server now)
- Keep, with a header comment saying so: `default/ResourceSchema/index.yaml` stays as an offline copy of the server's seeded iac schemas, because `tools/validate.py:16` reads it; it's never applied

**Interfaces:**
- Consumes: Tasks 1–8.

`release.sh <version>` (maintainer machine; Docker, Python venv, Node): sets `installer/package.json` version; `npm run bundle` (no views); starts a throwaway server on 8190 from `chthonios.serverImage`; `node bin/chthonios-context.js install --server http://localhost:8190/iac --yes`; `.venv/bin/python -I tools/views.py --base http://localhost:8190/iac` (render only); stops the server; `npm run bundle -- --release`; `npm test`; `npm run test:integration`; `docker build -t chthonios/context-eval:<version> services/eval`. It ends by printing, not running, `npm publish --tag next` (in `installer/`) and `docker push chthonios/context-eval:<version>`.

- [ ] **Step 1: Rename the eval image** to `chthonios/context-eval` in compose (`image: chthonios/context-eval:${EVAL_TAG:-dev}`) and k8s; delete the three server-core files and add the comment to `default/ResourceSchema/index.yaml`; update `AGENTS.md` so a fresh server is `npx @chthonios/context@next install --server $BASE` (the zsh sequence moves to README "Maintainer load", without step 1), and `deploy/apply-eval.sh` usage becomes `npx @chthonios/context@next eval standalone`.
- [ ] **Step 2: Run** `.venv/bin/python -I deploy/eval/test_render.py && .venv/bin/python -I tools/validate.py . && grep -rn "chthonios/eval\b\|default/ApiGroup\|ResourceLogPolicy/index\|ResourceIndexPolicy/Event" --include='*.md' --include='*.yml' --include='*.yaml' --include='*.sh' .` — Expected: tests pass, validate passes, grep prints nothing outside `docs/superpowers/` and `.http/`.
- [ ] **Step 3: Write `release.sh`** and dry-run it: `installer/scripts/release.sh 0.1.0` — Expected: ends printing the two publish commands; `installer/bundle/bundle.json` has `version: "0.1.0"` and a view for every vocabulary namespace with Statements.
- [ ] **Step 4: Commit** `chore(installer): release script; eval image is chthonios/context-eval; server core left to chthonios`.

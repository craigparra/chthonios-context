# Context Foundations Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bind each historical use to the exact resource revision and check graph completeness for a specified operation.

**Architecture:** Install six hand-written predicates in the existing context namespace. Use a closed JSON Schema for local profile files and a small test-only reader over supplied graph observations. Keep the three-valued result separate from the decision to rely.

**Tech Stack:** Turtle, Jena riot, Groovy, JSON Schema 2020-12, Python jsonschema and PyYAML, Node.js 20+, node:test and the installer’s yaml dependency.

**Spec:** [Approved design](../specs/2026-12-17-context-foundations-design.md) · First of three. Continue with [Claim](2026-12-17-claim-vocabulary.md) and [Lesson](2026-12-17-lesson-vocabulary.md).

## Global Constraints

- Run from the repository root. Follow [AGENTS.md](../../../AGENTS.md). Preserve unrelated changes and keep the adjacent checkout out of builds and tests.
- Always use apiVersion, kind, namespace where applicable and name. Compare resource names case-insensitively. Preserve issuer, identity and revision outside generic references.
- No shared service changes, publishing, release, deployment or agent-server edits. Leave preservation to 3.3e and live integration to 3.3f.
- No new kind, SHACL engine, profile service, general query language or global Statement advice. Leave Memory and Commitment contracts intact.
- Only `context.chthonios.org/v1` Statements assert links. A revision is a `prov.chthonios.org/v1` Entity. Keep issuer identity independent of network address.

## Review Focus

1. A recreated source reuses both address and revision. Verify the independent binding (task 1).
2. An extra profile operator silently broadens interpretation. Reject unknown keys (task 2).
3. The first results page contains one canonical link but cannot establish uniqueness (task 3).
4. Two distinct links to one object exceed a maximum of one even when the object is identical (task 3).
5. A valid assurance for one purpose leaks into another, or survives expiry (task 4).

---

## File map

- `context/revisions.yaml` and installer build plan provide the six shared predicates.
- `profiles/` holds the profile schema, versioned YAML rules and a local guide. `tools/validate-profiles.py` validates profile documents.
- `installer/test/` contains the offline graph, pin and assurance helpers and tests. Only terms and served overview changes enter the pack.

## Execution checks

Apply these conventions to all three plans. Check `git status --short --branch` and `git diff --cached --name-only`. Provision a clean execution worktree per AGENTS.md. Check `node --version`, `riot --version` and `groovy --version`. Use `npm --prefix installer ci` if dependencies are missing. Record baseline results for `npm --prefix installer test` and the pack check below.

- **Pack check.** Run `.venv/bin/python -I tools/validate.py .`. Require exit 0, `duplicate $ids: none | duplicate CRD names: none` and zero `UNEXPECTED` lines. Exit status alone is insufficient. Add each new resource example YAML to the strict list. Keep namespaces and independent facts separate from those files.
- **Profile check** from task 2 onward. Run `.venv/bin/python -I tools/validate-profiles.py`. Require exit 0 and every checked-in profile validated. Use `node --test` with explicit test paths for individual cases. The JS snippets below and in the following plans specify assertions. Define test-local fixtures and mutation helpers in the named tests using the described inputs.
- **Generate** for new vocabularies. Validate new Turtle with `riot --validate`. Recompute `VOCABS` and `ALL`, then run [pipeline](../../../README.md#pipeline) steps 1–3 over the entire list. Inspect the generated vocabulary’s `resources.yaml`, `classes.yaml`, `properties.yaml`, `instances.yaml`, `statements.yaml`, `CustomResourceDefinitions.yaml` and `ref-schemas.yaml`. Review affected existing CRDs, reference schemas and regenerated references. Resolve unrelated drift separately. Never hand-edit generated output.
- **Pack delivery.** Review `.http/http-client.http` additions and regenerate only through `groovy tools/http-to-bruno.groovy .http/http-client.http .bruno`. Keep private environment files out. Validate OKF relative links offline. Use the installer’s own disposable integration suite for uploads and link checks under execution authorisation, never the shared service. Report unavailable checks explicitly.
- **Full check.** Run pack and profile checks, `npm --prefix installer test`, `npm --prefix installer run bundle` and `node installer/scripts/check-bundle.js`. Require zero unexpected failures, consistent versions and no example or profile files shipped. Report skipped tests.
- **Path checks.** For each commit set zsh array `paths` to that task’s reviewed files, including its generated changes. Run `git add -- "${paths[@]}"`, `git diff --cached --check -- "${paths[@]}"` and `git commit -m "$message" -- "${paths[@]}"` with the task’s message. Inspect the resulting diff and preserve other work.

### Task 1 — Install revision terms and verify historical endpoints

**Files:** Create `context/revisions.yaml`, `context/examples/revision.yaml`, `context/examples/revision.json` and `installer/test/{revision.js,revision.test.js}`. Modify `installer/src/build/plan.js`, `installer/test/{plan.test.js,manifest.test.js,bundle-fixture.js,commands.test.js}`, `tools/validate.py`, `context/index.md`, `README.md`, `.http/http-client.http` and generated `.bruno/`.

**Interfaces:**
- Consumes `buildPlan(repoRoot,vocabs)`, `buildManifest(root,plan)`, `readExample(files)` and `key(ref)` from `memory-profile.js` for namespaced references.
- Produces `checkPin(view,link,side): Result` in `revision.js`. Side is `subject` or `object`. Result is one of `satisfied`, `violated`, `indeterminate`. View is specified below.

- [ ] Write the failing tests.

```js
test('revision terms precede assertions', () => assert.ok(step('status').files.includes('context/revisions.yaml')))
test('mapping at 7', () => {
  assert.equal(pin('original'), 'satisfied')
  for (const c of ['recreated','wrong-end','revision-8','wrong-issuer']) assert.equal(pin(c), 'violated')
  assert.equal(pin('restricted'), 'indeterminate')
})
test('upgrade owns revision terms', async () => assert.deepEqual(await termCounts(), [0,6,0]))
```

- [ ] Run `node --test installer/test/{plan,manifest,commands,revision}.test.js`. Expect missing terms and reader.
- [ ] Define exactly three OWL ObjectProperties `revisionOf`, `objectRevision`, `subjectRevision` and three DatatypeProperties `issuingContext`, `resourceIdentity`, `resourceRevision` under `context` following `context/status.yaml`. Use a generic original target, Entity pin targets and string values. Include the file in the existing status step. Validate all six term resources strictly.
- [ ] Build the mapping-at-7 example from the design with an existing `prov:used` Activity→Entity link so it works before Lesson. Bind the object to issuer `urn:example:orders`, identity `mapping-41` and revision `7`. Add a separate subject-pin case. Keep independent expected facts in JSON.
- [ ] Use a View of `{docs,terms,owners,bindings,coverage,cutoff}`. Arrays contain full resources. Owners map graph keys to owner refs. Bindings identify the link, side, expected full reference, issuer, stable ID, opaque revision and recorded time. Use `coverage` keyed by the JSON tuple of graph, subject and predicate keys for link searches and by reference key for resolutions. Each value is `complete` or `partial`. Unspecified coverage is partial. The authorised input adapter supplies the scope and revision cutoff externally. Look up endpoint and historical evidence at cutoff independently of the pin. Reject conflicts, including duplicate pin links. A restricted lookup stays indeterminate.
- [ ] Assert exact six manifest entries by version, kind and name. Extend `makeBundle(version,{revisions})` with optional actual term documents. Exercise fresh install, upgrade from a bundle without terms and forced uninstall on `startFakeServer()` only. Count owned terms before upgrade, after and after removal.
- [ ] Document the term example in the served overview. Extend the maintainer load and HTTP history, then perform pack delivery checks.
- [ ] Repeat `node --test installer/test/{plan,manifest,commands,revision}.test.js`. Require all tests passing, exactly six installed terms on fresh install and upgrade, plus a clean pack check.
- [ ] Commit `feat(context): bind historical references to exact endpoint revisions` using the shared path checks.

### Task 2 — Constrain the local profile format

**Files:** Create `profiles/profile.schema.json`, `profiles/v1/revision.yaml`, `tools/validate-profiles.py` and `installer/test/profile-schema.test.js`.

**Interfaces:**
- Consumes Draft 2020-12 and existing Python dependencies. Use Node `spawnSync` with `.venv/bin/python -I tools/validate-profiles.py -` and YAML stdin in tests.
- Produces CLI with no arguments checking `profiles/v1/*.yaml`, or `-` checking one document. Each YAML document describes one operation and subject.

- [ ] Write the failing tests.

```js
test('closed profile version 1', () => {
  assert.equal(validate(valid).status, 0)
  for (const patch of [{path:'*'}, {maximum:-1}, {minimum:2,maximum:1}, {pin:'other'}])
    assert.equal(validate(withRule(patch)).status, 1)
  assert.equal(validate({...valid,version:'2'}).status, 1)
})
```

- [ ] Run `node --test installer/test/profile-schema.test.js`. Expect absent CLI.
- [ ] Use the design example’s exact keys. Require nonempty operation, string version `1`, subject type and links. Each link requires a full term predicate, integer minimum ≥ 0, graph `owning` or `asserting` and exactly one of nonempty target types, `anyResource: true` or `literal: string`. Allow integer maximum, pin `subject`, `object` or `both`, SKOS scheme reference and optional allowed extension schemes. Allow an optional `closedNamespaces` array of distinct nonempty namespace strings. Close every object. Reject duplicate YAML keys, duplicate predicate rules, inconsistent bounds and object pins on literals.
- [ ] Implement schema checking with `Draft202012Validator`, reporting filename and field on failure. Fail on empty discovery. Define the four outgoing revision facts with exact counts of one, allowing any explicitly versioned target for `revisionOf` through a dedicated `anyResource: true` alternative to targets. Keep this exception for generic resource references only.
- [ ] Repeat `node --test installer/test/profile-schema.test.js`. Require green tests and the profile check.
- [ ] Commit `feat(context): validate bounded graph profile documents` using the shared path checks.

### Task 3 — Check direct relationships and coverage

**Files:** Create `installer/test/{graph-profile.js,graph-profile.test.js}`. Modify `profiles/README.md` (create if absent).

**Interfaces:**
- Consumes View, Result and `checkPin(view,link,side)` from task 1 and validated v1 documents from task 2.
- Produces `evaluate(profile,subjectRef,view): {result:Result,issues:Array}` and `readProfile(name): object` from `graph-profile.js`. Use the filename stem under `profiles/v1`. Run the schema check before any evaluator tests and read only validated local profiles. Use a separate namespaced lookup index for term references.

- [ ] Write the failing tests.

```js
test('partial views never establish exact counts', () => {
  assert.equal(run('complete').result,'satisfied')
  for (const c of ['page','protected','unknown-owner']) assert.equal(run(c).result,'indeterminate')
  for (const c of ['duplicate','wrong-api','wrong-parent','dangling','duplicate-on-page','wrong-scheme'])
    assert.equal(run(c).result,'violated')
})
```

- [ ] Run `node --test installer/test/graph-profile.test.js`. Expect missing evaluator.
- [ ] Index by fully qualified reference. Preserve original spelling and reject collisions. Match graph, parent annotation, owner evidence, resource kind and predicate identity. Validate named Statement links by their own identity. Count each distinct link once, including two IDs with identical objects. Use the supplied authorised asserting graph for cross-graph review. Keep unrelated properties outside the selected rules. Use an optional closed list of governed predicate namespaces named `closedNamespaces` in the schema from task 2. Reject unlisted predicates in these namespaces, except the separate status metadata. Omit closure for partial operation profiles. Never infer ownership from the subject of an attributed third-party statement.
- [ ] Check explicit target types, literal strings, pins and scheme membership. Test permitted direct broader extension, ambiguous mapping, wrong graph and name case. Validate one status per substantive link without recursing on status. Evaluate required predicates even when no matches appear.
- [ ] Use coverage by subject, predicate and graph plus target lookup at the cutoff. Treat proven conflicts as violated, otherwise any uncovered requirement as indeterminate, otherwise satisfied. Sort private issues by rule and subject. Document the input format, resolution and result ordering.
- [ ] Repeat `node --test installer/test/graph-profile.test.js`. Require all cases passing in either input order plus the profile check.
- [ ] Commit `feat(context): evaluate direct links against authorised graph coverage` using the shared path checks.

### Task 4 — Separate trusted assurance from a graph result

**Files:** Create `installer/test/{assurance.js,assurance.test.js}`. Extend `profiles/README.md`.

**Interfaces:**
- Consumes `evaluate` output and independent Commitment Determination records with exact criterion, target, assessor and basis.
- Produces Test-only `assessReliance(report,request,assurances): {direct:Result,permitted:boolean}`. The request supplies purpose, criterion, target, basis, instant, current grants and whether policy permits delegation.

- [ ] Write the failing tests.

```js
test('delegation preserves uncertainty', () => {
  assert.deepEqual(check('covered'),{direct:'indeterminate',permitted:true})
  for (const c of ['expired','wrong-purpose','stale-basis','wrong-target','revoked','violation','partial'])
    assert.equal(check(c).permitted,false)
})
```

- [ ] Run `node --test installer/test/assurance.test.js`. Expect missing assurance helper.
- [ ] Require fresh authorised assurance for every unresolved requirement. Compare exact revisions and mandate scope at the operation instant with inclusive start and exclusive end. Reject disputes, insufficient evidence and known violations. A satisfied report still requires operation authority.
- [ ] Keep the report internal. Test identical public pending responses for confidential suspension and ordinary review, with no hidden identifiers or counts. Document this as an example consumer decision. Leave the runtime decision to the service.
- [ ] Repeat `node --test installer/test/assurance.test.js`. Require green tests and full check including existing Memory and Commitment cases.
- [ ] Commit `test(context): verify delegated assurance against exact protected evidence` using the shared path checks.

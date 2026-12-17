# Claim Vocabulary Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Manage a shared proposition across independently attributable assertions and trace its use in two destination graphs.

**Architecture:** Generate Claim and Promotion as PROV entities. Keep meaning in an explicitly bounded set of context Statements. Use the foundations reader for direct checks and local fixtures for historical membership and impact queries.

**Tech Stack:** Turtle, Jena riot, Groovy, JSON Schema 2020-12, Python jsonschema and PyYAML, Node.js 20+, node:test and the installer’s yaml dependency.

**Spec:** [Approved design](../specs/2026-12-17-claim-vocabulary-design.md) · Read the [shared execution checks](2026-12-17-context-foundations.md#execution-checks) before task 1. See the [foundations design](../specs/2026-12-17-context-foundations-design.md) for bindings and assurance.

## Global Constraints

- Run from the repository root. Follow [AGENTS.md](../../../AGENTS.md). Preserve unrelated changes and keep the adjacent checkout out of builds and tests.
- Always use apiVersion, kind, namespace where applicable and name. Compare resource names case-insensitively. Preserve issuer, identity and revision outside generic references.
- No shared service changes, publishing, release, deployment or agent-server edits. Leave preservation to 3.3e and live integration to 3.3f.
- Complete [foundations](2026-12-17-context-foundations.md) first. Use `claim`, `https://chthonios.org/ns/claim#` and `claim.chthonios.org/v1`. Append after `commitment`.
- Ordinary Statements remain sufficient. No changes to ingestion, scoring or default gates. Neither a canonical expression nor its local copy supplies independent evidence.
- Preserve graph-scoped assertion histories. Restrict canonical assertions to the steward’s proposition graph. Keep `claim-demo` and offline inputs out of installed data.

## Review Focus

1. Two source graphs share the same triple and evidence origin (task 2).
2. A spelling correction alters the current link set after a historical decision (task 2).
3. A partial page hides a required qualification (tasks 2–3).
4. A materialised qualification still points at the original canonical Statement (task 3).
5. A challenge to a related but independently evidenced proposition spreads too far (task 4).

---

## File map

`claim/index.ttl` defines two kinds and a scheme. `claim/examples/` holds independent records. `profiles/v1/` describes direct rules. `installer/test/claim-*.js` checks meaning, promotion and review. Use [shared execution and path checks](2026-12-17-context-foundations.md#execution-checks) throughout.

### Task 1 — Generate the two kinds and promotion modes

**Files:** Create `claim/index.ttl`. Modify `tools/prefixes.yaml`, `vocabularies.yaml`, `default/Namespace/index.yaml`, `tools/validate.py` and `installer/test/plan.test.js`. Generate the files enumerated in the shared execution checks.

**Interfaces:**
- Consumes `readVocabularies(root)` and `buildPlan(root,vocabs)`.
- Produces `Claim` and `Promotion` plus `PromotionModeScheme` with `referential` and `materialised`.

- [ ] Write the failing tests.

```js
const kindsFor = prefix => parseAllDocuments(readFileSync(join(root,prefix,'CustomResourceDefinitions.yaml'),'utf8'))
  .map(d=>d.toJS().spec.kind).sort()
test('claim follows commitment', () => {
  const v=readVocabularies(root)
  assert.equal(v.length,35)
  assert.deepEqual(v.slice(-2),['commitment','claim'])
  assert.deepEqual(kindsFor('claim'),['Claim','Promotion'])
})
```

- [ ] Run `node --test installer/test/plan.test.js`. Expect 34 vocabularies.
- [ ] Update the existing count and order assertion. Add Python schema cases accepting Promotion scope, rejecting misspelt scope and rejecting promotionMode with an Activity as value.
- [ ] Add the namespace, prefix, vocabulary order entry and version `1.0.0` ontology using the approved IRI. Classify every kind under `prov:Entity`. Add labels and definitions for every term. Use OWL object properties for links, datatype properties with XSD strings and date-times for intrinsic fields. Avoid duplicate names under case folding. Leave a domain or range generic where multiple unrelated kinds can participate. Enforce Statement-only links in the profile without duplicating them in resource specs.
- [ ] Define Claim links `canonicalStatement`, `qualification`, `sourceAssertion`, `steward`, and relations `equivalentTo`, `refines`, `qualifies`, `contradicts`, `corrects`, `generalises`. Use PROV derivation directly. Define shared `inGraph` and `challenges`. Use `dcterms:identifier`, `dcterms:description` and PROV time.
- [ ] Define Promotion fields `scope`, `purpose`, `effectiveFrom`, `effectiveUntil` and links `promotes`, `destinationGraph`, `responsibleAuthority`, `promotionMode`, `authorisedBy`, `incorporates`, `localCanonical` and `localQualification`. Include `acceptsProposition`, `materialises` and `reliedOnPromotion` on the subjects shown in the design. Set ranges for Claim, Promotion, Concept, Agent, Decision and graph Entity where applicable. Keep references to context Statements generic in Turtle. Define both concepts with `skos:inScheme`.
- [ ] Run the shared generation procedure. Mirror the Commitment group checks in `tools/validate.py` for every generated kind, excluding the hand-written Statement. Require closed groups, the exact kind names, two reference schemas per kind and a PROV reference accepting each new subtype.
- [ ] Repeat `node --test installer/test/plan.test.js`. Require 35 listed vocabularies, both new kinds and a clean pack check.
- [ ] Commit `feat(claim): define governed propositions and promotion modes` using the shared path checks.

### Task 2 — Recover the precise meaning accepted at a cutoff

**Files:** Create `claim/examples/{sources.yaml,membership.yaml,facts.json}`, `profiles/v1/claim-membership.yaml` and `installer/test/{claim-membership.js,claim-membership.test.js}`. Modify `tools/validate.py`.

**Interfaces:**
- Consumes `readExample(files)`, `key(ref)` and foundations `readProfile(name)`, `evaluate(profile,subjectRef,view)`, `checkPin(view,link,side)`.
- Produces `membership(view,claim,decision): {result,canonical,qualifications,sources}` with canonical ref and sorted reference arrays only on success. `claimView(stage,variant): View` loads local records and independent facts.

- [ ] Write the failing tests.

```js
test('the expression survives a source retraction', () => {
  assert.deepEqual(ids('original'),['K','S-billing','S-orders'])
  assert.deepEqual(ids('after-retraction'),ids('original'))
  assert.equal(originCount('same-mapping'),1)
  assert.equal(status('hidden-member'),'indeterminate')
  for(const c of ['two-canonical','rdf-statement','new-condition','wrong-graph']) assert.equal(status(c),'violated')
})
```

- [ ] Run `node --test installer/test/claim-membership.test.js`. Expect missing reader.
- [ ] Build the three-graph Ledger example with `eai:readsField`, S-orders accepted, S-billing candidate, K draft and optional direct use of S-orders before either Claim exists. Include graph ownership, attribution, parent annotations, statuses, exact pins and independent provenance. Exercise different authors and a retraction while preserving the earlier source statuses.
- [ ] Add claim-1 and narrower claim-2 with K2 and Q1/Q2 referring to K2. Use example-only OWL ObjectProperties `usesInterface` and `governedByContract` for the latter. Model D1 and a separate admitting Decision per Claim, enumerating the exact pinned membership Statements. Include an approved spelling correction with an unchanged meaning and preserved earlier expression.
- [ ] Require one canonical, steward, graph and author. Check each qualification and source link targets a context Statement. Check member scope and complete set equality with the authorised snapshot at cutoff outside the profile. Compare link identities and endpoint bindings. Missing restricted data stays indeterminate. A material change requires a distinct Claim. Assert all reviewed constituents are available at the cutoff even after a spelling correction, and a restricted lookup cannot prove a zero count.
- [ ] Show two independent Claims, explicit equivalence assessment, later consolidation under a third steward and preserved originals. Assert no merger on triple equality alone. Test zero independent origins from K and count a common observation once. Add strict fixture checks.
- [ ] Repeat `node --test installer/test/claim-membership.test.js`. Require tests, pack and profile checks passing.
- [ ] Commit `test(claim): preserve source assertions and exact constitutive membership` using the shared path checks.

### Task 3 — Exercise both destination representations

**Files:** Create `claim/examples/{promotions.yaml,promotions.json}`, `profiles/v1/{claim-referential,claim-materialised}.yaml` and `installer/test/{claim-promotion.js,claim-promotion.test.js}`. Modify `tools/validate.py`.

**Interfaces:**
- Consumes `membership(view,claim,decision)` and the common profile and assurance functions.
- Produces `promotion(view,promotionRef,request): {result,permitted}`. Request carries authority, operation instant, authorised use, membership decision, disclosure and eligibility to read a complete set.

- [ ] Write the failing tests.

```js
test('local meaning stays complete', () => {
  for(const p of ['P1','P2']) assert.equal(allowed(p,'eligible'),true)
  for(const c of ['missing-Q2','extra-Q3','foreign-K2','wrong-mode','bare-triple','expired-release'])
    assert.equal(allowed('P2',c),false)
  assert.equal(allowed('P1','partial'),false)
  assert.equal(originDelta('P2'),0)
})
```

- [ ] Run `node --test installer/test/claim-promotion.test.js`. Expect missing promotion helper.
- [ ] Build the approved P1 and P2 examples. For each require one Claim, local acceptance assertion, destination graph, authority, mode, scope, purpose, effective interval and authorising Decision. Pin decision and expression. Verify one ruling admitting the exact member set and a distinct local Decision for each promotion. Use direct access or a faithful approved release with a protected mapping and current assurance.
- [ ] P1 resolves the full original and has zero local members. P2 maps one local canonical and every local qualification to exact originals. Compare predicate, object and internally rebound subjects bijectively. Reject ambiguous, missing or surplus members, wrong local graph or clients unable to respect qualification boundaries. Test materially altered releases require new identity. Add strict fixture validation.
- [ ] Repeat `node --test installer/test/claim-promotion.test.js`. Require green tests, pack and profile checks.
- [ ] Commit `test(claim): verify referential and materialised promotions` using the shared path checks.

### Task 4 — Trace actual reliance after a challenge

**Files:** Create `claim/examples/{review.yaml,review.json}` and `installer/test/{claim-review.js,claim-review.test.js}`. Modify `tools/validate.py`.

**Interfaces:**
- Consumes Task 2–3 fixture stages, exact dependency links and coverage evidence.
- Produces `impact(view,target): {result,promotions,findings}` returning sorted IDs to an authorised caller.

- [ ] Write the failing tests.

```js
test('refinement alone does not transmit a challenge', () => {
  assert.deepEqual(review('S-orders').findings,['finding-1'])
  assert.deepEqual(review('K2').promotions,['P1','P2'])
  assert.equal(review('S-orders','incomplete').result,'indeterminate')
  assert.deepEqual(activeAfterLocalSuspension(),['P2'])
})
```

- [ ] Run `node --test installer/test/claim-review.test.js`. Expect missing impact reader.
- [ ] Add the two Determinations, Decisions, findings and challenger from the design. Record review-1’s material reliance and review-2’s independent verification. Pin every examined input. Add strict checks for the YAML.
- [ ] Follow reverse examined, reliesOn, authorisedBy and reliedOnPromotion links. Include affected membership on direct challenges to constituents. Deduplicate promotions by exact identity. Record candidate review separately from the decision to suspend. Check complete scope, time and authority. Test local suspension by Effect, no automatic change elsewhere and no leakage in restricted views.
- [ ] Repeat `node --test installer/test/claim-review.test.js`. Require all Claim tests and pack check passing.
- [ ] Commit `test(claim): distinguish review candidates from local suspension` using the shared path checks.

### Task 5 — Deliver the Claim contract

**Files:** Create `claim/index.md` and `claim/examples/README.md`. Modify `context/index.md`, `README.md`, `.http/http-client.http` and `installer/test/{plan,manifest,integration}.test.js`. Regenerate affected `.bruno/` requests.

**Interfaces:**
- Consumes `buildManifest(root,plan)` and both promotion scenarios.
- Produces Installed definition documents, examples excluded, and an offline query guide.

- [ ] Write the failing tests.

```js
test('claim ships definitions only', () => {
  assert.deepEqual(step('documents').documents.filter(d=>d.namespace==='claim').map(d=>d.file),['claim/index.md','claim/index.ttl'])
  assert.doesNotMatch(JSON.stringify(plan),/claim-demo|claim\/examples/)
})
```

- [ ] Run `node --test installer/test/{plan,manifest}.test.js`. Expect missing served Markdown.
- [ ] Write versioned reverse-lookup examples for canonical, qualification, source, destination and local copy. Include the expected sets for S-orders and K2 and explain protected links. Verify the four generated reference schemas and both mode terms.
- [ ] Write the served OKF page with links to `../context/index.md` and `index.ttl`, qualified examples, scheme meanings, graph roles and reader limits. Update catalogue counts from generated YAML. Document reserved namespace, formerly open group collisions and upgrade precautions in the maintainer README. Append the manual load sequence for changed schemas, kinds, terms, Statements and both indexes to the HTTP history.
- [ ] Mirror the Commitment manifest tests for exact concepts and scheme membership, schemas before kinds and absence of samples. Extend the isolated installer checks for kind existence, served links and absent demo namespace, using its own disposable base only. Follow shared pack delivery and full checks.
- [ ] Repeat `node --test installer/test/{plan,manifest}.test.js`. Require both documents present, no demo data and passing full check.
- [ ] Commit `docs(claim): document proposition membership and review queries` using the shared path checks.

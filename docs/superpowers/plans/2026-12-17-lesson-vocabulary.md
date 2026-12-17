# Lesson Vocabulary Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give an authorised reader a reproducible account of how observations became guidance, who relied on it and what a challenge changed.

**Architecture:** Generate five PROV Entity kinds, keeping adoption in the adopter’s graph. Exercise the direct Statement route first and a separate optional Claim case. Local readers combine bounded profiles, independent evidence and recorded governance decisions.

**Tech Stack:** Turtle, Jena riot, Groovy, JSON Schema 2020-12, Python jsonschema and PyYAML, Node.js 20+, node:test and the installer’s yaml dependency.

**Spec:** [Approved design](../specs/2026-12-17-lesson-vocabulary-design.md) · Read the [shared execution checks](2026-12-17-context-foundations.md#execution-checks) before task 1. See the [foundations design](../specs/2026-12-17-context-foundations-design.md) for bindings and assurance.

## Global Constraints

- Run from the repository root. Follow [AGENTS.md](../../../AGENTS.md). Preserve unrelated changes and keep the adjacent checkout out of builds and tests.
- Always use apiVersion, kind, namespace where applicable and name. Compare resource names case-insensitively. Preserve issuer, identity and revision outside generic references.
- No shared service changes, publishing, release, deployment or agent-server edits. Leave preservation to 3.3e and live integration to 3.3f.
- Complete the [foundations](2026-12-17-context-foundations.md) and [Claim](2026-12-17-claim-vocabulary.md) plans first. Use `lesson`, `https://chthonios.org/ns/lesson#` and `lesson.chthonios.org/v1`.
- Reuse PROV, Commitment, Eval and SKOS. The installed Lesson vocabulary must work without a Claim, Recollection, agent appointment or scoring service per use.
- Preserve exact formation links, graph ownership and original decisions. A challenge alone has no authority. Keep `lesson-demo` and protected records outside the pack.

## Review Focus

1. A derivative report and a lost acknowledgement inflate support (task 2).
2. A new outgoing procedure inherits approval even though L1’s resource version did not change (task 3).
3. A release exposes restricted sources or is replayed after expiry (task 3).
4. A reported use disappears because its adoption is unavailable (task 4).
5. An undelivered challenge allows stale proof or silently discharges a duty (task 5).

---

## File map and fixture conventions

`lesson/index.ttl` and registries supply the vocabulary. `lesson/examples/` contains staged YAML, independent JSON inputs and a local guide. `profiles/v1/` holds direct checks. `installer/test/lesson-*.js` holds the offline readers. Use the [shared execution and path checks](2026-12-17-context-foundations.md#execution-checks).

At each stage add the resource YAML to `tools/validate.py` in strict mode, and run pack and profile checks. Cumulative stages are formation, approval, use, challenge, correction. Each JSON file adds independent bindings, recorded times, visibility, grants and coverage at the specified cutoff. Keep original records available at later stages. Run the [design's Ledger exchange](../specs/2026-12-17-lesson-vocabulary-design.md#ledger-exchange-and-acceptance-checks) with independent data, never importing the agent-server harness.

### Task 1 — Generate Lesson definitions

**Files:** Create `lesson/index.ttl`. Modify `tools/prefixes.yaml`, `vocabularies.yaml`, `default/Namespace/index.yaml`, `tools/validate.py` and `installer/test/plan.test.js`. Generate the files enumerated in the shared execution checks.

**Interfaces:**
- Consumes Claim task 1’s `kindsFor(prefix)` and vocabulary order check.
- Produces five kinds, `LessonTypeScheme` and `AdoptionLevelScheme`.

- [ ] Write the failing tests.

```js
test('lesson follows claim', () => {
  const v=readVocabularies(root)
  assert.equal(v.length,36)
  assert.deepEqual(v.slice(-2),['claim','lesson'])
  assert.deepEqual(kindsFor('lesson'),['AccountOfUse','Adoption','Contribution','Lesson','LessonRevision'])
})
```

- [ ] Run `node --test installer/test/plan.test.js`. Expect 35 vocabularies.
- [ ] Update earlier count tests to check the preserved prefix order through Claim and only one final count. Add schema cases for valid guidance on LessonRevision, invalid guidance on Adoption, misspelled guidance and a wrong-kind level.
- [ ] Add the namespace, prefix, vocabulary order entry and version `1.0.0` ontology using the approved IRI. Classify every kind under `prov:Entity`. Add labels and definitions for every term. Use OWL object properties for links, datatype properties with XSD strings and date-times for intrinsic fields. Avoid duplicate names under case folding. Leave a domain or range generic where multiple unrelated kinds can participate. Enforce Statement-only links in the profile without duplicating them in resource specs.
- [ ] Use the design’s five-kind table. Intrinsic fields by kind are Contribution (`circumstances`, `outcome`, `submissionMode`, `submittedAt`), Lesson (Dublin Core title and identifier), LessonRevision (`revision`, `guidance`, `rationale`, `purpose`, `applicability`, `limitations`), Adoption (`purpose`, `conditions`, `effectiveFrom`, `effectiveUntil`, `successionTerms`) and AccountOfUse (`observedAt`, `recordedAt`, `reasons`, `perspective`). Use PROV generation time. Use a single shared purpose term.
- [ ] Define the exact link names in the design tables and example. For additional roles use `sourceOccurrence`, `authorityBasis`, `originatingClassRevision`, `personaRevision`, `policy`, `work`, `evidence` and `informed`. Include all six conduct predicates, all five Lesson lineage predicates, `corroborates`, `identifiesLimitation`, `challenges` and the three decision roles. Set `adoptionLevel` and `lessonType` ranges to skos:Concept and `adoptsRevision` to LessonRevision. Keep cross-kind or Statement targets generic and check their types in profiles.
- [ ] Define the seven type concepts and five adoption levels from the design using lower-case hyphenated names including `required-consideration`. Give each exactly one core scheme. Use PROV terms for derivation and predecessor. Do not create a use scheme or governance kinds.
- [ ] Run the shared generation procedure. Mirror the Commitment group checks in `tools/validate.py` for every generated kind, excluding the hand-written Statement. Require closed groups, the exact kind names, two reference schemas per kind and a PROV reference accepting each new subtype.
- [ ] Repeat `node --test installer/test/plan.test.js`. Require green order and kind tests plus a clean pack check.
- [ ] Commit `feat(lesson): define contributions, revisions, adoption and attributable use` using the shared path checks.

### Task 2 — Establish formation and count independent observations

**Files:** Create `lesson/examples/{formation.yaml,formation.json}`, `profiles/v1/{lesson-contribution,lesson-draft}.yaml` and `installer/test/{lesson-formation.js,lesson-formation.test.js}`. Modify `tools/validate.py`.

**Interfaces:**
- Consumes Foundations `evaluate(profile,subjectRef,view)` and `checkPin(view,link,side)`, plus `readExample(files)` and `key(ref)`.
- Produces `lessonView(stage,variant): View` and `formation(view,revision): {result,origins,unverified}`. Return sorted origin keys and unverified contribution IDs for authorised readers.

- [ ] Write the failing tests.

```js
test('two observations survive retirement', () => {
  for (const v of ['ordinary','replay','retired','reversed']) assert.equal(countOrigins(v),2)
  assert.deepEqual(unknownOrigins(),['C-unknown'])
  for (const c of ['recreated','unresolved','wrong-api']) assert.equal(formationResult(c),'violated')
  assert.equal(formationResult('restricted'),'indeterminate')
})
```

- [ ] Run `node --test installer/test/lesson-formation.test.js`. Expect missing formation helper.
- [ ] Write C1 from mapping 7, C2 from an independent reader mapping and C-copy with the same origin as C1. Include the graph and custody facts after both analysts retire. Give L and L1 distinct identities. Include an attributed curator, exact source Statements and linked formation Activity. Use L1 wording, applicability and uniqueness assumption from the design. Build the direct path without Claim or Recollection.
- [ ] Represent one person submitting another author’s research, one organisation contributing a review and a SoftwareAgent recording a policy occurrence. Verify separate contributor, author, graph owner, authority, Plan and source identities. Include an inactive participant. Check policy capture fails without its generating Activity. Supply class and persona pins only where applicable.
- [ ] Check claims about independence against the supplied assessment and source occurrence identities. Deduplicate authorised retries by stable submission identity and derivative observations by origin. Preserve unverified submissions without counting them. Verify private notes stay restricted and custody has a successor.
- [ ] Add separate tests for a direct interpretation Statement, optional Claim as synthesis input, overlapping classifications and distinct Lesson-level versus revision-level relationships. Assert no inferred supersession across levels. Use only local example records.
- [ ] Repeat `node --test installer/test/lesson-formation.test.js`. Require all variants passing with two independent verified origins.
- [ ] Commit `test(lesson): trace formation across contributions and retirement` using the shared path checks.

### Task 3 — Bind endorsement, disclosure and adoption separately

**Files:** Create `lesson/examples/{approval.yaml,approval.json}`, `profiles/v1/{lesson-endorse,lesson-release,lesson-adopt}.yaml` and `installer/test/{lesson-approval.js,lesson-approval.test.js}`. Modify `tools/validate.py`.

**Interfaces:**
- Consumes `lessonView`, `formation`, `evaluate`, `assessReliance(report,request,assurances)` and the existing Commitment record shapes.
- Produces `approval(view,revision,adoption,request): {result,permitted,delivery}` with recipient-safe delivery or null. Request adds audience, intended use and cutoff to the authority request.

- [ ] Write the failing tests.

```js
test('only the approved expression travels', () => {
  assert.deepEqual(delivery('billing'),expectedRelease)
  assert.deepEqual(delivery('corroboration'),expectedRelease)
  for(const c of ['new-procedure','new-formation-link','missing-L1','only-L','expired','changed-wording','wrong-audience','self-approved'])
    assert.equal(eligible(c),false)
  assert.deepEqual(delivery('private-suspension'),delivery('routine-pending'))
})
```

- [ ] Run `node --test installer/test/lesson-approval.test.js`. Expect missing approval reader.
- [ ] Create the specialist Determination, Requirement, mandate and three disposition Decisions with exact addressed records, evidence, grants and times. Compare the complete formation set at endorsement with independently pinned addressed links. Include zero structured links in L1’s original set. Record an incoming corroboration and assert unchanged L1 identity, outgoing basis and A1.
- [ ] Model a direct authorised read and a released Entity with approved technique, conditions, use, limitations and validity interval. Compare an allowlisted expected payload and equal public pending results without leaking links, counts, private notes or protected evidence. Preserve the protected binding to L1. Require new identity for materially broadened guidance.
- [ ] Record A1 in the analyst class graph and a separate organisation’s Adoption for a distinct use. Require exact revision, policy, authorised Decision and one level. Exercise all five levels and a verified direct broader extension. Reject conflicting extensions. Resolve mandatory requirements before discretion. Check review on material skill changes and continued eligibility after an unrelated budget change. Use pre-authorised contract tracing as an alternative.
- [ ] Model direct check, delegated judgement and current authority separately. Confirm an expired or suspended release cannot permit a new delivery, even after an earlier offer. Treat a missing grant as blocking authority.
- [ ] Repeat `node --test installer/test/lesson-approval.test.js`. Require all approval and formation tests passing.
- [ ] Commit `test(lesson): bind approved guidance to exact disclosure and adoption` using the shared path checks.

### Task 4 — Trace an individual finding to its use account

**Files:** Create `lesson/examples/{use.yaml,use.json}`, `profiles/v1/lesson-use.yaml` and `installer/test/{lesson-use.js,lesson-use.test.js}`. Modify `tools/validate.py`.

**Interfaces:**
- Consumes `lessonView` with use records, full versioned refs and `approval`.
- Produces `usesOf(view,revision): {result,dependent,independent,unresolved}` with sorted finding IDs. An unresolved account remains in the result.

- [ ] Write the failing tests.

```js
test('a lead differs from reliance', () => {
  assert.deepEqual(uses('normal').dependent,['finding-82','provisional'])
  assert.deepEqual(uses('normal').independent,['finding-83'])
  assert.ok(uses('missing-adoption').unresolved.includes('finding-82'))
  assert.equal(uses('partial-page').result,'indeterminate')
  assert.equal(uses('rdf-finding').result,'violated')
})
```

- [ ] Run `node --test installer/test/lesson-use.test.js`. Expect missing use reader.
- [ ] Implement U1, U2 and a pending Billing proposal. Give each an attributable activity, work, revision, adoption, times, performer and evidence. Add separate delivery, declaration and opposing reviewer accounts of the same activity. Test all six relationships including rejection and challenge, with positive evidence for independent verification.
- [ ] Traverse the specified reliance Statement, accountsFor and underAdoption links with exact endpoint pins. Include a finding without a complete account. Verify that citing suspended A1 preserves the account while preventing reliance. Reject mismatched revision/adoption and retain provenance on the historical claim. Distinguish an offer from a delivery.
- [ ] Use explicit case-insensitive IDs and coverage at the requested cutoff. Reverse link and page order and require stable output. Check a missing account, lost page or unverified contract can never establish independence.
- [ ] Repeat `node --test installer/test/lesson-use.test.js`. Require all use cases passing without fabricated adoptions.
- [ ] Commit `test(lesson): distinguish attributable reliance from independent verification` using the shared path checks.

### Task 5 — Replay the challenge and correction

**Files:** Create `lesson/examples/{challenge.yaml,challenge.json,correction.yaml,correction.json}` and `installer/test/{lesson-review.js,lesson-review.test.js}`. Modify `tools/validate.py`.

**Interfaces:**
- Consumes `usesOf`, `approval` and historical Commitment Decisions and Effects supplied by the fixtures.
- Produces `ledgerAt(view,request): {review,eligibleRevision,certified,dutyOpen}` for an authorised reviewer. Use separate permitted delivery output for recipients.

- [ ] Write the failing tests.

```js
test('alias reuse blocks stale proof', () => {
  assert.deepEqual(at('lost-notice').review,['finding-82'])
  for(const c of ['lost-notice','no-alternative','insufficient-proof']) {
    assert.equal(at(c).certified,false)
    assert.equal(at(c).dutyOpen,true)
  }
  assert.equal(at('certified').dutyOpen,true)
  assert.equal(at('disposed').dutyOpen,false)
  assert.equal(at('published-L2').eligibleRevision,null)
  assert.equal(at('approved-L2').eligibleRevision,'L2')
})
```

- [ ] Run `node --test installer/test/lesson-review.test.js`. Expect missing replay.
- [ ] Add C3, a conflicting alias in a second namespace after the proposal. Trace the supporting assertion to the formation basis, adoptions and findings. Record the timed amend Effect against A1 and retain its previous validity. Model certificate eligibility from current protected records even with notification absent. An unrelated update has no such effect.
- [ ] Separate the provisional finding from prior decisions. Route one review duty for 82 to a covered successor, record why 83 stands and preserve both original decisions. Verify the independent contract reassessment can reaffirm 82 with a separate disposition. Exercise a timing variant with that review still open at L2 approval.
- [ ] Represent the distinct Billing Obligation, prior alternative authority, fresh specialist assessment, certification and later duty disposition. Verify no earlier approval or certification alone closes the duty. Keep the Orders duty unchanged.
- [ ] Create L2 with explicit predecessor, new formation links and namespace and contract verification procedure. Add new assessment, endorsement and release. Keep L1 suspended through publication. Require an explicit Decision for A2. Check historical queries for L1 after approval. Reject silent changes to mandatory scope.
- [ ] Repeat `node --test installer/test/lesson-review.test.js`. Require all Ledger stage expectations passing even when replayed in reverse query order.
- [ ] Commit `test(lesson): trace alias challenge through review and explicit succession` using the shared path checks.

### Task 6 — Document the exchange and verify pack boundaries

**Files:** Create `lesson/index.md` and `lesson/examples/README.md`. Modify `context/index.md`, `README.md`, `.http/http-client.http` and `installer/test/{plan,manifest,integration}.test.js`. Regenerate affected `.bruno/` requests.

**Interfaces:**
- Consumes `buildManifest(root,plan)` and tasks 2–5 outputs.
- Produces Installed Lesson contract and an offline exchange guide covering all seven Ledger questions.

- [ ] Write the failing tests.

```js
test('lesson ships definitions only', () => {
  assert.deepEqual(step('documents').documents.filter(d=>d.namespace==='lesson').map(d=>d.file),['lesson/index.md','lesson/index.ttl'])
  assert.doesNotMatch(JSON.stringify(plan),/lesson-demo|lesson\/examples/)
})
```

- [ ] Run `node --test installer/test/{plan,manifest}.test.js`. Expect missing served overview.
- [ ] Map each approved Ledger question to fixture stage, versioned query filters, expected record IDs and negative control. Explain source authority, coverage and separate historical proof. Include how to run the offline tests. Distinguish the direct Statement example and two-source Claim. Assert ten reference schemas, two schemes and twelve core concepts.
- [ ] Write the served OKF page with links to `../context/index.md` and `index.ttl`, qualified examples, scheme meanings, graph roles and reader limits. Update catalogue counts from generated YAML. Document reserved namespace, formerly open group collisions and upgrade precautions in the maintainer README. Append the manual load sequence for changed schemas, kinds, terms, Statements and both indexes to the HTTP history.
- [ ] Mirror the Commitment manifest tests for exact concepts and scheme membership, schemas before kinds and absence of samples. Extend the isolated installer checks for kind existence, served links and absent demo namespace, using its own disposable base only. Follow shared pack delivery and full checks.
- [ ] Repeat `node --test installer/test/{plan,manifest}.test.js`. Require all checks green with unavailable service checks explicitly distinguished from offline results.
- [ ] Commit `docs(lesson): publish the Ledger mapping and installer contract` using the shared path checks.

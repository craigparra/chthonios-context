# Commitment vocabulary implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give an authorised reader a way to establish who owed a duty at a past instant, what the recorded history supported then, and how later evidence or decisions change the answer.

**Architecture:** Generate seven kinds from one Turtle vocabulary. Keep the governing history in attributable effects, including those established from standing terms and qualifying facts. Exercise the application profile with a test-only reader over synthetic resources and independently supplied facts.

**Tech Stack:** Turtle, Jena `riot`, Groovy, JSON Schema 2020-12, the pack validator, Node.js 20+, `node:test`, the installer’s existing `yaml` dependency and its opt-in Docker suite.

**Spec:** [Approved commitment vocabulary design](../specs/2026-12-16-commitment-vocabulary-design.md) at `cd18aa7`. Read it alongside the [pack guide](../../../AGENTS.md) and [memory profile](../specs/2026-12-16-memory-vocabulary-design.md). The design’s exchange mapping is proposed. Its comparison scenarios are sufficient without the adjacent repository.

## Global Constraints

- Work from the `chthonios-context` root. Preserve unrelated and staged work. Use the [README pipeline](../../../README.md#pipeline) for generated files, including schemas for existing kinds.
- Use namespace and prefix `commitment`, IRI `https://chthonios.org/ns/commitment#` and API version `commitment.chthonios.org/v1`. All seven kinds subclass `prov:Entity`.
- Always supply `apiVersion`, namespace where applicable, kind and name. Preserve spelling, compare resource names case-insensitively and keep indexed keys within 512 characters. Keep issuing context, stable identity and exact revision outside the reference.
- Use inclusive starts and exclusive ends. Keep valid time, record time, act time and present access separate. An unavailable fact cannot establish exclusion.
- Keep `commitment-demo`, fixtures, item lookups and readers out of installed data. No production rule engine, archive operations, access enforcement, transactional reservations, agent changes or Phase 3.3b implementation.
- No user service writes, release, publishing, version bump or deployment. Run service checks only against the installer suite’s own disposable instance during authorised execution.

## Review Focus

1. A familiar reference points to a recreated source with the same revision. Reject the match even if the displayed name is identical (task 2).
2. A late or future transfer leaks into an earlier answer. Exercise both cutoffs at the handover instant, including an equivalent offset timestamp (task 3).
3. A later return merges two periods for one participant. Preserve the gap and distinct attachment keys (task 3).
4. A stale manifest lookup points to a neighbouring item competing for the same last slot. Verify the binding before using the reservation (task 4).
5. A restricted finding leaks through a public link, count or explanation. Compare complete views with and without private data (task 5).

---

## Files and verification conventions

| Paths | Responsibility |
| --- | --- |
| `commitment/index.ttl`, registries and generated YAML | Class, property, concept and reference contracts |
| `commitment/examples/` | Synthetic YAML resources, trusted JSON inputs and a local query guide |
| `installer/test/commitment-{profile,history,inclusion,findings}.js` | Test-only readers for the worked cases |
| `installer/test/commitment-*.test.js`, `tools/validate.py` | Behaviour, malformed data and schema checks |
| `commitment/index.md`, `context/index.md`, `README.md`, `.http/` and `.bruno/` | Served reference, upgrade precautions and manual load sequence |
| `installer/test/{plan,manifest,integration}.test.js` | Installed contents and isolated round trip |

Before editing, inspect `git status --short --branch` and `git diff --cached --name-only`. In a clean execution worktree provision the validator as in AGENTS.md and run `npm --prefix installer ci`. Check `riot --version`, `groovy --version` and `node --version`. Record baseline results from `npm --prefix installer test` and the following zsh function. The validator can emit failures with exit status zero.

```sh
check_commitment_pack() {
  local report
  report=$(.venv/bin/python -I tools/validate.py .) || { printf '%s\n' "$report"; return 1; }
  printf '%s\n' "$report"
  grep -Fq 'duplicate $ids: none | duplicate CRD names: none' <<< "$report" &&
    ! grep -q 'UNEXPECTED' <<< "$report"
}
```

For every task, stage its reviewed paths explicitly. Run `git diff --cached --check -- <paths>` and commit with `git commit -m '<task message>' -- <paths>`. In tasks 2–5 add each new resource YAML to the strict `check_file(p, strict=True)` list in `tools/validate.py`. Keep JSON inputs local. Each task’s green check includes `check_commitment_pack`.

### Task 1 — Define the vocabulary and regenerate the pack

**Files:** Create `commitment/index.ttl`. Modify `tools/prefixes.yaml`, `vocabularies.yaml`, `default/Namespace/index.yaml`, `tools/validate.py` and `installer/test/plan.test.js`. Generate `commitment/{resources,classes,properties,instances,statements,ref-schemas,CustomResourceDefinitions}.yaml` and affected existing `*/{CustomResourceDefinitions,ref-schemas}.yaml`.

**Interfaces:** Consume `readVocabularies(root)` and `buildPlan(root, vocabs)`. Produce `commitment-chthonios-org-v1-<Kind>` CRDs with matching `<Kind>Ref` and `<Kind>Refs` schemas. The following local names are implementation choices for this plan.

- [ ] Update the vocabulary order test to `assert.equal(v.length, 34)` and `assert.deepEqual(v.slice(-3), ['kit','memory','commitment'])`. Check the seven generated kinds by exact name. Mirror the validator’s closed memory group check for `commitment` on every generated kind. Exclude the hand-written context Statement.
- [ ] Add `check` cases for a valid `Coverage.undertaking` pointing to a Commitment and a PROV Activity using a Decision. Reject `undertkaing`, a Plan as undertaking and `effectType` on a Recollection. Use `mk` and `r9` as in the existing memory checks.
- [ ] Run `node --test installer/test/plan.test.js` and `check_commitment_pack`. Expect 33 versus 34 and missing commitment schemas.
- [ ] Append the vocabulary after `memory`, register the prefix and namespace and define the ontology as version `1.0.0` following `memory/index.ttl`. Give every term a label and definition. Use one explicit domain per property. Avoid class and property names differing only by case. In this table unqualified targets are new kinds, `*` means an OWL object property without a narrow range, and literal fields use `xsd:string` except times, which use `xsd:dateTime`.

| Domain | Object properties and ranges | Literal fields |
| --- | --- | --- |
| Requirement | governedBy → *, performanceMode → skos:Concept | triggerRule, unitRule, applicability, satisfactionRule, consequenceRule |
| Obligation | arisesUnder → Requirement, triggeredBy → *, concerns → *, owedTo, beneficiary, governingAuthority, overseer → prov:Agent, relatedDuty → Obligation | dueAt |
| Commitment | participant → prov:Agent, acceptedByDecision → Decision, underMandate → *, includesItem → * | intakeFrom, intakeUntil, scopeTerms, acceptanceConditions, continuationTerms |
| Coverage | undertaking → Commitment, covers → Obligation, responsibility → skos:Concept, attachmentBasis → * | attachmentKey |
| Determination | assessor → prov:Agent, assesses → *, criterion → Requirement, examined → *, outcome → skos:Concept, challenges → Determination | question, assessedAt, reasoning |
| Decision | decisionType → skos:Concept, actor → prov:Agent, authorityBasis → *, reliesOn → Determination, addresses → * | decidedAt, authorisedScope |
| Effect | effectType → skos:Concept, affects → *, followsDecision → Decision, appliesRule → Requirement, supportedBy → *, revisesEffect → Effect | effectiveFrom, effectiveUntil, targetKey |

- [ ] Define SKOS schemes and ordinary members with `skos:inScheme`. Use `ResponsibilityScheme` (accountability, performance), `PerformanceModeScheme` (joint, independent, alternative), `OutcomeScheme` (satisfied, unsatisfied, included, excluded, insufficient, disputed), `DecisionTypeScheme` (assignment, acceptance, transfer, amendment, escalation, disposition, adjudication, commissioning) and `EffectTypeScheme` (arise, attach, detach, amend, replace, supplement, breach, cure, discharge, reopen, invalidate). Use inherited PROV and DCTERMS properties for attribution and identifiers.
- [ ] Run `riot --validate commitment/index.ttl`. Recompute `VOCABS` and `ALL` in zsh and run README pipeline steps 1–3 over all vocabularies. Inspect the diff for closed groups, generator input lists and widened PROV subtype references. Resolve unrelated drift separately.
- [ ] Repeat both red checks. Require all seven kinds and no validator errors.
- [ ] Commit `feat(commitment): define duties, undertakings and attributable effects`.

### Task 2 — Establish identity and validate the Orders records

**Files:** Create `commitment/examples/{orders.yaml,orders.json}` and `installer/test/{commitment-profile.js,commitment-profile.test.js}`. Modify `tools/validate.py`.

**Interfaces:** Import `readExample(files)` and `key(ref)` from `./memory-profile.js`. Export `obligationKey(trigger, requirement, units): string`, `coverageKey(duty, undertaking, capacity, attachment): string` and `validateCommitments(docs, facts): Profile` from `commitment-profile.js`. Use plain JavaScript objects and Maps. A stable identity is a pair of opaque strings `[issuer,id]`. A pin is `{identity,ref,revision}` with the stable pair in identity. Keep expected pins separate from observed resource bindings so a mutated source cannot vouch for itself. Units are ordered pairs of role and stable identity in the requirement’s declared order. Profile exposes maps `records` by qualified key, `links` by subject, `pins` by record or relationship key and `duties` by logical key, plus checked `facts`. Fail invalid examples with descriptive errors.

- [ ] Write `one submission, three units` using 500 item identities and two recipients. Assert `assert.equal(new Set(retentionKeys).size, 500)`, `assert.equal(completenessKeys.length, 1)` and `assert.equal(new Set(noticeKeys).size, 2)`. Assert duplicate publication and later amendment preserve the key while a new trigger changes it. Include delimiter-bearing IDs and case-distinct opaque IDs.
- [ ] Write `a reference requires independent identity evidence`. Assert `assert.throws(() => validateCommitments(docs, reused), /identity/)` for a changed stable ID at the same address and revision. Also reject missing pins, duplicate case-folded resource names, wrong graph parent, wrong SKOS scheme, wrong API group and a Decision without authority.
- [ ] Run `node --test installer/test/commitment-profile.test.js`. Expect a missing reader.
- [ ] Create `orders.yaml` in `commitment-demo` with named PROV graph, programme, Secretariat, Programme Office, overseer, mandate, policy revision 1, Orders source, acceptance Activity and Decision, plan Requirement, Obligation, Commitment and Coverage. Keep the plan duty usable without memory. Supply one separately triggered uncovered placement duty for task 3. Use `dcterms:identifier` for logical keys. Include a beneficiary distinct from the authority and a duty with no named counterparty.
- [ ] In `orders.json` supply independent pins, graph owners, occurrence times, record times, unit roles, mandate scope and periods. Bind pins for link objects to their specific Statement keys. Use `prov:wasAttributedTo` for the accountable author, `prov:wasGeneratedBy` for actual acts and `prov:used` for versioned inputs. Identify the authorised actor independently of the recorder. Use graph-scoped context Statements for navigable links, matching parent annotations and curation status as in `memory/examples/acceptance.yaml`. Record the governing revision and the pin of each effective rule in the trusted facts. Keep scalar fields and scheme references on resources. Require a single participant and acceptance per undertaking, one requirement and trigger per duty, one capacity, undertaking and duty per coverage period, and one target and effective start per effect. For unmaterialised targets use the logical targetKey with a supportedBy link to the originating record. When both forms exist, verify they identify the same target. Avoid duplicate editable links.
- [ ] Encode keys with `JSON.stringify` on tagged arrays `['obligation',trigger,requirement,units]` and `['coverage',duty,undertaking,capacity,attachment]`. Validate components and unit order before encoding. Use stable identities for trigger, requirement, undertaking and attachment. Keep the full key available even if storage names differ. Reject corrections that silently change the trigger or subject. An explicit correction must retain the prior key and identify its replacement. Validate all required facts in the design’s seven-kind table as their fixtures are introduced. Resolve typed references against local records and generated terms. Reject missing, multiple or out-of-scope values for single-valued roles. Allow repeatable subjects, evidence and determinations.
- [ ] Repeat the profile test and pack check. Expect the Orders links to resolve and each malformed case to fail for its intended reason.
- [ ] Commit `test(commitment): bind duties and coverage to stable originating facts`.

### Task 3 — Reconstruct responsibility at two times

**Files:** Create `commitment/examples/{handover.yaml,history.json}` and `installer/test/{commitment-history.js,commitment-history.test.js}`. Extend `installer/test/commitment-profile.js` and `tools/validate.py`.

**Interfaces:** Consume `validateCommitments(docs, facts)` and `coverageKey(duty, undertaking, capacity, attachment)`. Export `historyAt(profile, duty, validAt, recordedBy): History` from `commitment-history.js`. Inputs are an authorised fixture profile, the logical obligation key and two offset-qualified ISO timestamps. Return `{state,holders,periods,effects,exceptions,evidence}` with stable sorted IDs, holders grouped by accountability and performance, and the coverage keys in force. An answer describes the selected history only.

- [ ] Write `Friday noon as recorded on two Mondays`. Use 2027-01-04 acceptance, 6 January successor acceptance, 8 January transfer effective at 12:00 UTC and 11 January entry at 09:00 UTC. With the later record visible, assert `assert.deepEqual(before.holders.performance, ['secretariat'])`, `assert.deepEqual(atNoon.holders.performance, ['programme-office'])` and `assert.equal(atNoon.state, 'open')`. Assert the same result at `2027-01-08T22:00:00+10:00`. A cutoff one second before entry still shows the Secretariat. Reject missing offsets and backwards intervals.
- [ ] Write `a return creates a new period`. Assert `assert.notEqual(first.periods[0], returned.periods[0])` and no Secretariat performance between periods. Test missing successor acceptance, express overlap, escalation alone and delegation with programme accountability retained.
- [ ] Run `node --test installer/test/commitment-history.test.js`. Expect missing history support.
- [ ] Add the successor undertaking, time-qualified effects and return to `handover.yaml`. Give the transfer one Decision and independent detach, attach and placement-discharge effects. Keep the previous scope and deadline. Supply exact pins, entry times and independently evidenced prerequisites in `history.json`. Keep the later return and invalidation as test-only variants of the base fixture so the guide has exactly two plan coverage records. Give the original and successor coverage links the Statement names `plan-secretariat` and `plan-office`. Name the three followsDecision links `transfer-end`, `transfer-start` and `transfer-placement`. Combine the two facts files without overwriting duplicate keys.
- [ ] Implement `historyAt` for the example effects. Select facts recorded by the cutoff before resolving corrections. Verify each basis under the applicable rule and authority at the event time. Apply only evidenced consequences effective at the queried instant. Use numeric instants for comparisons. Include supporting evidence keys in the answer. Never infer what a participant knew from an entry time. End periods at their exclusive boundary. Resolve explicit revisions by target, reject cycles and expose irreconcilable effects as conflicts. Never break ties by input order. An assignment alone cannot attach coverage. Missing transfer prerequisites leave outgoing coverage in place.
- [ ] Add `only the placement discharge is invalidated`. Assert `assert.equal(placement.state, 'open')` while `assert.deepEqual(after.holders.performance, ['programme-office'])`. Reverse the fixture order and require identical answers. Repeat the history test and pack check.
- [ ] Commit `test(commitment): reconstruct a handover by valid and record time`.

### Task 4 — Demonstrate standing coverage at item and batch scale

**Files:** Create `commitment/examples/{custody.yaml,inclusion.yaml,manifest.json,custody.json,exception.yaml}` and `installer/test/{commitment-inclusion.js,commitment-inclusion.test.js}`. Extend `installer/test/{commitment-profile,commitment-history}.js` and `tools/validate.py`.

**Interfaces:** Consume the two key functions and `historyAt`. Export `inclusionAt(profile, duty, undertaking, recordedBy, source): Inclusion` from `commitment-inclusion.js`. Source is `{kind:'statements'}` or `{kind:'manifest',manifest}`. Return `{duty,undertaking,pins,outcome,coverageKey,attachedAt,shortfall}` with null key and time when unestablished. Feed established attachment facts into the same history reader as explicit effects. The test reader compares supplied facts, without allocating capacity.

- [ ] Write `each representation yields the same lifetime`. Return only the common governing and item pins in the comparison result. Retain representation-specific provenance separately in the profile. Assert `assert.deepEqual(direct, batched)`, `assert.deepEqual(materialised, direct)` and `assert.equal(direct.attachedAt, '2027-01-04T09:00:00Z')` after a missed notification discovered Friday. Before Friday distinguish independently available qualifying facts from evidence first recorded on Friday. Check no intake after 2027, existing coverage in 2028 and an expired operational grant leaving the duty outstanding.
- [ ] Write `last slot and stale lookup`. Assert `assert.deepEqual([winner.outcome,loser.outcome], ['included','excluded'])`, `assert.equal(missing.outcome,'insufficient')`, `assert.equal(full.outcome,'included')` and `assert.equal(full.shortfall,true)`. Reject a swapped row, mismatched acceptance revision, conflicting reservation winners and a conflicting reuse of the same membership identity with different material. An absent row alone yields insufficient evidence. Require a verified rejection to infer exclusion. Check for other coverage before identifying a gap. Use the governing requirement to establish whether resolving the exception creates an additional placement obligation.
- [ ] Run `node --test installer/test/commitment-inclusion.test.js` and confirm missing fixtures or reader.
- [ ] In `custody.yaml` model a two-day appointment and a standing undertaking for seven years per qualifying item. Assert the original graph owner and author stay fixed after retirement. Include an independent contract duty alongside delegated performance. In `custody.json` supply the item pins, governing revisions, conditions, grant periods, recorded times and final reservation outcomes. Use a stable condition fulfilment identity for attachment even when no receipt exists. Test a lost notification without a decision or an execution event for that item.
- [ ] Use task 1’s `includesItem` in `inclusion.yaml` to link the undertaking to the submitted item. Bind the qualified Statement to the occurrence and item facts. In `manifest.json` use a pinned manifest with `rows` and `byItem` mapping each encoded item identity to row indices. Verify the SHA-256 of the exact manifest bytes against an independent digest in `custody.json`, then check the selected row’s item, duty, undertaking, time and reservation against independent facts. Build the lookup once. Test an internally misindexed but correctly pinned manifest. Never enumerate every manifest to find an item.
- [ ] In `exception.yaml` materialise the original duty, coverage and disputed effect with the same keys and original times. Retain the standing commitment. A separate remedial duty can cite the uncovered duty. Demonstrate that placing the item closes placement alone. Test seven to ten years under fixed and policy-following terms, preserving the obligation key in both cases. Only the fixed undertaking leaves the extension uncovered. Distinguish replacement and supplementation through linked new keys.
- [ ] Implement `inclusionAt`. Export `withInclusion(profile, inclusion): Profile` from `commitment-inclusion.js` for an authorised result carrying its duty, undertaking and source pins. Use it to fold the qualified facts into a copy of the history without double-counting direct evidence, batch evidence or materialisation. Repeat the inclusion and history tests and pack check.
- [ ] Commit `test(commitment): verify standing custody and materialised exceptions`.

### Task 5 — Distinguish findings, authority and governing effects

**Files:** Create `commitment/examples/{review.yaml,challenge.yaml,review.json}` and `installer/test/{commitment-findings.js,commitment-findings.test.js}`. Extend `installer/test/{commitment-profile,commitment-history}.js` and `tools/validate.py`.

**Interfaces:** Consume `validateCommitments(docs, facts)` and `historyAt(profile, duty, validAt, recordedBy)`. Export `reviewAt(profile, duty, validAt, recordedBy, grants): Review` from `commitment-findings.js`. Grants describe the current reader, purpose, permitted scope and readable keys. Return `{history,findings,conflict,handler}` with authorised findings in stable order and the currently permitted handler or null. Use synthetic grants supplied separately from the examples.

- [ ] Write `three outcomes of reconsideration`. Query March after a January discharge with a March cutoff and again after June adjudication. Assert `assert.equal(then.history.state,'discharged')` and `assert.deepEqual([reopened,invalidated,remedied].map(r => r.history.state), ['discharged','open','discharged'])` for March with the June cutoff. Also assert June reopening leaves the duty open in June, remediation has its own key and invalidation alone cannot revive expired coverage.
- [ ] Write `private disagreement`. For the permitted reviewer assert `assert.equal(contested.conflict,true)`, both findings survive and an independent adjudication can settle the conflict. For a restricted reader assert `assert.deepEqual(withPrivate, withoutPrivate)` on the complete output. Test inaccessible supporting material as an unresolved gap and expired authority as `assert.equal(view.handler,null)`.
- [ ] Run `node --test installer/test/commitment-findings.test.js`. Expect missing review support.
- [ ] In `review.yaml` and `review.json` record separate compliance and failure findings with assessor, evidence pins, criteria, governing revision, reasoning, assessed time and actual activity. Supply alternative reconsideration cases independently. Reuse one PROV Activity for a determination and a disposition with distinct identities. Place the competing claim in `challenge.yaml` under a protected graph. Use the existing context Statement for the challenged claim. When including an eval link, verify its subject is eval:Evidence and its object is the claim. A finding becomes binding only through evidenced terms and authority. Filter graph links and dependent records before producing reader-visible summaries. Never expose restricted existence through diagnostic text.
- [ ] Add `deadline, cure and sufficiency`. Exercise a 1 January omission, March discovery, immediate breach versus notice and grace, missing proof, and later cure preserving the breach. Assert `assert.deepEqual([immediate,gracePending,unknown], ['breach','pending','insufficient'])` on the fixture findings. Test performance, verification and decision as separate discharge conditions. Provide explicit rule cases for joint contributions, two independent complete copies and either authorised alternative. Check a single complete copy suffices only for the alternative in these cases.
- [ ] Add `the Monday acceptance has two perspectives`. Reuse the recorded Monday acceptance with its notification lost, Tuesday eligibility, Wednesday policy recollection and Friday bounded commission with an attributable determination. Link Friday’s trigger and Monday’s subject separately. Assert `assert.equal(new Set(acceptanceIds).size,1)`, `assert.equal(policyEntries.length,1)` and `assert.equal(perspectives.length,2)` after the Secretariat’s independent interpretation. A replaced worker and duplicate publications keep the same source. Friday reuse preserves Wednesday’s author and time. Require independent formation where prescribed. Check Tuesday alone commissions nothing and the plan duty stays open. When repair is forbidden, report a gap without reconstructing restricted content. Supply recorded outcomes only, leaving retry execution to the agent server.
- [ ] Extend the profile and history readers for the above effects and implement `reviewAt`. Run `node --test installer/test/commitment-*.test.js` and the pack check. Require deterministic results with reversed finding order, no invented judgement and unchanged original claims.
- [ ] Commit `test(commitment): distinguish findings, decisions and breach history`.

### Task 6 — Publishable documentation and installer boundaries

**Files:** Create `commitment/index.md` and `commitment/examples/README.md`. Modify `context/index.md`, `README.md`, `.http/http-client.http`, `installer/test/plan.test.js` and `installer/test/manifest.test.js`. Generate just the affected `.bruno/` requests.

**Interfaces:** Consume `buildPlan(root, vocabs)` and `buildManifest(root, plan)`. Produce two served documents, local query stages and no demo entries. No installer runtime change is expected.

- [ ] Add `commitment ships definitions only` with `assert.deepEqual(documents.map(d => d.file), ['commitment/index.md','commitment/index.ttl'])` for that namespace and `assert.doesNotMatch(JSON.stringify(plan), /commitment\/examples|commitment-demo/)`. In the manifest test assert the namespace, exact seven CRD names, their 14 reference schemas, all five schemes with task 1’s members, both documents and absence of sample records. Check reference schemas precede generated kinds.
- [ ] Run `node --test installer/test/plan.test.js installer/test/manifest.test.js`. Expect the missing Markdown document.
- [ ] Write the OKF page with links to `../context/index.md` and `index.ttl`, the seven-kind profile, term ranges, required pins, graph rules and an Orders handover showing both cutoffs. Explain derived effects, disputes, current access and automatic attachment. Include the roles of OWL-Time intervals and SKOS terms. Reuse existing temporal terms for interval descriptions. Add actual generated counts to the context catalogue. Keep build instructions out of served documents.
- [ ] In the local guide document trusted inputs separately from resource stages. Use `## 1. orders.yaml` then `## 2. handover.yaml`. For each print two URL-encoded GETs with `# Expected` followed by space-separated resource names immediately before each GET. Use `/namespaces/commitment-demo/statements?apiVersion=context.chthonios.org%2Fv1` with separate `w` filters for predicate and object using qualified keys. Query covers → plan duty and followsDecision → transfer. Stage 1 expects `plan-secretariat` and an empty result. Stage 2 expects `plan-secretariat plan-office` and `transfer-end transfer-start transfer-placement`. Explain why a history reader still checks dates, evidence and grants. Document the remaining offline cases outside the GET stages.
- [ ] Extend the maintainer README’s upgrade warning for reserved namespace `commitment`, collisions in `spec.commitment`, legacy view cleanup and namespace deletion on force uninstall. Append a manual load block for the namespace, changed schemas, regenerated kinds, terms, Statements and documents following memory’s sequence. Regenerate with `groovy tools/http-to-bruno.groovy .http/http-client.http .bruno`. Review relative paths and omit private environment files.
- [ ] Repeat both tests, run `npm --prefix installer test`, then `npm --prefix installer run bundle` in the clean execution worktree and `node installer/scripts/check-bundle.js`. Require green tests, matching versions, both index files in `installer/bundle/commitment/` and no examples in the actual bundle.
- [ ] Commit `docs(commitment): document responsibility queries and installation boundaries`.

### Task 7 — Verify the guide against an isolated installation

**Files:** Modify `installer/test/integration.test.js`. Consume the guide and the two YAML stages from tasks 2–3. Leave production code untouched.

**Interfaces:** Reuse `it(name, fn)`, `client.getDocument(namespace, filename)`, `client.exists(apiVersion, kind, namespace, name)`, `client.apply(docs)`, `client.deleteNamespace(namespace)` and `checkQueries(queries)`. Parameterise the existing `readGuide` with `(directoryURL, namespace, expectedStageCounts)` returning its existing Map. Preserve the memory test’s counts of 10, 11, 3, 9 and 5.

- [ ] Add `commitment is installed without examples` following the existing `install --eval none --yes` step. Assert `assert.equal(await client.exists(IAC,'Namespace',null,'commitment-demo'),false)`, both documents, working served links and the seven CRDs. In `Orders queries track transfer effects` require exactly two queries per stage and the final three effect names. Initially run the queries before applying the example to establish the red case.
- [ ] Rebuild the bundle. If Docker is available, select an unused port and container name for the existing harness, for example `CHTHONIOS_IT_PORT=18190 npm --prefix installer run test:integration` if `ctx-installer-it-18190` and that port are free. Expect the missing example query to fail. Use the suite’s loopback `BASE` only. Never read credential-bearing logs. If isolation is unavailable, record this test as unrun and complete offline checks.
- [ ] Assert the demo namespace is absent, create it, validate every resource’s namespace and apply only the two stages in order. Run `checkQueries` after each stage, including the empty result. Restrict parsed requests to the disposable base and expected namespace with explicit `apiVersion`. Remove only the namespace this test created in `finally`. Preserve the original memory, reinstall and uninstall checks.
- [ ] Repeat the isolated suite where available. Require both new tests to execute successfully before claiming service verification. Repeat `check_commitment_pack`, `npm --prefix installer test` and `git diff --check`. Report actual counts, skipped tests, and any residual differences between the example evidence and proposed exchange.
- [ ] Commit `test(commitment): verify Orders queries on a disposable install`.

## Handoff

Review the plan before execution. The pack work ends with the isolated example. Report tests of fixture evidence separately from any future verification of live permissions, reservation races, manifest scale or formation retries. No cross-repository edit or release is part of these tasks.

# Memory vocabulary implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship the general memory vocabulary and demonstrate how an authorised reader distinguishes the Ledger analyst’s original interpretations from subsequent evidence and corrections.

**Architecture:** One Turtle vocabulary generates a Recollection kind, reference schemas and typed terms. Existing context Statements carry graph relationships and interpretation claims. A test-only reader checks the stricter application profile against synthetic examples independently of eval scoring.

**Tech Stack:** Turtle, Jena `riot`, Groovy generators, the existing isolated pack validator, JSON Schema 2020-12, Node.js 20+ with `node:test` and `yaml`, and the installer’s opt-in Docker integration suite.

**Spec:** [Approved Phase 3.3a design](../specs/2026-12-16-memory-vocabulary-design.md) and [competency questions](../notes/2026-12-16-memory-vocabulary.md). Read both. The approved contract first appeared at `84de9db`.

## Global Constraints

- Execute from the `chthonios-context` root. Confine changes to this pack. Preserve all unrelated files and staged work. Prefer an isolated worktree for the regeneration.
- Use `memory`, `https://chthonios.org/ns/memory#`, `memory.chthonios.org/v1` and one new kind, `Recollection`. No dependency on future agent or commitment kinds.
- Always supply `apiVersion` on service operations and references. Preserve case in displayed names and compare resource names case-insensitively. Keep indexed reference keys within 512 characters.
- Generate every affected vocabulary’s closed groups and reference schemas. Never edit generated files by hand. No global admission advice or custom indexes.
- Keep `memory-demo`, all example graphs, bytes, receipts and test data out of the installer. No live writes to the user’s service, deployment, publishing or version bump.
- Keep runtime formation, retries, archive moves, access enforcement and retrieval benchmarks for the consumer work. This contract test supplies trusted facts independently of the graph.

## Review Focus

1. A typo on an old kind could pass through the fallback for unknown prefixes. Require a closed `memory` group on all vocabulary kinds (task 1).
2. A familiar name points to an RDF Statement or a different graph. Validate the full target and matching graph parent (tasks 2–3).
3. Reading a challenge exposes a private graph or changes the target’s score. Test two readers, distinct views and unchanged original resources (task 3).
4. Revision 8 or a recreated resource reuses revision 7’s name. Refuse mismatched identity even when bytes match (task 4).
5. The installation succeeds by loading demo data or depending on eval routes. Check the manifest, then run the example separately with `--eval none` (tasks 5–6).

---

## File structure and execution

| Area | Responsibility |
| --- | --- |
| `memory/index.ttl` and registry files | Source definitions and load order |
| `memory/*.yaml` and regenerated pack files | Derived schemas, terms and triples |
| `memory/examples/` | Ordered synthetic resources, provenance records, preservation evidence and reader guide |
| `installer/test/memory-profile.js` and `installer/test/memory.test.js` | Test-only profile reader and assertions using the existing YAML dependency |
| `tools/validate.py` | Schema validation of all example resource files |
| `memory/index.md`, `context/index.md`, `.http` and `.bruno` | Served reference, navigation and manual loading |

**Before task 1.** Check `git status --short` and `git diff --cached --name-only`. Verify `riot --version`, `groovy --version`, `node --version` and the pack environment per [AGENTS.md](../../../AGENTS.md). In a fresh worktree provision its own validator environment and run `npm --prefix installer ci`. Run `npm --prefix installer test` and the validation check below before editing. Record baseline failures. Keep generated drift separate from the feature diff. Recalculate the zsh arrays after adding `memory` so all generators receive the new input.

Use the [README pipeline](../../../README.md#pipeline) in zsh. For this change use steps 1–3 with the README’s `VOCABS` and `ALL` initialisation, then the validation check. Do not rebuild unrelated upstream subsets. The validator can print `UNEXPECTED` even with exit code zero. Require a successful command, zero such lines and no duplicate IDs or CRD names.

```sh
check_context_pack() {
  local report
  report=$(.venv/bin/python -I tools/validate.py .) || { printf '%s\n' "$report"; return 1; }
  printf '%s\n' "$report"
  grep -Fq 'duplicate $ids: none | duplicate CRD names: none' <<< "$report" &&
    ! grep -q 'UNEXPECTED' <<< "$report"
}
```

For each commit, collect only that task’s reviewed paths, including newly generated files. Run `git add -- <paths>`, `git diff --cached --check -- <paths>` and `git commit -m '<message>' -- <paths>`. Leave credentials, `.bruno/.env`, local bundles and unrelated output untouched.

### Task 1 — Define and generate the vocabulary

**Files.** Create `memory/index.ttl`. Modify `vocabularies.yaml`, `tools/prefixes.yaml`, `default/Namespace/index.yaml`, `tools/validate.py` and `installer/test/plan.test.js`. Generate `memory/{resources,classes,properties,instances,statements,ref-schemas,CustomResourceDefinitions}.yaml` plus affected existing `*/CustomResourceDefinitions.yaml` and `*/ref-schemas.yaml`.

**Interfaces.** Consume `readVocabularies(root)` and `buildPlan(root, vocabs)`. Produce the `memory-chthonios-org-v1-Recollection` CRD, `RecollectionRef` and `RecollectionRefs` schemas, and the five named scheme members.

- [ ] Change the vocabulary order test to `assert.equal(v.length, 33)` and `assert.deepEqual(v.slice(-5), ['togaf','babok','pmbok','kit','memory'])`. In the validator assert every generated vocabulary CRD has a closed memory group, excluding the hand-written context Statement CRD. Use `mk` and `check` to validate the correct `inGraph` reference and reject `inGrahp`, a `prov:Person` as graph, a Plan as `respondsTo` target and a memory-only predicate on `prov:Entity`.
- [ ] Run `node --test installer/test/plan.test.js` and `check_context_pack`. Expect 32 versus 33 and the missing Recollection kind.
- [ ] Register the prefix, append the namespace after `kit` and declare version `1.0.0`. Give the ontology, class and properties readable labels and definitions. Declare `Recollection rdfs:subClassOf prov:Entity`. Set every new property’s domain to `memory:Recollection`.

| OWL property | Range |
| --- | --- |
| Object properties `inGraph`, `memoryType`, `respondsTo` | `prov:Entity`, `skos:Concept`, `memory:Recollection` respectively |
| Object properties `recalls`, `interpretation`, `challenges`, `preservedAs` | Omit a narrow range so the generator supplies reference values |
| Datatype properties `sourceContext`, `sourceRevision`, `sourceIdentity` | `xsd:string` |

- [ ] Define `MemoryTypeScheme` as a SKOS concept scheme and `working`, `episodic`, `semantic`, `procedural` and `prospective` as ordinary SKOS Concepts with labels, definitions and `skos:inScheme`. Reuse the inherited PROV and DCTERMS properties.
- [ ] Run `riot --validate memory/index.ttl`, regenerate, then run `check_context_pack` and `node --test installer/test/plan.test.js`. Expect green. Check that only one memory kind was produced, that `prov:Entity` references now accept Recollection and that all existing kinds retain their old properties. Review changes outside memory for the new property group, generator input list and allowed subtype references only.
- [ ] Commit `feat(memory): define recollections and five uses of memory`.

### Task 2 — Represent three independent accounts of one acceptance

**Files.** Create `memory/examples/acceptance.yaml`, `installer/test/memory-profile.js` and `installer/test/memory.test.js`. Extend `tools/validate.py` to check the example resources with `check_file`. Keep fixtures that are not resources outside that list.

**Interfaces.** Export `readExample(files)` returning an array of parsed resources, `validateMemory(resources, facts)` returning a checked graph or throwing a descriptive error, and `perspectives(graph, sourcePin)` returning sorted recollection names. The pin includes source context, qualified original reference, identity and revision. Supply graph owners and known scheme members through independent fixture facts.

- [ ] Write `one acceptance has three perspectives`. Assert `assert.deepEqual(perspectives(graph, acceptance), ['policy-entry','secretariat-entry','supervisor-entry'])`, `assert.equal(policy.interpretations.length, 0)` and `assert.deepEqual(policy.types.sort(), ['episodic','prospective'])`. Run `node --test installer/test/memory.test.js`. Expect a missing helper or fixture.
- [ ] Use named `prov:Entity` graphs `g-secretariat` and `g-supervisor`. Create a single `prov:Activity` named `acceptance` with a versioned mandate Plan, a policy run using a separate versioned policy Plan, and distinct SoftwareAgent and Person authors. All three entries recall that acceptance. The policy service and Secretariat write to the same graph under different attributions. Use the supervisor’s graph for the response. Include `memory:respondsTo` pointing to the Secretariat’s entry. Use the stable string revision `"1"` in all three acceptance pins.
- [ ] Load YAML with `parseAllDocuments`, reject parse errors and duplicate qualified identities. Validate every required field in the design, including one graph, one author, formation time, nonempty scheme classifications and exactly one `recalls` link. Resolve local resources by full key. Check vocabulary references against the generated terms in the pack tests. Reject unsupported kinds before `check_file` can silently skip them.
- [ ] Require each link’s `spec.context` to equal its subject’s owning graph and its parent annotation to match `apiVersion/namespace/kind/name` for that graph. Reject duplicated relationship data in `spec.memory`. Negative cases must throw for a wrong parent, an unrelated SKOS scheme, an unqualified reference, a policy record missing its activity or plan, and a second source for the same recollection.
- [ ] Repeat `node --test installer/test/memory.test.js` and `check_context_pack`. Verify the acceptance fixture has a nonzero validated count and all three perspectives survive. Commit `test(memory): check attribution and graph membership for one acceptance`.

### Task 3 — Challenge one interpretation without changing another

**Files.** Create `memory/examples/{ledger,private-response,correction}.yaml`, `memory/examples/formation.json`. Extend `installer/test/{memory-profile.js,memory.test.js}` and the example list in `tools/validate.py`.

**Interfaces.** Add `interpretations(graph, recollectionRef)` returning qualified Statement references, `formationInputs(recollection, records)` returning `{offered, delivered, cited}` or `undefined` and `visibleGraph(resources, grants)` returning a test reader’s authorised resources. Use task 2’s full reference checks.

- [ ] Add `only the prediction is disputed` with `assert.deepEqual(claimNames, ['deployment-required','indirect-use'])`, `assert.deepEqual(supported, ['indirect-use'])` and `assert.deepEqual(refuted, ['deployment-required'])`. Run `node --test installer/test/memory.test.js`. Expect the absent Ledger example or missing links.
- [ ] In `g-ledger` create the analyst’s mapping recollection, its versioned input and formation activity. Write the finding and prediction as two separately named `context.chthonios.org/v1` Statements with distinct candidate status Statements. Link both through `memory:interpretation`. Add mapping Evidence supporting only `indirect-use`. Use qualified OWL object-property references for memory and eval links and include matching graph parents. Apply the existing candidate status convention to relationship Statements as well. Status Statements need no recursive status.
- [ ] In `g-supervisor` write a distinct reviewer entry with `memory:respondsTo` the analyst’s recollection and `memory:challenges` the exact prediction Statement. Use fixture grants to model a reviewer permitted to read Ledger and write only the supervisor graph. Compare the complete Ledger graph before and after by deep equality. Assert a Ledger-only reader sees no private link or reason. Reject a challenge aimed at the recollection or an `rdf:Statement`. Keep invalid fixtures in test mutations.
- [ ] Separately add authorised compatibility Evidence and `eval:refutes` for the prediction in `g-ledger`. Give the corrected interpretation a fresh name, link it from its author’s recollection and connect the old claim to its replacement with `dcterms:isReplacedBy`. Preserve both original claims and their attribution. No change to an existing human decision. Only Evidence may be the subject of an eval link.
- [ ] Link the analyst’s entry to a versioned formation record via `dcterms:references`. Use `prov:used` for attested inputs. Put exact offered, delivered and cited reference lists in the separate synthetic record. Include an offered input never delivered. Assert the later compatibility evidence occurs in none of these lists and `assert.equal(formationInputs(entry, []), undefined)`.
- [ ] Repeat `node --test installer/test/memory.test.js` and `check_context_pack`. Require the base, private and correction stages to pass independently in sequence. Commit `test(memory): trace interpretations, private challenges and later evidence`.

### Task 4 — Verify shared preservation independently of the current graph

**Files.** Create `memory/examples/{preservation.yaml,preservation.json,mapping-v7.txt}`. Extend `installer/test/{memory-profile.js,memory.test.js}` and `tools/validate.py`.

**Interfaces.** Add `verifyPreservation(pin, retainedRef, bytes, proof)` returning `'verified'` or `'gap'`, throwing on conflicting identity, reference, boundaries or digest. Accept only an independently supplied proof. The test reader enforces grants before resolving any bytes.

- [ ] Write `revision seven survives pruning` with `assert.equal(verified, 'verified')`, `assert.equal(recollections.length, 2)` and `assert.equal(distinctSourceCount, 1)`. Run `node --test installer/test/memory.test.js`. Expect a missing proof or verifier.
- [ ] Represent two recollections authorised for the same source version. Reuse the analyst entry from task 3. Add a second entry with the same source pin in the permitted graph and one version-specific retained `prov:Entity`. Link both using `memory:preservedAs`. Keep the original `recalls` links and revision `"7"`. Introduce revision `"8"` as the current mapping in the fixture reader without changing the pins.
- [ ] Model the trusted capture separately in `preservation.json`. Record the source context, qualified reference, stable ID, revision, retained reference, capture attribution, full or extract mode and lowercase SHA-256 of the exact bytes. For an extract, bind an inclusive start and exclusive end in bytes. Use `node:crypto` on the raw buffer. Never derive the expected proof from the mutable graph during verification.
- [ ] Remove the original from an in-memory copy. Verify the retained bytes. Missing history or absent proof yields `'gap'`. Test a different ID at the same name and revision, a changed byte, incorrect extract boundaries, a wrong retained reference and a reader without archive access. Refuse to count an inaccessible source as independently verified evidence.
- [ ] Repeat `node --test installer/test/memory.test.js` and `check_context_pack`. Expect all tests green, including a verified full copy and an exact extract. Commit `test(memory): distinguish source identity from retained content integrity`.

### Task 5 — Document, register and package the vocabulary

**Files.** Create `memory/index.md` and `memory/examples/README.md`. Modify `context/index.md`, `.http/http-client.http`, `installer/test/{plan,manifest}.test.js`. Regenerate the affected tracked `.bruno` requests. Use the existing load planner in `installer/src/build/plan.js`.

**Interfaces.** Exercise `buildPlan(root, vocabs)`, `buildManifest(root, plan)` and `buildBundle({repoRoot, outDir, version, commit, serverImage})`. Keep test data external to every installer step, including the optional eval routes.

- [ ] Add `memory ships definitions only`. Assert the plan includes `memory/index.md` and `memory/index.ttl`, exactly one new CRD and the reference schemas before the kinds step. Assert `assert.doesNotMatch(JSON.stringify(plan), /memory\/examples|memory-demo|memory\/index\.html/)`. Check the manifest contains the namespace, scheme, five concepts and both documents with no demo records. Run `node --test installer/test/plan.test.js installer/test/manifest.test.js`. Expect the missing reference page.
- [ ] Write the reader-facing OKF page with links to `../context/index.md` and `index.ttl`. Include a small text graph of the Ledger example, the five terms, properties, graph and author distinction, application-profile checks and the bounds of evidence verification. The installer excludes legacy HTML views and removes them on upgrade. Keep the graph illustration inside the Markdown page. Include the actual generated kind and Statement counts in the context catalogue.
- [ ] Document fixture order and runnable, URL-encoded GET requests in the example guide. Query `/namespaces/memory-demo/statements?apiVersion=context.chthonios.org/v1` with separate `w` parameters for predicate and object to find recollections of the acceptance. Filter by source pins after resolving the subjects. Use subject, predicate and context for the two interpretations, then object and predicate for incoming evidence. Show expected names at each stage. Never equate graph filtering with permission to read a graph. The first query relative to the IAC base is

```http
GET /namespaces/memory-demo/statements?apiVersion=context.chthonios.org%2Fv1&w=predicate%20%3D%20owl.chthonios.org%2Fv1%2Fmemory%2FObjectProperty%2Frecalls&w=object%20%3D%20prov.chthonios.org%2Fv1%2Fmemory-demo%2FActivity%2Facceptance
```

- [ ] Extend the manual HTTP sequence in load order. Include the namespace, affected reference schemas, regenerated kinds, typed terms, Statements and documents. Use `groovy tools/http-to-bruno.groovy .http/http-client.http .bruno` in an isolated worktree. Inspect changed requests for broken relative paths. Keep private environment files out of the diff.
- [ ] Repeat the two Node tests and run `npm --prefix installer test`. Run `npm --prefix installer run bundle` in that worktree and `node installer/scripts/check-bundle.js`. Inspect the actual bundle for both memory documents and no sample or proof files. Expect successful checks and no unpublished data in the manifest. Commit `docs(memory): document the graph and verify the installation boundary`.

### Task 6 — Exercise the example on a disposable service

**Files.** Modify `installer/test/integration.test.js`. Reuse `installer/test/memory-profile.js`, the examples and `installer/src/client.js`. Leave the production installer unchanged.

**Interfaces.** Use the suite’s `it` helper, `client.apply(docs)`, `client.getDocument(namespace, filename)`, `client.exists(apiVersion, kind, namespace, name)` and scoped GET requests against its disposable `BASE`. Insert the example after `install --eval none --yes` and before uninstall.

- [ ] Add `memory is installed without sample records`. Confirm the two served documents resolve, `memory-demo` is absent and the Recollection kind exists. Start with an assertion that a query returns all three accounts before adding the sample setup. Expect an empty result or absent namespace.
- [ ] Use `npm --prefix installer run test:integration` only with Docker available and the suite’s container name `ctx-installer-it` and port 8190 unused. The current harness removes that name before starting. If occupied, select a unique test-owned name and unused loopback port in the fixture first. Do not inspect logs containing generated credentials. If the service cannot be isolated, record the integration test as unrun and finish all offline checks.
- [ ] Within the disposable suite create the demonstration namespace and apply the ordered YAML stages from tasks 2–4. Keep the proof and formation JSON local. Run the documented queries against each stage, asserting the exact named results. Repeat the private challenge check by comparing the original Ledger resources. Model graph permissions in the test-only reader. This suite verifies stored relationships and queryability. Real graph access enforcement is separate work.
- [ ] Remove only the synthetic namespace created by this test in a cleanup block. Ensure the existing reinstall refusal and uninstall checks still run. Repeat the integration suite when available. Require the new test to execute and pass before claiming live verification.
- [ ] Run `check_context_pack`, `npm --prefix installer test` and `git diff --check`. Report actual counts, skipped tests and any remaining uncertainty. Commit `test(memory): verify the Ledger queries against an isolated install`.

## Handoff

Start in `chthonios-context` with this plan and the approved design. I recommend subagent-driven execution with a review after each task. The generator affects every vocabulary, and the preservation and privacy checks merit separate review. Native execution with an independent final review is also possible. Agree on the method before implementation. Report the pack changes and checks independently from future agent-server work. Publishing, loading the user’s service and changing the toolkit’s reference namespace defaults remain separate decisions.

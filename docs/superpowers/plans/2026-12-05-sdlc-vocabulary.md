# Software delivery traceability vocabularies (OSLC, `sdlc`, `eval` corpus typing): implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Load OSLC RM, QM, CM, Config and a Core subset as reference vocabularies, with domains taken from their shapes. Add the hand-written `sdlc` vocabulary and the `eval` corpus-typing terms. Prove the chain with a validated example.

**Architecture:** Turtle in, generated resources out, through the existing pipeline (`tools/subset.py`, then `ttl-to-yaml.groovy`, then `generate-crds.groovy`, then `validate.py`). `subset.py` gains a shapes-to-`schema:domainIncludes` step, so OSLC properties land only on OSLC kinds. Everything is regenerated together once, and is applied to a separate instance before the shared one.

**Tech Stack:** Python 3 (`.venv`, `-I`), Groovy and Jena `riot` / `sparql`, YAML, Turtle. The eval service is Python with pytest.

**Spec:** `docs/superpowers/specs/2026-12-04-sdlc-vocabulary-design.md`

## Global Constraints

- chthonios prefixes, namespaces and groups: `oslc`, `oslc-rm`, `oslc-qm`, `oslc-cm`, `oslc-config`, `sdlc` (`<prefix>.chthonios.org/v1`). A `spec` group key must match `^([a-z][a-z0-9-]*|@list)$`.
- IRIs: `http://open-services.net/ns/core#`, `…/ns/rm#`, `…/ns/qm#`, `…/ns/cm#`, `…/ns/config#`, `https://chthonios.org/ns/sdlc#`.
- OSLC sources come from `https://docs.oasis-open-projects.org/oslc-op/{core/v3.0,rm/v2.1,qm/v2.1,cm/v3.0,config/v1.0}/os/<name>-{vocab,shapes}.ttl`, kept verbatim under `<ns>/source/`.
- Shapes become `schema:domainIncludes` / `schema:rangeIncludes`, only for the vocabulary's **own** properties. Never `rdfs:domain`.
- Generated files aren't edited by hand (AGENTS.md). Run everything from the repository root.
- Never apply to the shared service (`http://localhost:8080/iac`) without the user's go-ahead.
- Documents served from `<ns>/index.md` are OKF, contain no build notes, and link back to `../context/index.md`.
- The `authenticated` base is `0.75`, a veracity (world) basis. The method version goes `1.2.0` → `1.3.0`.

## Review Focus

1. **A shared property that the shapes don't cover** (for example `oslc:shortTitle` on a CM class) must not fall back to "every kind". The subset run fails, listing it, until it's given a domain by hand. Pinned in Task 1 (`test_unshaped_property_fails`).
2. **A `dcterms:` property listed in an OSLC shape** must not gain a domain. Pinned in Task 1 (`test_foreign_properties_ignored`).
3. **The same property in two shapes** gets two `domainIncludes`, not one. Pinned in Task 1 (`test_property_in_two_shapes`).
4. **Earlier vocabularies' kinds don't change beyond empty OSLC groups.** `foaf:Person`'s `oslc-rm` group lists no properties. Pinned in Task 5, step 3.
5. **An `oslc:Any` or `oslc:Resource` range** must not become a `rangeIncludes`, which would demand a reference to a kind that doesn't exist. Pinned in Task 1 (`test_any_range_skipped`).

---

### Task 1: `subset.py` takes domains and ranges from OSLC shapes

**Files:**
- Modify: `tools/subset.py` (new config keys; docstring)
- Create: `tools/test_subset.py`, `tools/testdata/subset/{vocab.ttl,shapes.ttl,subset.yaml}`

**Interfaces:**
- Produces: `subset.yaml` keys used in Task 2:
  - `keep: all`: every subject in the namespace
  - `shapes: [source/x-shapes.ttl, …]`
  - `domains: {localName: [curie, …]}`: hand-assigned domains
  - `require-domain: true`
- Produces: `shape_triples(shapes_nt: list[tuple], ns: str) -> list[tuple]`, which returns N-Triples tuples `(prop, schema:domainIncludes|rangeIncludes, class)`

- [ ] **Step 1: Write the failing tests.** Use `unittest`. The fixture vocabulary is `http://example.org/v#` with classes `A` and `B` and properties `p` (in shapes A and B, `oslc:range` `v:B`), `q` (in shape A, `oslc:range oslc:Any`) and `r` (no shape). Shape A also lists `dcterms:title`.
  - `test_property_in_two_shapes`: the output has `v:p schema:domainIncludes v:A` and `v:p schema:domainIncludes v:B`.
  - `test_range_from_shape`: `v:p schema:rangeIncludes v:B`.
  - `test_any_range_skipped`: no `rangeIncludes` for `v:q`.
  - `test_foreign_properties_ignored`: no triple with subject `dcterms:title`.
  - `test_unshaped_property_fails`: with `require-domain: true`, `main()` exits non-zero and the message names `r`.
  - `test_hand_domain`: with `domains: {r: ["v:A"]}`, it passes and emits `v:r schema:domainIncludes v:A`.
  - `test_keep_all`: `keep: all` keeps `A`, `B`, `p`, `q` and `r`.
- [ ] **Step 2: Run** `.venv/bin/python -I -m unittest discover -s tools -p 'test_subset.py' -v`. Expected: the tests fail (unknown keys, or `shape_triples` undefined).
- [ ] **Step 3: Implement.** Read each shapes file with `riot --output=nt`. Find shapes by their `oslc:describes` / `oslc:property` / `oslc:propertyDefinition` / `oslc:range` triples (the property nodes are blank nodes or IRIs). Skip ranges `oslc:Any`, `oslc:Resource`, `oslc:LocalResource` and `rdfs:Resource`. When there's no usable `oslc:range` and `oslc:valueType` is an `xsd:` datatype, emit that as `rangeIncludes`. Append the derived triples after the kept triples, and add a header comment line: `# N triples derived from <shapes files> (schema:domainIncludes, schema:rangeIncludes).` A kept property counts as having a domain when it has `rdfs:domain`, a derived `domainIncludes` or a `domains:` entry. Add `schema` to `PREFIXES` if needed (it's already there). Make `main()` testable: the folder is an argument, and the test fixture's `subset.yaml` uses a relative `source`.
- [ ] **Step 4: Run** the same command. Expected: all 7 pass. Then rerun `.venv/bin/python -I tools/subset.py bibo` followed by `git diff --stat bibo/index.ttl`. Expected: no change.
- [ ] **Step 5: Commit** `feat(subset): domains and ranges from OSLC shapes, keep: all, require-domain`

### Task 2: The OSLC vocabularies

**Files:**
- Create: `oslc/`, `oslc-rm/`, `oslc-qm/`, `oslc-cm/`, `oslc-config/`, each with `source/<vocab>.ttl`, `source/<shapes>.ttl` (verbatim downloads) and `subset.yaml`. Then `index.ttl`, generated.
- Modify: `tools/prefixes.yaml` (five lines, after `eval`), `default/Namespace/index.yaml` (five `Namespace` documents)

**Interfaces:**
- Consumes: Task 1's `subset.yaml` keys
- Produces: `<ns>/index.ttl` for the five namespaces

- [ ] **Step 1:** Download the ten files (vocabulary and shapes for each). Check with `riot --validate`. Expected: no output for each file.
- [ ] **Step 2: Write each `subset.yaml`.**
  - RM, QM, CM and Config: `keep: all`, `ontology: true`, `members: true` (CM's state individuals), `shapes:` their own shapes file, `require-domain: true`.
  - `oslc` (Core): `keep:` `Discussion`, `Comment`, `discussedBy`, `discussionAbout`, `partOfDiscussion`, `inReplyTo`, `comment`, `shortId`, `shortTitle`, `modifiedBy`, `ImpactType`, `impactType`, its individuals (`ImpactFollowsLink`, `ImpactOppositeLink`, `SymmetricImpact`, `NoImpact`), and every `oslc:` term the other four vocabularies or shapes use as a range or domain (find them: `grep -ho 'core#[A-Za-z]*' oslc-*/source/*.ttl | sort -u`).
  - Domains the shapes don't give go in `domains:`. Use the vocabulary's main class (`Requirement`, `TestCase`, `ChangeRequest`, `VersionResource`, and `Discussion` / `Comment` for Core), and put a comment beside each saying why.
- [ ] **Step 3: Run** `for ns in oslc oslc-rm oslc-qm oslc-cm oslc-config; do .venv/bin/python -I tools/subset.py $ns; done`. Expected: each exits 0, with no unshaped properties and no dangling references left unexplained.
- [ ] **Step 4: Add the prefixes** `oslc: http://open-services.net/ns/core#`, `oslc-rm: http://open-services.net/ns/rm#`, `oslc-qm: …/qm#`, `oslc-cm: …/cm#`, `oslc-config: …/config#` to `tools/prefixes.yaml`, and the five Namespaces after `eval` in `default/Namespace/index.yaml`.
- [ ] **Step 5: Commit** `feat(oslc): OSLC Core subset, RM, QM, CM and Config with domains from shapes`

### Task 3: The `sdlc` vocabulary

**Files:**
- Create: `sdlc/index.ttl`
- Modify: `tools/prefixes.yaml` (`sdlc: https://chthonios.org/ns/sdlc#`), `default/Namespace/index.yaml`

**Interfaces:**
- Consumes: the OSLC classes from Task 2, plus `prov`, `foaf`, `skos`, `bcp14`, `dcterms`
- Produces: every term in the spec's `sdlc` tables, with the names exactly as written there. That includes `Target` and `target` from the Validation section, and `atRevision`, `pattern`, `arguments`, `operand`, `operands`, `negates`, `quality`, `constraintType`, `strength`, `coverage`, `concerns`, `findingType`, `decisionContext`, `option`, `chose`, `consequence`, `decisionStatus`, `extends` and `baseline`.

- [ ] **Step 1: Write `sdlc/index.ttl`** in the style of `eval/index.ttl`:
  - The ontology header uses `vann:preferredNamespacePrefix "sdlc"` and `owl:versionInfo "1.0.0"`.
  - Every class and property gets an `rdfs:label` and an `rdfs:comment`, plus the `rdfs:domain` and `rdfs:range` from the spec. Where the spec gives several domains (`sdlc:target`), use `schema:domainIncludes`.
  - `sdlc:operands` has range `rdf:List`. `sdlc:pattern`, `sdlc:arguments` and `sdlc:atRevision` are `owl:DatatypeProperty` with an `xsd:string` range.
  - The schemes are `QualityScheme` (the eight ISO/IEC 25010 characteristics), `ConstraintScheme`, `LanguageScheme` (java, python, typescript, javascript, ruby, go, csharp, kotlin, swift), `ResultScheme` (passed, failed, skipped, error), `DecisionStatusScheme`, `FindingScheme` (4 broader concepts and the 15 narrower ones, with `skos:broader`), `CoverageScheme` and `MethodologyScheme`. Each concept has `skos:prefLabel@en`, `skos:notation` and `skos:definition@en`, following `eval:BasisScheme`.
- [ ] **Step 2: Run** `riot --validate sdlc/index.ttl`. Expected: no output.
- [ ] **Step 3: Run** `riot --output=nt sdlc/index.ttl | grep -o 'chthonios.org/ns/sdlc#[A-Za-z-]*' | sort -u > /tmp/sdlc-terms`. Check that each name from the Interfaces list above is in it.
- [ ] **Step 4: Commit** `feat(sdlc): software delivery vocabulary`

### Task 4: The `eval` corpus terms and the `authenticated` basis

**Files:**
- Modify: `eval/index.ttl`, `services/eval/eval_service/model.py:51-55`, `services/eval/tests/test_score.py`

**Interfaces:**
- Produces: `eval:Corpus`, `eval:genre`, `eval:GenreScheme` (12 concepts, as in the spec), `eval:AccessScheme` (`open`, `closed`), `eval:Session`, `eval:connectedTo`, `eval:againstCorpus`, and `eval:authenticated` in `eval:BasisScheme`
- Produces: `Method.default()` version `"1.3.0"`, `bases["authenticated"] == 0.75`

- [ ] **Step 1: Write the failing tests** in `test_score.py`:
  - `test_authenticated_base`: `Method.default().bases["authenticated"] == 0.75` and `Method.default().version == "1.3.0"`.
  - `test_authenticated_is_veracity`: one `authenticated` evidence (source key `jira:PROJ-1`) supporting a Statement gives `veracity == 0.75` and `fidelity == 0`. Follow the existing `ev()` / `run()` helpers.
- [ ] **Step 2: Run** `cd services/eval && .venv/bin/pytest tests/test_score.py -q`. Expected: the 2 new tests fail.
- [ ] **Step 3:** Add `"authenticated": 0.75` to the bases and bump the version to `1.3.0`. Leave `FIDELITY_BASES` unchanged. Add the vocabulary terms to `eval/index.ttl`, after the Basis section, following the spec's `eval` table. `eval:Corpus` has `rdfs:subClassOf dcmitype:Collection, prov:Entity`, and `eval:Session` has `rdfs:subClassOf prov:Activity`. `eval:connectedTo` has the range `dcat:DataService`.
- [ ] **Step 4: Run** the full eval suite (`.venv/bin/pytest -q`) and `riot --validate eval/index.ttl`. Expected: everything passes, with no output from riot.
- [ ] **Step 5: Commit** `feat(eval): typed corpora, sessions and the authenticated basis (method 1.3.0)`

### Task 5: Regenerate the context base

**Files:**
- Modify: `README.md` (the `ALL` and `VOCABS` lists), `AGENTS.md` (`VOCABS`)
- Generated (don't edit): every `<ns>/resources.yaml`, `CustomResourceDefinitions.yaml`, `ref-schemas.yaml`, `classes.yaml`, `properties.yaml`, `instances.yaml` and `statements.yaml`

**Interfaces:**
- Consumes: Tasks 2 to 4
- Produces: the load order `… bibo eval oslc oslc-rm oslc-qm oslc-cm oslc-config sdlc`

- [ ] **Step 1:** Extend `ALL` and `VOCABS` in `README.md` and `AGENTS.md` with the order above.
- [ ] **Step 2: Run** the README pipeline steps 0 to 4 for every vocabulary (the subsets for bibo and the OSLC five, the untyped pass, kinds, Statements, then `validate.py .`). Expected: `validate.py` reports no errors.
- [ ] **Step 3: Check the isolation.** In `foaf/CustomResourceDefinitions.yaml`, the `Person` kind's `oslc-rm` group has `additionalProperties: false` and no `properties`. `oslc-rm`'s `Requirement` kind lists `validatedBy`, `elaboratedBy` and the other shape-derived properties. `git diff --stat` on the earlier vocabularies shows CRD growth only: run `git diff -U0 foaf/CustomResourceDefinitions.yaml | grep '^+' | grep -v 'oslc\|sdlc\|additionalProperties\|description\|type: object\|^+++' | head`, and expect no output.
- [ ] **Step 4: Commit** `build: regenerate the context base with OSLC and sdlc`

### Task 6: Served documents

**Files:**
- Create: `oslc/index.md`, `oslc-rm/index.md`, `oslc-qm/index.md`, `oslc-cm/index.md`, `oslc-config/index.md`, `sdlc/index.md`
- Modify: `context/index.md` (table rows, in the load order of Task 5), `eval/index.md` (corpora, sessions, `authenticated`)

- [ ] **Step 1: Write each `index.md`** in the OKF front-matter style of `eval/index.md`. Each OSLC page states:
  - the specification's own prefix (`oslc_rm`)
  - what was kept, for Core
  - that the `schema:domainIncludes` and `schema:rangeIncludes` statements were derived from the named OASIS shapes file

  `sdlc/index.md` explains the versioning rule, immutable clauses, `operand` against `operands`, trace links between versions, findings and targets, with one short YAML example.

  No build notes. Every page links `../context/index.md`.
- [ ] **Step 2: Fill the counts** in the `context/index.md` rows: `grep -c '^kind: Statement' <ns>/statements.yaml` and the number of kinds in each `CustomResourceDefinitions.yaml`.
- [ ] **Step 3: Check the links.** `grep -o '](\.\./[^)]*)' <ns>/index.md` for each page resolves to an existing `<ns>/index.md` or `index.ttl` in the repository.
- [ ] **Step 4: Commit** `docs(sdlc, oslc): namespace documents`

### Task 7: The worked example

**Files:**
- Create: `sdlc/examples/example.yaml`
- Modify: `tools/validate.py:41` (add the file to the example list)

- [ ] **Step 1: Write the example** in namespace `sdlc-demo`. It holds:
  - business requirement `br-1` (concept) and its version `br-1-v1` (`oslc-config` `VersionResource` type statement, `dcterms:isVersionOf`, `oslc-config:versionId "1"`, `sdlc:strength` → `bcp14` MUST)
  - story `us-1-v1` with `sdlc:asA`, `sdlc:iWant` and `sdlc:soThat`, and `oslc-rm:elaborates br-1-v1`
  - two criteria, `ac-1-v1` and `ac-2-v1`, whose `sdlc:given` is the same clause `c-i-clicked-login`. `ac-2-v1`'s `sdlc:when` is an `AllOf` with two `sdlc:operand` Statements
  - step pattern `sp-i-clicked-string` ("I clicked {string}"), with the clause `sdlc:instantiates` it
  - step definition `sd-clicked-java-a1b2c3` (`sdlc:implements`, `sdlc:language` java, `sdlc:target` `t-java`)
  - test case `tc-1` (`oslc-qm:validatesRequirement ac-1-v1`) and test result `tr-1` (`oslc-qm:status` → `sdlc` passed, `sdlc:atRevision "a1b2c3"`)
  - a Finding `f-1` (`sdlc:findingType` `vague-term`, `sdlc:concerns br-1-v1`)

  Every Statement carries a `context:status` of `candidate`. Copy each reference from `terms get` output, never from memory.
- [ ] **Step 2: Run** `.venv/bin/python -I tools/validate.py .`. Expected: no errors, including for `sdlc/examples/example.yaml`.
- [ ] **Step 3: Commit** `test(sdlc): worked example of a version-pinned trace`

### Task 8: Apply to a separate instance (needs the user)

- [ ] **Step 1: Ask the user** for the separate instance's base URL, `SEP` (an empty chthonios with `document.stores.default.max.size` ≥ 20,000,000). Don't continue without it.
- [ ] **Step 2: Run** the AGENTS.md load sequence with `BASE=$SEP` and the new `VOCABS`, then apply `sdlc/examples/example.yaml`.
- [ ] **Step 3: Run the acceptance query.** `curl -s "$SEP/namespaces/sdlc-demo/statements?apiVersion=context.chthonios.org/v1&w=predicate%20=%20owl.chthonios.org/v1/sdlc/ObjectProperty/given&w=object%20=%20<clause ref>"` returns both `ac-1-v1` and `ac-2-v1`. Take the clause ref's form from the earlier queries in `corpus-to-statements` SKILL.md, line 287.
- [ ] **Step 4: Check the counts.** For each new namespace, the Statement count on `$SEP` equals its `grep -c '^kind: Statement' <ns>/statements.yaml`.
- [ ] **Step 5: Report** to the user and ask whether to apply to the shared service. Only on a yes: run the same sequence with the default `BASE` (every kind is re-applied), upload the documents, then `tools/views.py --publish`.

### Task 9: `corpus-to-statements`: corpora in the graph, access and the authenticated pass

**Files:**
- Modify: `.claude/skills/corpus-to-statements/eval.md` (the "Web evidence" section and the evidence table), `SKILL.md` (Phase 0)

- [ ] **Step 1: Edit `eval.md`.** Access is `open` by default and `closed` only when the ontologist says so. Delete the classification table and the "classify from the text" paragraph. The corpus is an `eval:Corpus` (its members `dcterms:hasPart`, each with `eval:genre` and `dcterms:accessRights`). The session is an `eval:Session` with `prov:wasAssociatedWith` its driver, and `eval:connectedTo` one `dcat:DataService` per authenticated MCP connector available. Add a row for the authenticated pass, basis `authenticated`: research through the session's connectors, cite the item's URL or key as `dcterms:source`, and on a missing connector ask the ontologist to connect one, never falling back to the web. The bases line lists `authenticated`.
- [ ] **Step 2: Edit `SKILL.md` Phase 0.** Record the corpus and session as resources, not `plan.yaml` fields. Ask the ontologist only whether any member is closed.
- [ ] **Step 3: Check** that `grep -n "unclear\|access_reason" .claude/skills/corpus-to-statements/*.md` gives no output.
- [ ] **Step 4: Commit** `docs(corpus-to-statements): corpora and sessions in the graph, authenticated research, open by default`

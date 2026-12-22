# BACM Vocabulary Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add OMG BACM 1.0 to the pack as eight vocabularies, complete and validated, ready for the next release.

**Architecture:** One unchanged OMG source file is split into eight `index.ttl` files by `tools/subset.py`. The existing generators do the rest. One new `subset.yaml` setting names the two blank axioms.

**Tech Stack:** Turtle, Jena riot, Python 3 with PyYAML, Groovy, Node.js 20+.

**Spec:** [Approved design](../specs/2026-12-22-bacm-vocabulary-design.md)

## Global Constraints

- Work in the worktree `.worktrees/bacm/chthonios-context`, branch `bacm`. **Never push it.** The licence gate is Craig's.
- Follow [AGENTS.md](../../../AGENTS.md). Never edit generated files. Apply nothing to a server.
- Source SHA-256: `40383c7cb860fd6516767f8f2b356fd46a8ed42d01148ae4225579228e89d2fe`.
- Vocabulary order: `bacm, bacm-smm, bacm-sgy, bacm-cap, bacm-prd, bacm-prc, bacm-cus, bacm-org`, before `togaf`. 45 in all.
- Wording that isn't OMG's is marked as the context pack's.

## Review Focus

1. A term or triple is lost in the split: the eight files together hold every source triple (task 2).
2. A `name-nodes` entry matches no node or several: `subset.py` stops with a message (task 1).
3. `target` means a class in `bacm-cus` and a property in `bacm-org`: each keeps its own IRI and kind (task 2).
4. A relationship points at the wrong kind of thing: validation rejects it (task 3).
5. A reader queries `Capability` without `apiVersion` and gets `eai`'s: the page's queries all give it (task 3).

---

### Task 1: Name blank nodes in `subset.py`

**Files:** Modify `tools/subset.py`, `tools/test_subset.py`.

**Interfaces:** Produces the `subset.yaml` setting `name-nodes: [{type: <CURIE>, member: <IRI>, name: <local name>}]`. It
renames the one unreferenced blank node of that `rdf:type` whose `owl:members` list holds `member` to
`<namespace><name>`, and keeps it.

- [ ] **Step 1: Write the failing tests** in a new class `NameNodes`, with a small Turtle source in a temporary folder:

```python
# source: v:A, v:B, v:C a owl:Class . [] a owl:AllDisjointClasses ; owl:members (v:A v:B) .
def test_names_the_axiom(self):
    lines = self.run_nodes([{"type": "owl:AllDisjointClasses", "member": V + "A", "name": "disjoint-ab"}])
    self.assertTrue(any(l.startswith(f"<{V}disjoint-ab> ") and "AllDisjointClasses" in l for l in lines))
    self.assertEqual(sum("#first>" in l for l in lines), 2)

def test_no_match_stops(self):
    with self.assertRaisesRegex(SystemExit, "disjoint-c: 0 nodes match"):
        self.run_nodes([{"type": "owl:AllDisjointClasses", "member": V + "C", "name": "disjoint-c"}])
```

- [ ] **Step 2:** Run `.venv/bin/python -I -m unittest discover -s tools -p 'test_subset.py'`. Expect both to fail.
- [ ] **Step 3: Implement** `name_nodes(triples: list[tuple], ns: str, entries: list[dict]) -> list[tuple]`, called in
  `main` straight after `read_nt`. Any match count but one exits with `<name>: <n> nodes match`. Also exit if the new IRI is already a
  subject. Document the setting in the docstring.
- [ ] **Step 4:** Run the tests again. All pass. For `bibo` and the five `oslc*` folders, run `subset.py` and check
  `git diff --exit-code -- '*/index.ttl'`.
- [ ] **Step 5:** Commit `feat(tools): name blank axioms in a subset`.

### Task 2: Source, vocabularies and generated files

**Files:** Create `bacm/source/dtc-2023-05-06.ttl`, `bacm/iris.yaml`, `subset.yaml` in each of the eight folders, and
`tools/test_bacm.py`. Modify `tools/prefixes.yaml`, `vocabularies.yaml`, `default/Namespace/index.yaml`,
`installer/test/plan.test.js`, `docs/change-a-vocabulary.md`. Generate the rest.

**Interfaces:** Consumes `name-nodes`. Produces the eight vocabularies.

- [ ] **Step 1: Write the failing tests.** In `plan.test.js`, change the count to `45` and assert that the eight names, in
  order, come just before `togaf`. In `tools/test_bacm.py`:

```python
def test_source_is_unchanged(self):     # hashlib.sha256 of the source equals the constraint above
def test_nothing_is_lost(self):         # triples without a blank node: source set == union of the eight index.ttl sets
def test_triple_count(self):            # riot count: the eight files total 3271, as the source does
def test_kinds(self):                   # {'bacm':13,'bacm-smm':4,'bacm-sgy':20,'bacm-cap':40,'bacm-prd':17,'bacm-prc':5,'bacm-cus':19,'bacm-org':20}
def test_target_keeps_both_meanings(self):  # classes.yaml in bacm-cus and properties.yaml in bacm-org each name `target`
def test_axioms_are_loaded(self):       # bacm/instances.yaml has disjoint-abstracts and disjoint-elements, kind AllDisjointClasses
```

- [ ] **Step 2:** Run both test files. Expect failures for missing folders and a count of 37.
- [ ] **Step 3:** Copy the source from `~/Downloads` and check its hash. Each `subset.yaml` has `source`
  (`../bacm/source/dtc-2023-05-06.ttl` outside `bacm`), `namespace` and `keep: all`. `bacm/subset.yaml` adds
  `keep-iris: [http://www.omg.org/spec/BACM/20230601/]` and `name-nodes`: member `BACM_Model/AbstractThing` is
  `disjoint-abstracts`, member `BACM_Model/BACMRelation` is `disjoint-elements`. `bacm/iris.yaml` maps
  `http://www.omg.org/spec/BACM/20230601/` to `bacm:BACM`. Add the prefixes, vocabularies and namespaces.
- [ ] **Step 4:** Add the eight folders to the subset loop in `docs/change-a-vocabulary.md`, then run its whole
  Regenerate section. In steps 2 to 4, vocabularies don't depend on each other within a step, so run up to four at once.
- [ ] **Step 5:** Review the diff outside `bacm*`. Expect only new `bacm*` groups in kinds, and `bacm*` kinds added to
  references that accept any resource. Anything else, stop and report.
- [ ] **Step 6:** Run both test files and `tools/validate.py .`. All pass, no `UNEXPECTED`, no duplicate names or `$id`s.
- [ ] **Step 7:** Commit `feat(bacm): add OMG BACM 1.0 as eight vocabularies`.

### Task 3: Pages and a worked example

**Files:** Create `index.md` in the eight folders and `bacm/examples/capability.yaml`. Modify `tools/validate.py`,
`context/index.md`, `README.md`, `AGENTS.md`, `installer/README.md`, `docs/files.md`, `installer/test/plan.test.js`.

- [ ] **Step 1: Write the failing checks.** In `plan.test.js`, the `documents` step holds `index.md` and `index.ttl` for
  each of the eight. In `tools/validate.py`, following its existing example checks: the example is valid, and the same
  `scopes` with a `Customer` as `to_scopes` is invalid.
- [ ] **Step 2:** Run them. Expect failures for the missing files.
- [ ] **Step 3:** Write the example: a `Capability`, a `BusinessObject` and a `scopes` joining them, with `from_scopes`
  the business object and `to_scopes` the capability, as the ranges require. Include every property the kinds require.
- [ ] **Step 4:** Write the pages by [the rules for served pages](../../files.md#pages-that-the-server-serves), modelled on
  `bibo/index.md`: what it covers, what's deployed with counts and queries, notes. The `bacm` page adds the relationship
  pattern, how to read names such as `to_implements_5`, the missing property definitions, our two axiom names, the shared
  kind names, and OMG's copyright notice with a link to its terms. Take counts from the generated files.
- [ ] **Step 5:** Add eight rows to `context/index.md` and a **Business architecture** row to the README's table. Correct
  the vocabulary count to 45 in `README.md`, `AGENTS.md` and `installer/README.md`. Say in the README's licence section
  that BACM's text is OMG's and not under MIT. Add BACM to the generated and source rows in `docs/files.md` and to the
  generated `index.ttl` rule in `AGENTS.md`.
- [ ] **Step 6:** Run the checks again, and check that every relative link on the new pages resolves.
- [ ] **Step 7:** Commit `docs(bacm): describe the BACM vocabularies`.

### Task 4: Prove the pack installs

- [ ] **Step 1:** Run these side by side: `validate.py .`, `validate-profiles.py`, the `tools` unit tests,
  `deploy/eval/test_render.py`, `groovy tools/test-eval-expressions.groovy`, and `npm test` in `installer/`.
- [ ] **Step 2:** `npm run bundle`, then `node installer/scripts/check-bundle.js`. Record the size of `npm pack --dry-run`
  against 0.1.8. Check that `source/` and `examples/` aren't in it.
- [ ] **Step 3:** `npm run test:integration`, on its own disposable server. Compare its time with `main`.
- [ ] **Step 4:** Request a code review, fix what it finds, and commit.
- [ ] **Step 5:** Update the board and index in `chthonios-session-work` with the commits. State the licence decision as
  the one thing left before a push. Leave the version alone: the release sets it.

**When General Agents merges:** whichever branch is second takes both sources, then regenerates everything. Never merge
generated files by hand.

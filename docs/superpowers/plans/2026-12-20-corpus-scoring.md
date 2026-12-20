# Corpus scoring implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Eval reports what an ingest covered, accepts a rule only as a whole, and never shows "not checked" as 0.

**Architecture:** Eval reads the ledger that stage 1 stores beside each source and writes one `CorpusAssessment` per corpus. The evidence arithmetic keeps its shape but follows the kind of each source through chains. A second pass holds back every Statement of a claim if one of them fails.

**Tech stack:** Python 3.12, Turtle and the Groovy generators, Node 20 for the skills repository. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-20-corpus-fidelity-design.md`, stage 2.

## What the handbook run added

The first real ingest (20 December 2026) found two problems the design didn't have.

1. **A rule can be accepted without its "must not".** All 10 strengths were `insufficient` while the rest of each rule was `auto-accepted`. Task 2 fixes this.
2. **A negative can't be stored.** "Mr. Reed does not approve waivers" was deferred, though `owl:NegativePropertyAssertion` is a loaded kind. Task 6 fixes this.

It also showed that an agent can raise a score by relabelling its evidence. Arithmetic can't detect that. The backward check in stage 3 does. Task 3 only catches a quotation that isn't in the source.

## Global constraints

- Eval calls no model, and Chthonios is the only service it calls.
- The same stored records always give the same figures.
- A value with nothing behind it is left out of the resource, never written as 0.
- Eval never changes a status that a person set.
- Generated files are regenerated, never edited. New terms go in `eval/index.ttl`.
- The method becomes `default` 2.0.0. Assessments from 1.3.0 stay readable.

## Review focus

1. A ledger for an older version of its source. Report it as out of date, and don't count it.
2. A corpus with no ledger. Every figure is unknown. It isn't 0% or 100%.
3. Competing types share one claim, and one is meant to lose. They must not hold each other back.
4. A claim whose Statements are still being written. The gate must settle once the last one is scored, in any order.
5. A namespace with thousands of Statements. Read each graph once for a rescore, not once for each Statement.

## Tasks

### Task 1: Follow the kind of source through chains

**Files:** `services/eval/eval_service/score.py`, `model.py`, `rescore.py`; tests beside them.

**Produces:** `Result.fidelity: float | None`, `Result.veracity: float | None`.

- [x] Test: corpus evidence (0.6) supported by a web page gives fidelity 0.6, not 0.84, and a veracity above 0.
- [x] Test: web evidence alone gives `fidelity is None`. Refuted corpus evidence gives `fidelity == 0.0`.
- [x] Test: with one kind of source, every 1.3.0 result is unchanged.
- [x] Count a source towards fidelity or veracity by its own basis, at every depth. Leave the overall score as it is.
- [x] Leave `fidelity` or `veracity` out of the Assessment when it is `None`.
- [x] Run `.venv/bin/pytest -q`, then commit.

### Task 2: Accept a claim as a whole, and only for fidelity

**Files:** `services/eval/eval_service/rescore.py`, `score.py`; `tests/test_rescore.py`.

**Consumes:** `Result.fidelity` from task 1.

- [x] Test: of four Statements with one `context.chthonios.org/claim`, one scores 0.71. All four are `insufficient`, and each Assessment's comment names the one that failed.
- [x] Test: when the weak one later passes, all four become `auto-accepted`, whichever is rescored last.
- [x] Test: `rdf:type` Statements are never grouped by claim.
- [x] Test: the same claim ID in two graphs makes two groups.
- [x] Test: three web pages and no corpus evidence no longer give `auto-accepted`.
- [x] Test: a Statement that a person accepted keeps its status when its group is held back.
- [x] Group by `spec.context` and the claim annotation. `auto-accepted` needs fidelity of at least 0.85 and every member to pass.
- [x] Read each graph once for a namespace rescore. Commit.

### Task 3: Check quotations, access and corpus version

**Files:** `services/eval/eval_service/client.py`, `rescore.py`, new `corpus.py`; tests.

**Produces:** `Client.document(ns, name) -> bytes | None`; `corpus_of(ns) -> Corpus | None` with its version, access and sources.

- [x] Test: `corpus-verbatim` evidence whose quotation isn't in any source of the corpus counts as `corpus-inferred`, and the Assessment says so. White space and case don't matter.
- [x] Test: if the source can't be read, nothing is downgraded and the Assessment says the quotation is unchecked.
- [x] Test: `web` evidence on a closed corpus counts for nothing, and the Assessment says why.
- [x] Test: the Assessment has `eval:againstCorpus` when the namespace has one current corpus version, and omits it otherwise.
- [x] Implement, then commit.

### Task 4: Assess the corpus

**Files:** `eval/index.ttl`, `eval/index.md`, the generated `eval/` files; `services/eval/eval_service/corpus.py`; tests.

**Produces:** kind `CorpusAssessment`, named `<corpus>-assessment`, with `unitsCaptured`, `unitsClaimed`, `unitsSkipped`, `unitsGap`, `unitsUnexamined`, `accountedFor`, `completeness`, `skipRate`, `statementsHeld`, `agentChecks` and one `CorpusGap` for each gap.

- [x] Test: the handbook ledger (19 claimed, 4 gap, 0 skipped) gives `accountedFor` 0.826, `skipRate` 0 and no `completeness`.
- [x] Test: with no ledger, or one whose SHA-256 differs from the stored source, there are no figures and the comment says which source is the problem.
- [x] Test: `agentChecks` is `not-run` until a unit is `captured`. A missing check is reported, not skipped silently.
- [x] Test: running it twice on the same records writes the same resource, apart from its time.
- [x] Add the terms and regenerate. Assess the corpus at the end of every namespace rescore. Commit.

### Task 5: Guarded access

**Files:** `eval/index.ttl`, `eval/index.md`; in the agents repository `src/tools/query.js`, `bin/cli.js`, `skills/ingest/eval.md`, `docs/cli.md`; tests.

**Produces:** concept `eval:guarded`; `chth-ctx query-check --source FILE --entities FILE [--allow NAME] --log FILE QUERY`, which exits with 1 and the reason if the query may not be sent.

- [x] Test: it refuses four or more consecutive words from a source, an entity's name or mention, an amount, and an email address.
- [x] Test: it allows `ISO 27001 supplier access control`, and a name given with `--allow`.
- [x] Test: every query is logged with its result, including refused ones.
- [x] Say in the skill and its page that a revealing paraphrase can still pass, which is why `closed` stays.
- [x] Commit.

### Task 6: Store negatives and strengths

**Files:** agents repository `skills/ingest/patterns.md`, `SKILL.md`; `src/tools/check.js`; tests. Bench repository `expected.yaml`.

- [x] Replace "RDF has no negation" with an `owl:NegativePropertyAssertion`: its source, property and target are three Statements of one claim, so task 2 accepts them together or not at all.
- [x] Test: `check` fails if a claim with modality `negated` has an ordinary Statement with that same subject, predicate and object.
- [x] Lower-case "must", "should" and "may" in a policy are strengths the text states. Quote them as `corpus-verbatim`, and don't refute them for being lower case.
- [x] Commit.

### Task 7: Repeat the handbook run

- [x] Run the ingest again on one throwaway server, with the new eval image and skills.
- [x] Compare it with the first run: 23 of 23 facts stored, no rule accepted without its strength, 4 gaps reported by eval.
- [x] Update `services/eval/README.md` and the served pages. Run every check in `AGENTS.md`.

**Result.** The second run stored 22 of 23 facts: the skill deferred "otherwise payment may be late", and never asked eval
for the corpus assessment. With both fixed in the skill, a third run stored 23 of 23. Eval accepted no claim in part and
reported both planted gaps, with completeness unknown. The same document was used to find and to check the fixes, so it
doesn't show how the skill does on an unseen one.

## Not in this stage

Completeness stays unknown, and a swapped "respectively" still passes. Both need the agent checks in stage 3.

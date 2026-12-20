# Corpus fidelity, stage 3: check meaning (partial plan)

**Status:** paused on 20 December 2026, before any work. These are working notes and a partial plan. Nobody has approved
them as a plan. Settle the open questions, then write the detailed tasks.

**Spec:** [corpus fidelity design](../specs/2026-12-20-corpus-fidelity-design.md). Stage 4 is in
[its own notes](2026-12-20-corpus-trust.md).

Each item below is marked by where it comes from:

- **Decided**: Craig said so
- **Design**: in the spec
- **Proposed**: a suggestion that nobody has agreed yet

## Goal

Find out whether the agent understood what it quoted. Code already shows that each part of a source was dealt with and
that each quotation is real. Nothing yet shows that a claim says what its passage says, or that nothing was left out.

**Done when** (Design): detection is reported for each kind of damage, and completeness on the awkward corpus is measured
before and after repair.

## Where things stand

Stages 1 and 2 are merged and released: `@chthonios/context` 0.1.7, `chthonios/context-eval` 0.1.7 and
`@chthonios/context-agents` 0.1.12.

| Piece | Today |
|---|---|
| Ledger | `check --ledger` writes one for each source version. The ingest uploads it as `<file>.<first 8 of SHA-256>.ledger.json` |
| Units | `claimed` is the best state that code gives. Eval already counts `captured`, but nothing sets it |
| Eval method | `default` 2.0.0. Accepts a claim as a whole, on fidelity alone |
| `CorpusAssessment` | Has `agentChecks` (`not-run`, `partial`, `complete`) and leaves out `completeness` until a unit is `captured` |
| Backward check | The agents server has a task that does most of it. See below |
| Forward check | Nothing |

### Results so far

The handbook in `chthonios-context-bench/corpora/awkward-prose` has 23 expected facts and 2 planted gaps. Each run used
Opus 5.5 and cost between $2.29 and $2.64.

| | Run 1 | Run 2 | Run 3 |
|---|---:|---:|---:|
| Facts stored | 22 | 22 | 23 |
| Statements accepted | 88 of 108 | 112 of 117 | 101 of 111 |

Run 1 used the old scoring. The rules were tuned on this document between runs, so it no longer shows how the skill does
on an unseen one. Its "except in emergencies" sentence is also an example in the skill.

### Weaknesses that this stage must close

- **One quotation is enough.** A single `corpus-verbatim` quotation scores 0.9, and acceptance starts at 0.85. A swapped
  "respectively" would pass.
- **The agent can raise its own score.** In run 2 it refuted its own reading of "its agent", then countered that
  refutation. Nine Statements went from insufficient to accepted with no new source.
- **The agent reviews itself.** No run had an independent reader. `reviewer.md` describes one, but stores no verdict.

### What the agents server already does

Read on 20 December 2026 at `9e3d059`: `docs/named-tasks.md`, `examples/tasks/evidence-check/SKILL.md`.

- A request is an Event that names a task and one Statement. The result is an Event too. A task is a released kit Skill
  named `task-<name>`, with one persona, so a new one needs no redeploy.
- `task-evidence-check` answers `entailed`, `overstated`, `unsupported` or `contradicted`. These are the design's backward
  verdicts. It runs three times, and gives `unsure` when the runs split on accepting.
- With `deepseek-v4.1-flash` it caught 10 of 10 for each of six kinds of damage, and accepted 20 of 20 rewordings. The
  rule was changed after the first run, so part of that is tuning. Held-out sets on obligation and on verbs also passed.
- All of those passages are short and clear, and each claim was one sentence stored as a description.
- `corpora` lists the only namespaces whose Statements may go to the model provider.

| Limit | Why it matters here |
|---|---|
| It takes one Statement | Our claims are spread over several. See decision 1 |
| It sees the claim and its quotation, not the context units | An exception in a lead-in can't be checked |
| Labels aren't looked up | Names such as `provision-notify-trust` are hard to judge |
| `daily` defaults to 50 model calls, and a restart resets it | One ingest needs more. See cost |
| Delivery is best effort, and waiting work is lost on restart | Work must be found from the ledger, not from events |
| Only one instance can run | Two could both do the same request |

## Decisions already made

1. **Decided:** `eval:auto-accepted` means faithful to the source. Veracity comes later.
2. **Decided:** the ingesting agent never judges its own completeness.
3. **Decided:** the ledger lives on the server beside its source.
4. **Decided:** the agents server is part of every deployment. Its absence is a fault. Eval notes it, and doesn't fail.
5. **Decided:** decision models come last, in stage 5.
6. **Design:** both checks run in fresh sessions that can't see the extractor's reasoning, and work from the Statements
   instead of the claim text.
7. **Design:** use a frontier model for both checks. The existing task was measured on a smaller one. See question 2.
8. **Design:** eval calls no model. It counts stored verdicts, and the same verdicts always give the same score.
9. **Design:** agreement between models is never independent evidence. Repeated runs show only that a model is steady.
10. **Design:** repair stops when a pass finds nothing new, or after three passes. What is left becomes a `gap`.
11. **Design:** if the checks don't run, completeness is unknown and nothing is accepted automatically.

12. **Decided:** the checks and the repair loop work on any corpus, including one ingested before ledgers. For an old
    corpus, list the units of its source and match the stored quotations to them. Never ingest it again from scratch,
    because that would lose its review decisions.
13. **Decided:** reconcile stays as it is, for new versions of a source.

## Proposed shape

1. **Judge a claim, not a Statement.** The handbook stores "Except in emergencies, suppliers must notify the Trust within
   2 days" as six Statements. Each is entailed alone, even if the one with the exception is missing. Group them by the
   `context.chthonios.org/claim` annotation, as eval does, and put the group into words using labels.
2. **Render with code.** A model that writes the sentence could repair or hide a fault. Show the rendering in the verdict.
3. **Give the checker the context units** that the claim cites, and the section heading.
4. **Store each verdict with what it judged:** the source SHA-256, unit ID, each Statement's name and revision, the
   question, answer, votes, model, model version, prompt digest, skill version and time. A verdict stops counting when
   any of these inputs changes.
5. **Keep verdicts out of the ledger.** `check` writes the ledger again on each run, which would erase them. Eval works
   out `captured` from a `claimed` unit and a current passing forward verdict.
6. **The forward check returns a list.** For each omission: the kind (fact, condition, exception, date, party, modality)
   and the words in the unit that show it. Code rejects an omission whose words aren't in the unit.
7. **Find work by reading.** Compare the ledger and Statements with the stored verdicts, and ask for what is missing. An
   event only prompts a look.
8. **Turn on the stricter gate last.** Run the checks beside today's gates first, and report where they disagree.

## Work by repository

| Repository | Work |
|---|---|
| `chthonios-context` | Verdict vocabulary. Eval method 3.0.0: count verdicts, work out `captured`, completeness and fidelity, apply the gate. Served pages |
| `chthonios-context-agents-server` | Claims and units as task inputs, the sweep for unchecked work, stored verdicts, a limit for each corpus |
| `chthonios-context-agents` | The forward task skill, changes to the evidence check, the repair loop in the ingest skill |
| `chthonios-context-bench` | Damaged and equivalent graphs |

`chthonios` probably needs no change. Nobody has checked that against a detailed plan.

## Tasks, in order

Each task still needs its files, interfaces and tests written out.

### Task 1: Agree the verdict

Everything else reads or writes it. Settle questions 3 and 4, then add the terms to `eval/index.ttl` and regenerate.

- A verdict for another source version, or for an older Statement revision, doesn't count
- A verdict records enough to show how it was reached after the model has gone

### Task 2: Build the damaged graphs

Start from a correct graph of the handbook and of at least one unseen document. Damage the **Statements**, not a
sentence. Write the equivalents before the first run, and set the pass mark first.

| Damage | Which check should catch it |
|---|---|
| Dropped list item, whole claim missing | Forward |
| Dropped exception or condition | Both |
| "must" changed to "should" | Backward |
| Widened date or scope | Backward |
| Swapped parties, such as a crossed "respectively" | Backward |
| Added detail | Backward |
| Lost negation | Both |

Report each kind alone. An average hides a checker that never sees a lost exception. Include correct graphs that are
modelled differently, because a check that rejects those can't be used.

### Task 3: Backward check on claims

Extend `task-evidence-check` to take a claim, its rendering and its context units. Run the existing damage sets again, to
show that nothing got worse, then the new graphs.

### Task 4: Forward check

A new task that takes one unit, its context and the rendered claims that cite it. This is the harder check, because it
has to notice an absence. Measure false alarms as well as misses: each false alarm costs a repair pass.

### Task 5: Eval counts the verdicts

Add completeness, the number of Statements unchecked, and `agentChecks`. Report disagreements with today's gate without
changing it. Leave rates marked "uncalibrated" until a checker's error rates are measured. The correction formula is in
the spec.

### Task 6: Repair

The ingest skill reads the failures, corrects the claims and asks for another check of what changed. Test that it stops
after three passes, that leftovers become gaps, and that the extractor can't write or remove a verdict.

### Task 7: Turn on the gate, and measure

Accept a Statement only if its claim passes the backward check and its units are `captured`. Measure completeness before
and after repair on the handbook and on an unseen document.

### Task 8: Tidy an older corpus

A separate command for a corpus split into topic graphs. It uses no model, and previews its changes first.

- Move each Statement and its status into the corpus graph, keeping its name, evidence, current status and history.
- Record its section in `context.chthonios.org/source`. Where a topic graph names one document part, use that. Otherwise
  find the quotation in the source, and leave anything unclear for a person.
- Leave graphs of reported claims where they are.
- Write a baseline at the end, so that reconcile can work on the corpus.

Try it on a copy of `common-sense-vbvz0j` on a demo server first. Check that its gates are the same before and after.

## Cost

Run 3 had 33 claims with Statements and 23 units. At three runs each, one full pass is about 170 model calls
(99 backward, 69 forward). Judging each of its 111 Statements alone would take 333 for the backward check only. Both are
above the server's default of 50 calls a day. Repair passes need only what changed.

## Open questions

1. **Which model endpoints may see closed or guarded documents?** Both checks send source text. The server's `corpora` list
   says which namespaces may be sent, not which provider may see each. *For Craig.*
2. **Which model runs the checks?** The design says a frontier model. The evidence check did well on a smaller one, though
   only on short passages. Compare both in task 2. If the extractor and checker share a model, they can share a mistake.
3. **Where do verdicts live?** As resources of a new kind, as Evidence, or in the result Events that the server writes now.
   Proposed: a new kind. Evidence would let a verdict add to a score, and eval doesn't read Events.
4. **Who may write a verdict?** If the ingesting agent can, it can approve itself. This needs an identity that only the
   server holds, and access rules on the kind.
5. **What happens to `unsure`?** Proposed: treat it as not passed, repair once, then leave it `insufficient`.
6. **How do verdicts and evidence combine?** Proposed: a failed verdict blocks acceptance whatever the score, and a passed
   one adds nothing to it.
7. **Do existing corpora keep their gates** when the stricter rule arrives, or do they drop until they are checked?
8. **How are types checked?** Choosing between two classes isn't entailment. Proposed: leave types to the present scoring.

## Known gaps to carry in

- Facts that the text leaves open ("notify" whom about what, joined what) stay in claim notes and `review.md`, so a query
  of the graph doesn't show them.
- "Need not" has no Statement of its own. It depends on the `MAY` keyword.
- The evidence check rejects a weaker claim as contradicted when it changes an obligation. Confirm that this suits claims
  made of several Statements.
- A write to `chthonios` while it starts can return 500, because startup holds the `scope_fence` lock. Retrying works.
  Fix it before automated tests depend on a fresh server.
- Create, update and delete advice that calls another service still holds that lock. Only verbs were fixed, in `9ff490d`.
- The agents server's Compose file defaults `EVAL_TAG` to 0.1.6. Stage 2 scoring needs 0.1.7.

## Before starting

1. Ingest one real document that the skill hasn't seen, with the released version. Ask Craig which, and its access. Its
   mistakes show which damage to test for.
2. Read the agents server again. It was changing on the day of these notes.
3. Run one test server at a time, with `-Xmx1g`. Two unlimited ones used up Docker's memory.

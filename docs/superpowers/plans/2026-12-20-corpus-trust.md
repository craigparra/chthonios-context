# Corpus fidelity, stage 4: earn trust (partial plan)

**Status:** not started, and not planned in detail. It depends on [stage 3](2026-12-20-corpus-checks.md): without
verdicts there is no completeness to report. These are notes, and nobody has approved them as a plan.

**Spec:** [corpus fidelity design](../specs/2026-12-20-corpus-fidelity-design.md), under "People, and earning less of
them" and "How the process improves".

Items are marked **Decided** (Craig said so), **Design** (in the spec) or **Proposed** (not agreed).

## Goal

Let people do less because measurements justify it, and let the process learn from its own confirmed mistakes.

**Done when** (Design): a source change leads to a recheck and a report with no person involved.

## Decisions already made

1. **Decided:** people take part only at the start and the end. Checking in between should fall toward zero.
2. **Design:** at the start, a person agrees the pages, exclusions, competency questions and approved models.
3. **Design:** at the end, they get one page, with a random sample to check.
4. **Design:** the sample comes from `captured` and `skipped` units, not only from what was flagged. Otherwise nobody finds
   what the checks missed.
5. **Design:** the sample never reaches zero. With no outside check, the system grades itself.
6. **Design:** the improvement loop can't change the metric definitions, the splitter, the held-out set or the sampling
   rule. Those need a person.

## The report

One page for each ingest, or for each recheck (Design):

- completeness, fidelity and skip rate, each with its count and the number unchecked
- gaps, ambiguities and contradictions
- the sample to check

Proposed additions: what changed since the last report, whether the agent checks ran, and claims stored but held back.
In run 3 a supplier duty was stored and not accepted, which a count alone would hide.

A disagreement between two sources is a finding that links two faithful claims. It lowers neither.

## The sampling rule

With no misses in *n* random units, the true miss rate is below about 3 ÷ *n*, with 95% confidence.

| Clean units so far | Units to check in each ingest *(Proposed)* | Miss rate is below about |
|---:|---:|---:|
| 0 to 99 | 30 | 10%, after the first 30 |
| 100 to 299 | 10 | 3% |
| 300 or more | 5 | 1% |

- Results add up across ingests that share a kind of document and a process version.
- Return to 30 after a confirmed miss, or when the model, the extraction rules or the kind of document changes.
- The handbook has 23 units, so a short document is checked whole at first.

## The improvement loop

1. Give each confirmed miss a cause: not loaded, not split, lost in extraction, lost context, lost in modelling, or missed
   by the checker.
2. Keep it as a permanent test case.
3. An agent proposes a change to a rule, prompt or model.
4. Compare it with the current version on held-out documents, using the staged promotion in the Phase 2.6 design.
5. Adopt it only if it helps and no kind of damage gets worse. Keep the earlier version.

Stage 2 showed why the held-out set matters. Run 2 dropped a fact, the skill was changed, and run 3 on the same document
stored it. That shows the change works there, and nothing about other documents.

The toolkit already has offline commands for parts of this: `trial`, `scorecard`, `benchmark`, `evaluation` and
`selection`. Check how far they go before building anything.

## Tasks, in order

Each still needs its files, interfaces and tests.

1. **Report.** Build it from stored records alone, so that it can be made again and gives the same figures.
2. **Sample.** Draw the units with a recorded seed, and store each person's answer as `human` evidence or a label.
3. **Sampling rule.** Keep the running count for each kind of document and process version. Test that a miss or a new
   model resets it.
4. **Recheck on change.** A new source version makes a new corpus version. Units whose text is unchanged keep their IDs,
   so only changed units need extraction and checking. Find the work by reading, because an event can be lost.
5. **Improvement loop.** Cause, test case, proposal, comparison, adoption.

## Open questions

1. **Are samples of 30, 10 and 5 acceptable** to the people who will check them? *For Craig.*
2. **Who checks the sample**, and where: a page, the CLI or the secretary?
3. **What counts as one kind of document?** Proposed: the corpus member's `eval:genre`. It may be too broad, because a
   policy and a contract are both `document`.
4. **What is a process version?** Proposed: the skill version, extractor model, checker model and prompts, and eval method
   together. Any change then returns the sample to 30, which may be too strict for a small fix.
5. **Does a person's "no miss" expire** when the source changes?
6. **Where do real documents come from for the held-out set**, and may they be kept in `chthonios-context-bench`? Company
   documents probably can't be.
7. **Who approves an adopted change?** Publishing and releasing a kit item is an explicit decision by a person today.

## What follows

Stage 5 tries decision models for the repeated closed questions, so that a whole corpus can be rechecked cheaply when a
source, rule or model changes. A model is adopted only if it detects each kind of damage at least as well as the judge it
replaces, within a margin fixed beforehand. The damaged graphs from stage 3 are its test set.

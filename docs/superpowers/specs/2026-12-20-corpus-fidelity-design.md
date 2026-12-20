# Complete and faithful ingest: design

**Direction agreed 20 December 2026.** Stage 1 is planned in `chthonios-context-agents`,
`docs/superpowers/plans/2026-12-20-corpus-ledger.md`. Items marked *(proposed)* are the author's calls and have not been
agreed.

## Why

Live ingests of company documents drop statements. Compound sentences, especially those joined by semicolons, lose some
of their parts. Nothing reports the loss, so a graph can look finished and be half empty.

For company documents, what matters first is that the graph says **everything** its source says and **nothing else**.
Whether the source is right about the world comes later. Once agents can rely on the graph, they can tell "the source is
silent" from "we missed it", and can look for gaps, ambiguity and contradictions with confidence.

The aim is a process a person can trust, with human checking falling toward zero because measurements justify it.

## Goals and limits

| | |
|---|---|
| **Goals** | Account for every part of a source. Measure completeness and fidelity. Repair failures without a person. Use people only at the start and end of an ingest. Let the process improve from its own confirmed mistakes. |
| **Not now** | Veracity. Bulk ingest at scale. Fine-tuning a model. |
| **Would be a failure** | A high score that hides a loss. A loop that improves its score by changing what the score means. Checking that only looks at what the system already flagged. |

## What goes wrong today

| Finding | Where |
|---|---|
| "Every sentence is accounted for" is an instruction that nothing tests. `check` doesn't read `skipped`. | `chth-ctx-ingest/SKILL.md`, `src/tools/check.js` (agents repository) |
| "Sentence" isn't defined. A sentence counts as covered once it has *a* claim, however many facts it holds. | `SKILL.md`, Phase 3 |
| A claim that needs two passages is called inference. A list item that depends on its lead-in can't be recorded properly. | `SKILL.md`, Phase 3 |
| Claims and skip lists stay in the workspace, so the server can't show what is missing. | Phase 3 |
| An independent reader already looks for omissions, but with no list of what must be covered and no stored result. | `reviewer.md` |
| Fidelity comes from the label the agent gave its evidence. `corpus-verbatim` is worth 0.9 whether or not the Statement follows from the quote. | `services/eval/eval_service/model.py` |
| A web page linked to corpus evidence raises `fidelity`, not `veracity`. | `score.py`, `cred` |
| Zero means both "not checked" and "refuted". | `score.py` |
| A second document that disagrees, linked with `eval:refutes`, lowers the fidelity of a claim the first one does make. | `score.py` |
| `eval/index.md` says an Assessment records its corpus version. The service never writes it. | `rescore.py` |
| The prose benchmarks are 338 and 44 words, with one line containing a semicolon. | bench repository |

## Approaches

| Approach | For | Against |
|---|---|---|
| **A. Better instructions only** | Quick. Likely to help. | The loss stays invisible, so nobody can tell how much it helped. |
| **B. Ledger, independent checks, fixed arithmetic** *(recommended)* | Code decides what must be accounted for. Models judge meaning. Eval counts. Every number can be recomputed from stored records. | More steps and model calls for each ingest. |
| **C. A model scores the whole graph** | Simple to build. | No fixed denominator, no way to locate a loss, and the score moves when the model does. |

The rest of this document describes B. It includes the better instructions from A.

## The shape

```text
 person: scope ─> inventory ─> extract ─> check ─> forward + backward ─> report ─> person: sample
                   (code)      (model)    (code)        (models)        (eval)
                                  ^                        │
                                  └──── repair failures ───┘
```

### 1. Inventory

Code splits each source version into **units** before any model reads it. The same bytes always give the same units.

- Parse the structure first: headings, paragraphs, list items, table rows.
- Split paragraphs and items into sentences, then at semicolons. Don't split inside code, quotations, brackets or URLs.
- Words that introduce a list are a **lead-in** unit, and each item points to it. A table row points to its header.
- Images, attachments and macros that can't be read are units too, marked `unreadable`.
- Each unit has the source digest, its character range, its kind and its parent.
- The list of pages agreed at the start is compared with the pages loaded.

When unsure, split. An extra unit costs one check. A missing one hides a loss.

### 2. Claims

A claim stays what it is today: one fact, or one event with all its participants. A unit can hold several. These rules
replace "every sentence is accounted for":

- **Split** joined verbs, subjects and objects, list items, and "respectively".
- **Carry down** the shared subject, modality, condition, exception, date and scope to every claim they govern.
- **Don't split** "A or B", "if X then Y", or one event with several participants.
- **Quote the part, and cite its context.** A claim has its own evidence passage plus any lead-in or header it depends
  on. Citing a lead-in isn't inference.
- **Record ambiguity.** If a passage has two reasonable readings, record both as a finding. Don't choose silently.

This is the reference example and the first test case:

> Except in emergencies, suppliers must: notify the Trust within 2 days; retain records for 7 years; and not subcontract
> without consent.

| Unit | Claim |
|---|---|
| `u1` lead-in, "Except in emergencies, suppliers must:" | None of its own. `u2` to `u4` cite it |
| `u2` | Except in emergencies, suppliers must notify the Trust within 2 days |
| `u3` | Except in emergencies, suppliers must retain records for 7 years |
| `u4` | Except in emergencies, suppliers must not subcontract without consent |

### 3. Ledger

Every unit has exactly one state.

| State | Means |
|---|---|
| `captured` | The forward check found nothing missing |
| `claimed` | A claim covers it, but nobody has checked whether the claim is complete |
| `skipped` | Out of scope, with a reason that matches the agreed scope |
| `gap` | Something is known to be missing, ambiguous or unreadable |
| `unexamined` | Not finished. The starting state |

Headings and table headers are `structure`. They give context and aren't counted.

`check` fails if a unit has no claim or reason, if a claim's quote isn't inside its unit, or if a claim on a list item
doesn't cite its lead-in. A quote that runs across several units therefore fails. Being cited as context covers a
lead-in, but not an ordinary sentence. `check` can't see a fact lost *inside* a unit. The forward check does that.

The ledger is stored on the server beside its source, as one document for each source version. It holds positions and
states, not the text. Eval reads only from Chthonios, and other agents use the ledger to find unfinished units. Only gaps
and corpus totals become resources, which keeps the number of resources small.

### 4. Two checks

The agent server runs both checks, each in a fresh session that can't see the extractor's reasoning. An agent that has
misread a passage is likely to accept its own misreading, so the ingesting agent never judges its own completeness. The
checks extend the independent review in `reviewer.md`: they work from the ledger and store their verdicts.

| Check | Sees | Asks | Measures |
|---|---|---|---|
| **Forward** | A unit, its context and its Statements | What does the text say that the Statements don't? | Completeness |
| **Backward** | One Statement, put into words, and its cited passages | Is it entailed, overstated, unsupported or contradicted? | Fidelity |

Both work from the Statements, not the claim text, so a loss while modelling is caught as well.

Failures go back to the extractor with the reason. The loop stops when a pass finds nothing new, or after three passes
*(proposed)*. Whatever is left becomes a `gap`.

### 5. Arithmetic

Eval still calls no model. It reads the ledger and the stored verdicts, and counts.

- **Accounted for** = (captured + claimed) ÷ (captured + claimed + gap + unexamined). Code alone can establish this
- **Completeness** = captured ÷ (captured + claimed + gap + unexamined). `unknown` until the forward check has run
- **Skip rate** = skipped ÷ all units, always shown beside completeness
- **Fidelity** = entailed ÷ Statements checked, with the number unchecked beside it

Each is reported by section, source and corpus version. A value with nothing behind it is `unknown`, never 0.

Judges make mistakes, so a raw rate is biased. Where a judge's error rates have been measured, eval also reports a
corrected rate with its range. If *p* is the observed failure rate, the corrected rate is
(*p* + specificity − 1) ÷ (sensitivity + specificity − 1). Without measured error rates, the result says "uncalibrated".

`eval:auto-accepted` means **faithful to the source**. A Statement earns it when its backward check passes and its unit
is `captured`. It doesn't mean that the source is right. Disagreement between sources is a finding that links two faithful
claims. It lowers neither.

The agent server is part of every deployment. If it is missing or stalled, that is a fault. Eval doesn't fail: it scores
what code can establish, reports "agent checks not run", leaves completeness `unknown` and accepts nothing
automatically. This starts with stage 3. Until then, the gates work as they do today.

## Using models

The original principle holds: models supply judgements, and fixed arithmetic turns them into scores. What changes is
that a judgement's weight comes from **how often that judge has been right**, not from a constant such as 0.4.

Every verdict records the question, answer, probability if given, model and version, prompt digest and time. The same
verdicts always give the same score, even after the model has gone.

### Which model does what

A **decision model** takes a question with fixed answers and returns a probability for each, without writing text. Jev
and the open-weight Perplexity Decider are examples.

| Work | Use | Why |
|---|---|---|
| Split, count, match quotes | Code | Exact and repeatable |
| Extract claims, find what is missing, explain a failure, propose a rule | Frontier model | The answer isn't on a list |
| "Is this Statement entailed?" "Is the exception kept?" "Does this skip fit the scope?" | Decision model, if it passes the trial | Closed questions, asked in large numbers |
| Set scope, label the sample | Person | The outside reference |

### What the evidence says

Most of this is from recent preprints, and none of the decision model papers tests entailment or missing information
directly. Our own trial has to settle that.

- **They are cheap and close to LLM judges.** In one study the LLM judges cost 16 to 357 times as much, and each decision
  model trailed them significantly in at most 6 of 27 comparisons
  ([2609.29769](https://arxiv.org/abs/2609.29769)).
- **They aren't a second opinion.** In the same study, over 85% of LLM verdicts on a decision model's most confident
  errors repeated the error. Falling back to a stronger model gained 2.7 points at best.
- **More judges don't fix that.** Nine LLM judges from seven families carried about two independent votes, and choosing
  different families didn't restore independence ([2605.29800](https://arxiv.org/abs/2605.29800)).
- **Their probabilities need calibrating.** Of the passages Jev scored above 0.9 for relevance, 66% were relevant. A
  two-parameter fit on 2,257 labels cut that error on later data, but not on every collection
  ([2611.11480](https://arxiv.org/abs/2611.11480)).
- **They are easier to sway.** All eight tested changed some verdicts when the answers swapped places
  ([2610.18122](https://arxiv.org/abs/2610.18122)).
- **Measuring coverage inside a sentence works.** Claimify scored coverage by element, and its authors agreed with 97% of
  the automated coverage labels in a sample of 80 sentences
  ([2502.10855](https://arxiv.org/abs/2502.10855)).

### What follows

1. **Use a frontier model for both checks, and leave decision models until last.** An ingest is an upfront job of modest
   size, so cost isn't the first problem.
2. **Use decision models for repetition.** Their best use is letting persistent agents recheck a whole corpus whenever a
   source, rule or model changes.
3. **Never count agreement between models as independent evidence.** Independence comes from code, planted errors and
   people.
4. **Ask narrow questions.** One question for each condition, exception, date, party and modality. Vary the answer order
   and treat a changed answer as a failure to decide.

### Trial before use

Take correct claim sets, damage copies in known ways, and write equivalent versions that are worded differently. This is
the method of the Phase 2.5 evaluators design. The damage covers a dropped list item, a dropped exception, changed
modality, a widened date or scope, and swapped parties.

A model may do a job only if it detects each kind of damage at least as well as the judge it replaces, within a margin
fixed beforehand, without rejecting more of the equivalents. Results are kept by kind of damage. An average would hide a
judge that never notices a lost exception.

## Access and web search

A ban on every search is stricter than normal practice: authors search around their own material. What matters is what the
queries reveal **together**, because a provider can link them to one account. So the rule covers what a query may contain.

| Access | Web search |
|---|---|
| `open` | Names and short claims, as now |
| `guarded` (new) | Public terms only: standards, products, technologies, laws and general concepts |
| `closed` | None, as now. For NDAs and similar material |

`guarded` is suggested for ordinary company documents when the scope is agreed. Existing corpora keep the access they have.

For a `guarded` corpus:

- A query never holds a quotation, an internal name, a person, an amount, or a combination that links a party to an
  activity.
- Code checks each query against the corpus text and its entity list before it is sent. A name is private unless a person
  cleared it at the start.
- Every query is logged.

The code check catches copied phrases and listed names. It can miss a revealing paraphrase, which is why `closed` stays.

Model access is a separate setting, because a hosted model sees far more than a search engine. The session lists the model
endpoints approved for the corpus *(proposed)*, and a closed corpus uses no others.

## People, and earning less of them

**At the start**, a person agrees the pages, exclusions, competency questions and approved models.

**At the end**, they get one page: completeness, fidelity, skip rate, gaps, ambiguities and contradictions. They also get
a **random sample** of units to check, drawn from `captured` and `skipped`, not only from what was flagged.

With no misses in *n* random units, the true miss rate is below about 3 ÷ *n*, with 95% confidence.

| Clean units checked | Miss rate is below about |
|---:|---:|
| 30 | 10% |
| 100 | 3% |
| 300 | 1% |

Results add up across ingests that share a kind of document and a process version. *(Proposed)* Start at 30 units for each
ingest. Reduce to 10 after 100 clean units and to 5 after 300. Return to 30 after a confirmed miss, or when the model,
the extraction rules or the kind of document changes.

The sample gets close to zero but doesn't reach it. With no outside check, the system would be grading itself.

## How the process improves

1. A confirmed miss gets a cause: not loaded, not split, lost in extraction, lost context, lost in modelling, or missed
   by the checker.
2. It becomes a permanent test case.
3. An agent proposes a change to a rule, prompt or model.
4. The change is compared with the current version on held-out documents, using the staged promotion in the Phase 2.6
   design.
5. It is adopted only if it helps and no kind of damage gets worse. The earlier version stays available.

The loop can't change the metric definitions, the splitter, the held-out set or the sampling rule. Those need a person.

## Where it runs

| Repository | Change |
|---|---|
| `chthonios-context-agents` | Splitter, ledger, `check` rules, ingest skill, the two checks |
| `chthonios-context` | Vocabulary for units, verdicts, gaps and corpus assessments. A new eval method version |
| `chthonios-context-bench` | A corpus of awkward text with expected units and claims. The damaged and equivalent sets |
| `chthonios-context-agents-server` | Both checks as commissions, each with its own identity, budget and record |

The agent server is a prototype today. Its listener supports one configured task, and event delivery is best effort.
Stage 3 extends the listener first. The server finds work by reading `claimed` units from the ledger. An event is only a
prompt to look, so a lost event loses no work.

## Order of work

Each stage is useful alone and gets its own plan.

| Stage | Delivers | Done when |
|---|---|---|
| **1. See the loss** | Splitter, ledger, `check` rules, claim rules, awkward-text corpus | Removing any unit's claims makes `check` fail. The supplier example gives four units and three claims, and dropping its exception fails |
| **2. Score it** | Corpus assessment from the ledger, `unknown`, `guarded` access, corrections to eval | Eval reproduces every figure from stored records alone |
| **3. Check meaning** | Forward and backward checks on the agent server, repair loop, damaged sets | Detection is reported for each kind of damage. Completeness on the awkward corpus is measured before and after repair |
| **4. Earn trust** | End-of-ingest report, sampling rule, improvement loop | A source change leads to a recheck and a report with no person involved |
| **5. Decision models** | The trial, then adoption where it passes | Each closed question has a recorded choice of judge, with results |

Stage 2 also fixes web support counted as fidelity, writes `eval:againstCorpus`, and rejects `web` evidence on a closed
corpus. Until then, `eval/index.md` should stop saying that an Assessment records its corpus version.

## Open questions

1. Which model endpoints may see closed company documents?
2. Are the sample sizes of 30, 10 and 5 acceptable to the people who will do the checking?

Left to the builder: kind and property names, and the prompts.

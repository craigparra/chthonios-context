# Checking a corpus: design

**Status:** waiting for Craig's approval. Written on 21 December 2026. It details stage 3 of the
[corpus fidelity design](2026-12-20-corpus-fidelity-design.md) and settles the open questions in the
[partial plan](../plans/2026-12-20-corpus-checks.md). Where they differ, this document wins.

**Craig decided** the items marked so. The rest are the author's calls.

## Why

Code shows that every part of a source was dealt with and that every quotation is real. Nothing shows that a claim says what
its passage says, or that nothing was left out. The ingesting agent reviews its own work. The aim is a graph that a person can
trust with less and less checking by hand.

## What you see

> **You:** Secretary, please check the supplier handbook.
>
> **the secretary** › It's arranged.

Later, in any session (invented figures):

> **the secretary** › The handbook is checked. 22 of 24 claims say what their passages say. One drops "except in emergencies",
> and one I can't settle. Section 4 also has a duty that nothing in the graph records.
>
> **You:** Fix them.

Your session corrects the claims with the ingest skill, and asks for another check. Only what changed is checked again.

## Goals and limits

| | |
|---|---|
| **Goals** | One request checks a whole corpus. Each verdict is stored with what it judged. Eval counts verdicts. Detection is measured for each kind of damage |
| **Not now** | Access control (Craig decided). A repair agent. Decision models. Sampling and reports, which are stage 4 |
| **Would be a failure** | A check that skips something without saying so. A correct claim "repaired" because the check was wrong. An average that hides a kind of damage nobody catches |

## Approaches

| Approach | For | Against |
|---|---|---|
| **A. One request for the corpus** *(Craig chose it)* | Code lists the work, so nothing is skipped unseen. Stored verdicts make it resumable | The most server work |
| **B. One request for each claim and unit** | Little server work | About 45 requests for the handbook, and the server holds 34. Something still has to add up the results |
| **C. An agent explores the corpus with tools** | Flexible | Can miss things without anyone knowing |

**Repair:** Craig chose to fix in the session, from a correction that the check suggests in plain words. Automatic repair of
low-risk faults comes later, once measurements support it.

## How it works

```text
you ─> the secretary ─> request Event ─> agents server
                                             │ 1. read ledger, source, Statements, verdicts
                                             │ 2. list what has no current verdict
                                             │ 3. judge each claim and each unit
                                             │ 4. store each verdict as it is reached
                                             │ 5. ask eval to rescore, through Chthonios
you <─ the secretary <─ result Event <───────┘ 6. write the summary
```

The server receives Events from Chthonios and reads and writes only there. Clients never reach it (Craig decided).

### The request

The task `check-corpus` is a released kit Skill, so the secretary finds it like any other. Its frontmatter says that it takes a
corpus and which tasks judge it:

```yaml
name: task-check-corpus
takes: corpus
checks: { claims: evidence-check, units: completeness-check }
```

The request's context holds `corpus: <namespace>` in place of `statement`. `request_task` accepts one or the other, as the task
declares. A task with no `takes` works as it does today. `again: true` ignores stored verdicts and checks everything.

### What is judged

Work comes from the ledger for the current version of each source.

| Check | One for each | Question | Verdicts |
|---|---|---|---|
| **Faithful** | Claim that has Statements | Does the passage say this? | `entailed`, `overstated`, `unsupported`, `contradicted` |
| **Complete** | Unit in the state `claimed`, including lead-ins | What does the unit say that its claims don't? | `complete`, `incomplete` |

A claim is the group of Statements that share a `context.chthonios.org/claim` annotation, as in eval. Claims made only of
`rdf:type` Statements skip the faithful check, because choosing a class isn't entailment. Eval scores types as it does now.

For the handbook that is 24 claims and 21 units. At three runs each, a full check is 135 model calls, before any retries. The demo
allows 500 a day.

### What the judge sees

Code writes the claim out. A model that wrote it could repair or hide a fault.

- One line for each Statement: subject, predicate and object, by label. Alternative names are shown with the name.
- **A subject's label is used only if its words are in the source.** Otherwise the line shows its type, such as "Provision 1".
  The extractor named one handbook node "Suppliers must notify the Trust within 2 days". A judge that read it would pass a
  claim with no time limit in the graph.
- Statements that describe an object of the claim but belong to another claim are added, one step away, marked as background.
- The evidence passages, the unit, the units it cites as context, and the section heading, all cut from the source by code.

The complete check sees the unit, its context, and every claim that the ledger links to it.

If the input is over the 8 KB limit, the item counts as unchecked, with the reason. It is never cut short.

### What the judge answers

Both tasks run three times and vote as `task-evidence-check` does today. A split on accepting is `unsure`, which counts as not
passed (Craig decided).

- **Faithful:** the verdict, the reason, and for a fault, `Correction:` with the claim as it should read.
- **Complete:** the verdict, and for each omission its kind (fact, condition, exception, date, party or modality), the exact
  words in the unit, and what to add. Code drops an omission whose words aren't in the unit or its context. An `incomplete` reply
  with no omission left is unusable, and is tried once more.

Three runs show whether the model is steady. They aren't independent evidence.

### The verdict

A new kind, `Verdict`, in the `eval` vocabulary (Craig decided that verdicts are their own kind). There is one for each question
and each claim or unit, and a newer one replaces it.

| Holds | Why |
|---|---|
| The question, the claim ID or unit ID, and the source member | What was judged |
| The source SHA-256, and each Statement's name and revision | Whether it is still current |
| The text that the judge saw | To show what it was asked, after the model has gone |
| The verdict, votes, reason, and correction or omissions | The answer |
| Model, provider, versions of the skill and persona, and time | How it was reached |

A verdict is **current** while the source digest and the set of Statements with their revisions are the same. A new model or
skill version doesn't make it stale, or every small edit would recheck every corpus. Use `again` for that.

The result Event keeps the list of faults. It is the history after a newer verdict replaces an older one.

### When the check is wrong

You say so, and the ingest skill replaces the verdict with yours: the same resource, marked as a person's, with your reason. The
server leaves it alone while it is current. This is the one verdict that the server doesn't write, and it needs your explicit
word. Add the case to the damage sets.

### The result

Code counts and writes the summary. No model does. It holds the number checked, passed, failed, unsure and unchecked, each fault
with its correction, and why anything is unchecked. If the daily limit is reached, the result says how much is left, and asking
again carries on. After a restart the request stays open, as it does today. Asking again carries on from the stored verdicts.

One corpus request takes one of the server's places, so single-Statement requests still get through. It judges four items at a
time.

### Eval

Method 3.0.0. Eval still calls no model.

- A `claimed` unit with a current `complete` verdict counts as `captured`. `completeness` and `agentChecks` then work as they are
  already defined. The ledger isn't changed.
- `CorpusAssessment` gains `claimsChecked` and `claimsFaithful`. Rates stay "uncalibrated" until a judge's errors are measured.
- A source with no ledger is scored as today.

The gate for Statements whose claim is in a ledger, apart from types:

| Verdicts | Gate |
|---|---|
| The claim passed, and its units are captured | As today: the evidence score decides. A pass adds nothing to it (Craig decided) |
| Either check failed or is unsure | `insufficient`, whatever the score (Craig decided) |
| There was a verdict, but it is no longer current | `insufficient` until checked again |
| Never checked | Keeps `auto-accepted` if it has it and still earns it (Craig decided). Otherwise `insufficient` |

A status that a person set is never changed, as today.

The gate comes last. Until then eval reports where it would differ, and changes nothing.

### Repair

The ingest skill reads the faults, corrects the claims, updates the ledger and requests another check.

- It treats a correction as a suggestion and goes back to the source. It may disagree, and then asks you.
- An `unsure` claim gets one attempt (Craig decided). The rest get up to three passes.
- What is left becomes a `gap` in the ledger, with the reason.

## Measuring

Do this before trusting any figure. Set the pass marks before the first run.

1. **Damaged graphs.** Take the handbook graph and one unseen document. Damage the Statements: drop a whole claim, an exception or a
   condition; change "must" to "should"; widen a date or scope; swap parties; add detail; lose a negation.
2. **Correct graphs, modelled differently.** A check that rejects these can't be used.
3. **Pass marks:** catch at least 90% of each kind, and reject at most 10% of the correct ones. Report each kind alone.
4. **Earlier sets.** Run the existing evidence-check sets again, to show that the new wording made nothing worse.
5. **Models.** Compare the current DeepSeek model with a frontier one on the same sets.

Any model may see any document for now (Craig decided). The server's `corpora` list becomes optional. Leaving it out allows every
namespace.

## Order of work

Each step works alone.

| Step | Repository | Delivers |
|---|---|---|
| 1 | `chthonios-context` | The `Verdict` kind and its served page |
| 2 | `chthonios-context-agents-server` | Claims written out by code, the two judging tasks, and the measurements |
| 3 | `chthonios-context-agents-server` | `check-corpus`: list, judge, store, summarise, resume |
| 4 | `chthonios-context-agents` | `request_task` for a corpus, the secretary's report, repair in the ingest skill |
| 5 | `chthonios-context` | Eval counts verdicts and reports where the new gate would differ |
| 6 | `chthonios-context` | The new gate, after the measurements pass |
| 7 | `chthonios-context-agents` | A ledger for an older corpus, made from its source and stored quotations, so that it can be checked too |

**Stage 3 is done when** detection is reported for each kind of damage, and the handbook's completeness is measured before and
after repair.

## Known limits

- An object's label is shown as it is, so a label that says more than the graph can still mislead a judge.
- A claim merged into another has no Statements of its own. If what it says isn't an alternative name, the complete check may
  report it as missing. The measurements will show how often.
- Both judges may share the extractor's mistakes, most of all if they use the same model.

## Left to the builder

Names of properties and Verdicts, the prompts, and how the request schema says "one or the other".

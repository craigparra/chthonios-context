# Eval service

Eval scores the evidence for `context.chthonios.org/v1` Statements and writes the result back to Chthonios. It uses
fixed arithmetic, so the same evidence always gives the same score. It calls no language model, and Chthonios is the
only service it calls.

- To run it beside Chthonios, see [Deployment](../../deploy/README.md).
- To write evidence and read scores, see [the eval vocabulary](../../eval/index.md).

This page is a reference for the service itself.

## What happens to a piece of evidence

```text
evidence link written ──> Chthonios ──> event topic ──> Route ──> queue ──> Route ──> POST /events
                              ^                                                             │
                              └──────────── Assessment and gate ────────────────────────────┘
```

1. Someone writes a Statement that links an `Evidence` resource to its target with `eval:supports` or `eval:refutes`.
   Chthonios rejects the link unless it runs from `Evidence` to a `Statement` or another `Evidence`.
2. The [Routes](../../deploy/README.md#the-routes) forward the event to eval, which replies at once.
3. Eval waits for a short quiet period, so a burst of links causes one rescore.
4. It reads the stored evidence and writes the result.

A write or delete of a [`Verdict`](#checks), or of a Statement with a `context.chthonios.org/claim` annotation, takes the same
path. It rescores its whole namespace, as the `rescore` verb does, after a longer quiet period, 30 seconds by default. Writes
closer together than that put the rescore off until they stop, so a check or a load of a corpus usually causes one. Writes
further apart cause more than one, and each rescore reads and writes the whole namespace.

Two kinds of Statement don't do that, whatever annotations they have. An evidence link rescores only its target. A
`context:status` rescores nothing, because eval writes those itself.

Eval runs one rescore at a time, so evidence links that arrive during a long one wait until it ends. They aren't
lost, unless eval stops first. Evidence links go before namespaces. A namespace whose rescore has been due for a minute
takes its turn before more of them, so that many links don't hold it back.

Eval always scores what is stored, not what the event says. Repeated, late or reordered events do no harm. A lost event
is not retried. The `rescore` verb repairs it.

## What a rescore writes

Eval rescores the target and every Statement that competes with it. Two `rdf:type` Statements about one subject compete
when their classes are linked by `owl:disjointWith` or `eval:competesWith`. It also rescores the rest of the target's
claim.

| Resource | Contents |
|----------|----------|
| `Assessment` `<statement>-assessment` | `score`, `fidelity`, `veracity`, `margin`, `supportSources`, `refuteSources`, `depth`, `dependents`, `gate`, `evidenceGate`, `computedBy`, `againstCorpus` and the time |
| `Statement` `<statement>-status` | The gate, as the Statement's `context:status` |

Eval writes the status only if it is missing, `context:candidate` or another gate. It never changes a status that a
person set. If the target no longer exists, eval deletes what it wrote of it.

When it starts, eval also publishes its method and parameters as a `Method` in the `eval` namespace.

A rescore of a namespace also writes the corpus's `CorpusAssessment` and `CorpusGap`s, if the namespace has one current `Corpus`.
Eval counts them from the [ledgers](../../eval/index.md#coverage), which it finds beside each source as
`<file>.<first 8 characters of its SHA-256>.ledger.json`.

### What can't be stored or read

One resource that Chthonios refuses to store for its content (400, 413 or 422), or whose own data eval can't read, stops
no other. Eval names it, with the reason, in its log and in the `faults` of the reply to `rescore`. `statement` names the
Statement that it holds back, when that is another resource:

```json
{"namespace": "acme", "rescored": 41, "faults": [{"kind": "Evidence", "name": "…", "reason": "…", "statement": "…"}]}
```

`rescored` counts the Statements that are scored and stored. The `CorpusAssessment` doesn't count a Statement at fault as
accepted, and its comment says how many it leaves out. An earlier Assessment of such a Statement stays.

A Statement's name can have at most 117 characters, because its Assessment is named `<statement>-assessment` and a name
has at most 128. Eval doesn't shorten a name. A Statement whose Assessment can't be stored is never newly accepted, an
`auto-accepted` status that eval gave it becomes `insufficient`, and the rest of its claim is held back with it. A fault in
reading one Statement's evidence leaves the Statements scored with it, its claim or its competing types, as they were.
Each is named in turn.

Everything else stops the rescore: a 401, 403, 404, 409 or 5xx, a reply that isn't Chthonios's JSON, and a `Heuristic`,
`Corpus` or `Class` that can't be read. A rescore also stops, and withdraws no status, when Chthonios refuses every
Assessment. For a `Heuristic`, `Corpus` or `Class` that can't be read, and for Assessments that are all refused, the reply
is a 400 with the reason in `error`, and `faults` names each one. When every Assessment is refused, a rescore of a
namespace still clears what gone Statements left.

### Statements that are gone

Eval keeps no Assessment, and no status of its own, for a Statement that is gone. It looks again after it writes, and a
rescore of a namespace clears what any gone Statement left, before it counts the `CorpusAssessment`. It deletes only
Assessments and the gate statuses it wrote. It never deletes a status that a person set, a `Verdict` or a `SpotCheck`.

A Statement that is deleted after eval has looked again, or without an event that starts a rescore, leaves its Assessment
until the next rescore of its namespace.

Eval reads twice before it takes a Statement as gone. Chthonios has no conditional delete, so one request lies between
the last read and a delete. A Statement that is created again in that time loses its Assessment until the next rescore. A
status that a person sets between eval's read of the status and its write or delete is lost.

### When to rescore by hand

Only evidence links, verdicts and Statements with a claim cause a rescore. Use the `rescore` verb after you:

- load a corpus again, because its own status Statements reset the gates to `context:candidate`. An unchanged Statement
  causes no event
- delete an `Evidence` resource but leave its links
- find that an event was lost
- find `rescoring <target> failed` in eval's log, because eval doesn't try again
- upload a ledger, or a new version of a source
- change a ledger after a check, because no event tells eval that the verdict is out of date
- delete a Statement that has no claim, or whose event doesn't hold the Statement as it was. No event then starts the
  rescore that clears its Assessment
- take the claim annotation off a Statement, or change a Statement with a claim into an evidence link or a status, because the
  event shows only the Statement as it is now
- move a Statement to another namespace, because only the new namespace is rescored

## Checks

A check of a corpus stores a [`Verdict`](../../eval/index.md#verdicts) on each claim and each unit. Eval only reads them. It
compares each with the source, the Statements and the passages that its judge saw, and uses it only if they are unchanged.

A claim's Statements, for a check, are those with the `claim` and `source` annotations, without statuses and evidence links. So
eval's own writes make no verdict out of date. A verdict from an older toolkit can hold statuses and links in its `revisions`.
Eval ignores such a name in two cases:

- The Statement with that name is a status or a link now, at the revision that was judged.
- It is a status with the name `<subject>-status`, at any revision, because eval writes those again.

In any other case, such as a Statement that is gone or a link that has changed, eval can't tell. The verdict then counts as
out of date, and the claim is held back until it is checked again. The text that the judge saw can hold statuses and links
too. Eval compares only its passages, so those lines change nothing, and a claim that failed because of one stays failed
until it is checked again.

A check never accepts a Statement that its evidence doesn't, and never changes a score. It either leaves the gate that the
[evidence](#gates) gives, or makes it `insufficient`:

| Check of the whole claim | Gate |
|--------------------------|------|
| None, because no ledger has the claim, or the namespace has no single current corpus | The evidence's, unless the checks [held it back before](#a-check-that-cant-be-found). Then `insufficient` |
| None, because the Statement is a type or has no claim | The evidence's |
| Passed | The evidence's |
| Failed, unsure, or changed since its check | `insufficient` |
| Never checked, or the checks can't be read, or the ledger is [lost](#a-check-that-cant-be-found) | `auto-accepted` if the evidence gives it and the stored Assessment's gate is `auto-accepted`. Otherwise `insufficient` |

The whole claim's check is the worst of its own and its units'. A `captured` unit passes, and so does a `structure` unit,
such as a heading, because it is only context. A `claimed` unit needs a verdict. A unit in any other state fails a claim that
has a verdict of its own.

So a new claim waits for its check, and a claim that was accepted before it had a ledger stays accepted until a
verdict fails it or goes out of date. A Statement in it that is changed under the same name stays accepted too.

A claim is accepted whole here too, among the Statements of one corpus member. A new Statement in a claim that was never checked
holds the whole claim back, and so does one that a person rejected or left as a draft, if its Assessment doesn't accept it. A
Statement that names no source is held back by any Statement of its claim, and released with them.

When the checks change the gate, the Assessment's `evidenceGate` is the gate the evidence alone would give, and its
`rdfs:comment` ends with `Held back by the checks: ` and the reason. More evidence doesn't clear that. A Statement that a person
accepted keeps its status, whatever its Assessment says.

The `CorpusAssessment` counts the checks:

| Figure | Counts |
|--------|--------|
| `unitsCaptured` | Units that the ledger says are `captured`, and `claimed` units that passed. `unitsClaimed` leaves those out. The ledger isn't changed |
| `claimsChecked` | Claims with a current `faithful` verdict |
| `claimsFaithful` | Those that passed |
| `gatesHeldBack` | Assessments with an `evidenceGate` |

| `agentChecks` | Set when |
|---------------|----------|
| `not-run` | No unit is captured in the ledger, and no unit or claim has a current verdict. `completeness` is left out |
| `complete` | No unit is `unexamined`, and every claimed unit and every claim has a current verdict |
| `partial` | Otherwise. The `rdfs:comment` says how many units and claims have not been checked, `unexamined` units included |

`claimsChecked` and `agentChecks` leave out claims made only of types, claims with no Statements and claims that no ledger has.
The toolkit's report lists the last two as unchecked.

Without a usable ledger for every source, all of these figures except `agentChecks` are left out.

After a verdict or a Statement with a claim changes, the gates and the figures follow when the
[quiet period](#configuration) ends and the namespace is rescored. An evidence link's rescore can use a corpus and checks
that were read up to 10 seconds before, but it reads them again before it accepts anything new. A Statement that has lost
all its evidence keeps its last gate and `evidenceGate` until it is rescored.

If the checks can't be read, eval logs the error and still writes every score. A Statement with a claim stays accepted if it
was and its evidence still allows it, and no other claim is accepted, even if no ledger has it, because eval can't tell. If
only the list of verdicts fails, and Chthonios answers 404 for the ledger of every source, there are no checks, and claims
are scored without them. A Statement without a claim, and a type, don't wait. The Assessment's `rdfs:comment` says that the
checks couldn't be read. The `CorpusAssessment` has no figures from units or checks, `agentChecks` is `not-run`, and no
`CorpusGap` is written or deleted. In a namespace with no verdicts, a Statement's source that can't be read affects only
that Statement and the rest of its claim.

Eval and the toolkit can differ on a text over 32 KB. The toolkit's report calls it unchecked, but its verdict can count as
current here.

### A check that can't be found

A member's ledger is lost when a stored `Verdict` is about the member, by its name, and the member has no usable ledger. The ledger
is missing or malformed, or it or its source can't be read. The checks of that member's claims then can't be read, so a claim
that failed isn't accepted again. The claims of other members, and the figures, are not affected. A new version of a source has
lost its ledger until you upload the new one, and the old verdicts are then out of date. A member with no ledger and no
`Verdict` has no checks.

What the checks held back stays `insufficient` when there is no check any more, such as when:

- the ledger is gone, or a newer one no longer lists the claim
- the namespace has no corpus, or several current ones
- the document part that the Statement names as its source is deleted

Eval knows by the `evidenceGate` in the stored Assessment. The comment then says that its check can't be found. This also
holds for a new Statement that was held back only because the checks couldn't be read, even if none of the corpus's ledgers
has its claim.

There is one exception. If the claim's evidence weakens while its check is also gone, the Assessment loses its
`evidenceGate`, and the claim is accepted when the evidence returns.

To release a claim that is held back, do one of these:

- Upload a ledger, and have the corpus checked.
- Have a person accept it.
- If you removed the ledger on purpose, do these in order:
  1. Delete the member's `Verdict`s. This starts a rescore of the namespace after the [quiet period](#configuration).
  2. Wait for that rescore to end. If it runs while you delete a claim's Assessments, it holds the claim back again.
  3. Delete the Assessments of all the claims' Statements, and rescore.
  4. If a claim is still held back, delete all its Assessments again, and rescore.

## Verbs

Call the verbs on a Statement in Chthonios, not on eval. The Route passes them on. This example uses the sample in
[`eval/examples/alice.yaml`](../../eval/examples/alice.yaml), so apply that first.

```bash
BASE=http://localhost:8080/iac
curl -sS -X POST "$BASE/namespaces/eval-demo/Statement/alice-rdf-type-foaf-Person/similar?apiVersion=context.chthonios.org/v1" \
  -H 'Content-Type: application/json' -d '{}'
```

The server refuses the request if the body is missing.

| Verb | Does |
|------|------|
| `similar` | Lists existing evidence that may bear on the Statement. It links nothing |
| `rescore` | Rescores every Statement with evidence in the namespace, not only the one named. It waits for a rescore that is already running, so it can take longer just after a check |

`similar` gives each candidate a kind and a suggested strength.

| Kind | Evidence comes from |
|------|---------------------|
| `same-claim` | The same triple in another place |
| `same-entity` | A subject linked by `owl:sameAs` or `skos:exactMatch` |
| `pattern` | An auto-accepted Statement with the same predicate and object. Only text evidence, at strength 0.4 |

## Endpoints

| Endpoint | Does | Returns |
|----------|------|---------|
| `POST /events` | Takes a resource event. Ignores everything except evidence links, verdicts and Statements with a claim | `{"targets": n}` |
| `POST /verbs` | Runs the verb in `x-chth-iac-event-verb` on the Statement named by `x-chth-iac-event-namespace` and `x-chth-iac-event-name` | The verb's reply, or 400 |
| `POST /rescore?namespace=<ns>` | Rescores a namespace | `{"namespace", "rescored"}`, and `faults` if there are any |
| `GET /similar?namespace=<ns>&statement=<name>` | Finds similar evidence | `{"statement", "candidates"}` |
| `GET /health` | Reports the method and the number of targets waiting | `{"status", "method", "pending"}` |

The endpoints have no authentication. Keep the service on a private network.

## Method

This is the method `default`, version 3.0.0.

### Evidence

Each piece of evidence starts from a value for its basis.

| Basis | Value |
|-------|-------|
| `human` | 0.95 |
| `corpus-verbatim` | 0.9 |
| `authenticated` | 0.75 |
| `corpus-inferred`, `web` | 0.6 |
| `heuristic-basis` | 0.5, or the heuristic's weight |
| `model` | 0.4 |

Evidence can support other evidence, to a depth of 5. A piece passes on its own source and every source that supports
it. Each is multiplied by the piece's strength and by 1 minus its own refutation.

Eval checks evidence against the namespace's `Corpus`. A `corpus-verbatim` quotation that is in none of its sources
counts as `corpus-inferred`. If a source can't be read, the evidence counts as it is and the Assessment says that it
wasn't checked. On a closed corpus, `web` evidence is ignored. Eval reads only documents in the member's own namespace.

### Score

- Support and refutation each combine their independent sources with noisy-OR, which multiplies the chances that each
  source is wrong.
- A source is an `eval:sourceKey`, or `dcterms:source` if there is none. It counts once, at the best value by which it
  reaches the Statement. All `model` evidence is one source.
- The score is support × (1 − refutation).
- `fidelity` counts only sources with a corpus, heuristic or human basis. `veracity` counts only sources with a model,
  web, authenticated or human basis. This applies through chains, so a web page that supports corpus evidence raises
  `veracity` and leaves `fidelity` alone.
- A figure with no source of its kind is left out. That means nobody has checked. 0 means the evidence refutes it.
- `margin` is the score minus the best competing score.

### Heuristics

A heuristic does not count if the heuristic in its `unless` is cited about the same node. Refuting evidence that cites a
`constraint` heuristic sets the score to 0.

### Types

A subject's types are scored together. A type scores at least as high as any of the subject's types that is a subclass
of it. The Assessment's `rdfs:comment` then names the Statement that raised the score.

### Gates

| Gate | Set when |
|------|----------|
| `auto-accepted` | The fidelity is at least 0.85, the margin is at least 0.2, the rest of its claim is accepted, and the claim's [check](#checks) doesn't hold it back |
| `escalated` | Otherwise, if the score is at least 0.5, at least 3 Statements depend on this one, and the claim's check doesn't hold it back |
| `insufficient` | Otherwise |

`auto-accepted` means that the Statement is faithful to its source, not that the source is right.

A claim is the set of Statements in one graph that share a `context.chthonios.org/claim` annotation, without the types.
Part of a claim can say the opposite of the whole, such as "subcontract" without its "must not". If one Statement is not
accepted, the others are `insufficient`, and their Assessments' `rdfs:comment` names it. A Statement that a person
accepted counts as accepted.

For a type, the dependents are the subject's relation Statements and its subclass types.

## Configuration

| Variable | Default | Sets |
|----------|---------|------|
| `CHTHONIOS_BASE` | `http://localhost:8080/iac`, or `http://chthonios:8080/iac` in the image | The Chthonios service |
| `EVAL_DEBOUNCE_SECONDS` | `2` | The quiet period after an evidence link before a rescore, in seconds |
| `EVAL_CHECK_DEBOUNCE_SECONDS` | `30` | The quiet period after a verdict, or a Statement with a claim, before a rescore of its namespace, in seconds |
| `EVAL_LOG_LEVEL` | `INFO` | The log level |

`EVAL_URI` in the [Route's env file](../../deploy/README.md#the-routes) tells Chthonios where to find eval.

To score differently, replace the image with a service that accepts `POST /events` and `POST /verbs` and writes
Assessments and gates. Publish its method under its own name, because every Assessment names the method that made it.

## Develop

You need Python 3.12.

```bash
cd services/eval
python3.12 -m venv .venv
.venv/bin/pip install -e '.[test]'
.venv/bin/pytest -q
```

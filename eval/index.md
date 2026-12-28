---
okf_version: "0.3"
type: Reference
title: The eval namespace (evidence and cogency)
description: The chthonios vocabulary for evidence for and against Statements, the deterministic assessment of how well justified each Statement is (its cogency), the methods that compute it, the gates they set, and the modelling heuristics evidence can cite.
tags: [eval, evidence, cogency, provenance, curation, heuristics, vocabulary, namespace, chthonios]
status: draft
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-12-04T00:00:00Z
---

Part of the [chthonios context reference](../context/index.md). The vocabulary is [`index.ttl`](index.ttl), with the namespace `https://chthonios.org/ns/eval#` (version `1.0.0`).

A Statement in a context namespace asserts its triple. `eval` records **why** it is believed: small pieces of evidence for and against it, and an assessment computed from that evidence. The assessment measures **cogency**, how well the evidence justifies the Statement (rational, justified belief). It isn't a claim that the Statement is true.

# The model

| Kind | What it is | Its `spec` |
|---|---|---|
| `Evidence` (⊑ `prov:Entity`) | One atomic piece of evidence, such as "Alice is mentioned as an employee in section 3" | `rdfs.comment` (the claim), `eval.basedOn` (a `Basis`), `eval.quote` (verbatim), `eval.strength` (0 to 1), `eval.sourceKey`, `eval.cites` (a `Heuristic`), `dcterms.source`, `prov.wasAttributedTo` |
| `Assessment` (⊑ `prov:Entity`) | The current cogency of one Statement, named `<statement>-assessment` | `eval.assesses`, `score`, `fidelity`, `veracity`, `margin`, `supportSources`, `refuteSources`, `depth`, `dependents`, `gate`, `evidenceGate`, `computedBy` |
| `CorpusAssessment` (⊑ `prov:Entity`) | How much of a corpus its Statements account for, named `<corpus>-assessment` | `eval.againstCorpus`, `unitsCaptured`, `unitsClaimed`, `unitsSkipped`, `unitsGap`, `unitsUnexamined`, `accountedFor`, `completeness`, `skipRate`, `claimsChecked`, `claimsFaithful`, `statementsAssessed`, `statementsAccepted`, `gatesHeldBack`, `agentChecks`, `computedBy` |
| `CorpusGap` (⊑ `prov:Entity`) | One part of a source that the Statements don't capture | `rdfs.comment` (the reason), `eval.againstCorpus`, `gapIn`, `unit`, `lines` |
| `Verdict` (⊑ `prov:Entity`) | One judgement on whether a claim says what its passage says, or whether a unit's claims leave anything out | `eval.question`, `claim` or `unit`, `inSource`, `sourceDigest`, `revisions`, `judgedText`, `answer`, `votes`, `correction`, `omissions`, `judgedBy`, `judgeModel`, `judgeProvider`, `skillVersion`, `personaVersion`, `rdfs.comment` (the reason), `prov.generatedAtTime` |
| `SpotCheck` (⊑ `prov:Entity`) | A person's answer on one passage drawn at random: whether anything in it is missing from the Statements | `eval.unit`, `inSource`, `sourceDigest`, `revisions`, `judgedText`, `unitState`, `answer`, `seed`, `process`, `documentGenre`, `cause`, `rdfs.comment` (what is missing), `prov.generatedAtTime` |
| `Method` (⊑ `prov:Plan`) | The deterministic method that computes assessments, with its version and parameters | `eval.version`, `eval.parameters` (JSON) |
| `Heuristic` (⊑ `prov:Plan`) | A modelling rule, written once, that evidence can cite | `rdfs.comment` (the rule), `eval.appliesTo`, `prefers`, `over`, `unless`, `priority`, `weight`, `heuristicMode` |
| `Corpus` (⊑ `dcmitype:Collection`, `prov:Entity`) | The source material Statements are made from, versioned as members are added | `dcterms.hasPart` (its members), `dcterms.isVersionOf`, `prov.wasRevisionOf` |
| `Session` (⊑ `prov:Activity`) | One curation session | `prov.wasAssociatedWith` (its driver), `eval.connectedTo` (a `dcat:DataService` per authenticated source reachable in the session) |

Evidence is linked to what it bears on by Statements in the target's namespace and graph:

```
acme:alice-ev-3   eval:supports   acme:alice-rdf-type-foaf-Person      # a Statement
acme:alice-ev-7   eval:refutes    acme:alice-ev-3                      # evidence about evidence
```

## Bases

Each piece of evidence has one basis, a concept in `BasisScheme`:

| Basis | Meaning |
|---|---|
| `corpus-verbatim` | A passage of the corpus states it, quoted word for word |
| `corpus-inferred` | It follows from passages of the corpus without any of them stating it |
| `heuristic-basis` | A modelling heuristic applies; the evidence cites it |
| `model` | A language model's own knowledge, without a source to quote |
| `web` | A web page, quoted, with its address and the date it was read |
| `authenticated` | A source that needs credentials to read, such as a corporate system, a private repository or a paywalled publication. The evidence names the item (`dcterms:source`) and the session it was found in (`prov:wasGeneratedBy`) |
| `human` | A person's judgement, such as an ontologist's yes or no |

`fidelity` is computed from evidence about what the text says (corpus, heuristic and human bases), `veracity` from evidence about the world (model, web, authenticated and human), and `score` from all of it. A source counts by its own basis, so a web page that supports corpus evidence raises `veracity` and leaves `fidelity` alone. An assessment leaves out a figure that has no evidence behind it: nobody has checked. A figure of 0 means that the evidence refutes it.

A `corpus-verbatim` quotation that isn't in the corpus counts as `corpus-inferred`. The assessment's `rdfs:comment` says so.

## Corpora, sessions and access

Each member of a corpus has an `eval:genre`, a concept in `GenreScheme` (`agent-transcript`, `meeting-notes`, `email-thread`, `chat`, `ticket`, `wiki-page`, `document`, `commit`, `feature-file`, `test-code`, `test-report`, `web-page`), and `dcterms:accessRights`, a concept in `AccessScheme`:

| Access | Meaning |
|---|---|
| `open` | Words from it may leave the corpus, so web research may run. The default |
| `guarded` | Web research may use public terms only: standards, products, technologies, laws and general concepts. Never a quotation, an internal name, a person or an amount. A check compares each query with the sources, but it can miss a paraphrase that reveals something |
| `closed` | Words from it must not leave the corpus. Set by the ontologist, not inferred from markings |

A corpus takes the most restrictive access of its members at that version. A session's driver is the ontologist, or a persona a pipeline acts as (`prov:actedOnBehalfOf` a person). Research in a session may use the driver's connections (`eval:connectedTo`), whatever the access, and, as far as the access allows, the web and models. Evidence with the basis `web` counts for nothing on a closed corpus. An assessment records the corpus version it was computed against (`eval:againstCorpus`), when the namespace has one current version.

## Coverage

An ingest splits each source into **units**: sentences, list items, table rows and the parts of a sentence between semicolons. A **ledger** stored beside the source gives each unit one state:

| State | Meaning |
|---|---|
| `captured` | An independent check found nothing missing |
| `claimed` | A claim covers it, and nobody has checked that the claim is complete |
| `skipped` | Left out on purpose, with a reason |
| `gap` | Something is known to be missing, ambiguous or unreadable |
| `unexamined` | Nothing accounts for it yet |

A `CorpusAssessment` counts them. A `claimed` unit with a current [`complete` verdict](#verdicts) counts as captured. `accountedFor` is the share of units in scope that are captured or claimed. `completeness` is the share that are captured, and is left out until the checks have run. `skipRate` is the share of all units that were skipped. Without a ledger for the current version of every source, there are no figures, and `rdfs:comment` names the source. Each gap is also a `CorpusGap`, deleted once a later ledger closes it.

```
/namespaces/<ns>/CorpusAssessment?apiVersion=eval.chthonios.org/v1
/namespaces/<ns>/CorpusGap?apiVersion=eval.chthonios.org/v1
```

## Verdicts

A check of a corpus asks two questions. Each answer is a `Verdict`.

| `question` | Asks | Named | Passing `answer` | Other answers |
|---|---|---|---|---|
| `faithful` | Does the claim say what its passage says? | `faithful-<member>-<claim>` | `entailed` | `overstated`, `unsupported`, `contradicted`, `unsure` |
| `complete` | Do the unit's claims leave anything out? | `complete-<member>-<unit>` | `complete` | `incomplete`, `unsure` |

`unsure` means the runs disagreed, and it doesn't pass. A faulty claim has a `correction`, the claim as it should read. An incomplete unit has `omissions`, a JSON list of what is missing: its `kind` (fact, condition, exception, date, party or modality), the exact `words` in the unit and what to `add`.

There is one verdict for each question and each claim or unit, and a newer one replaces it. `judgedText` keeps the text the judge saw. A verdict is current while all of these are unchanged:

- The source, by its `sourceDigest`.
- The Statements of the claims it judged: the same names and revisions as in its `revisions`, with none added or removed.
- The passages its judge saw: the section, the unit and its context.

A changed label or background fact doesn't make it stale, and nor does a new model or skill version.

`judgedBy` says who judged: `agents-server` for a check, or `person` for a person who overrules one or reports a miss in a [spot check](#spot-checks), with their reason in `rdfs:comment`.

```
/namespaces/<ns>/Verdict?apiVersion=eval.chthonios.org/v1
```

## Spot checks

A spot check asks a person about one passage drawn at random from a corpus: is anything in it missing from the Statements? Each answer is a `SpotCheck`, named `spot-<member>-<unit>-<time>`, with the time in UTC as `YYYYMMDDHHMMSS`.

| `answer` | Means |
|---|---|
| `nothing-missing` | The person finds nothing missing |
| `missing` | Something is missing. `rdfs.comment` says what, in the person's words |

A miss on a passage that was captured also makes an `incomplete` [verdict](#verdicts) on its unit, with `judgedBy` `person`. A miss on a skipped passage makes only the `SpotCheck`.

No later answer replaces a `SpotCheck`, so misses stay in the record. The only change made to one is its `cause`. It also holds:

- `unitState`: the passage's state when it was drawn, `captured` or `skipped`.
- `inSource`, `sourceDigest`, `revisions` and `judgedText`: the same as on a [verdict](#verdicts).
- `seed`: the seed of the draw.
- `process`: what made and checked the corpus, as one line of text.
- `documentGenre`: the genre of the source, as the concept's name.
- `prov.generatedAtTime`: when the person answered.

When a `SpotCheck` is first stored, the Chthonios server refuses one that lacks `unit` or one of the `eval` fields above, or that has another `answer` or `unitState`.

A miss may also have a `cause`: the first step that went wrong. It is added to the `SpotCheck` after the answer, once the person confirms it.

Name the first cause in this list that fits.

| `cause` | Meaning |
|---|---|
| `not-loaded` | The source's text never reached the stored document, such as a table or an image dropped when it was converted |
| `not-split` | It is in the stored document, and no passage holds it |
| `lost-in-extraction` | A passage holds it, and no claim took it |
| `lost-context` | A claim took it, and lost what the text around the passage, a heading or a table header included, says about it |
| `lost-in-modelling` | A claim's words hold it, and its Statements don't |
| `missed-by-checker` | None of the above. The ingest followed its rules, which don't ask for this, such as something the passage only implies, and the check should have said so. Never for a skipped passage, because no check reads one |

`cause` is one of these words, and the answer `nothing-missing` has none. The Chthonios server checks a `SpotCheck` only when it is first stored. The toolkit checks a `cause` before it adds it. A client that writes a `SpotCheck` again by other means must check it itself.

```
/namespaces/<ns>/SpotCheck?apiVersion=eval.chthonios.org/v1
```

## Gates

A method sets a gate as the Statement's `context:status`. Each gate is `skos:broader` a core status of `context:StatementStatus`, so tools that know only the core lifecycle read it correctly:

| Gate | Broader | When |
|---|---|---|
| `auto-accepted` | `context:accepted` | The fidelity is high, the Statement is clearly ahead of any that competes with it, the rest of its claim is accepted, and the claim's [check](#checks-and-gates) allows it. It is faithful to its source, which may still be wrong |
| `escalated` | `context:draft` | The evidence is inconclusive and other Statements depend on this one, and the claim's [check](#checks-and-gates) doesn't hold it back: a person is asked |
| `insufficient` | `context:candidate` | Otherwise |

A method moves a status only among `context:candidate` and these gates. It never changes a status a person set.

### Checks and gates

Where a ledger has the claim, `auto-accepted` also needs the claim's check. The check of the whole claim is the worst of its own [verdict](#verdicts) and its units'. A check never accepts a Statement that the evidence doesn't. It either keeps the evidence's gate or makes it `insufficient`:

| The whole claim's check | Gate |
|---|---|
| None: no ledger has the claim, or there is no single current corpus | The evidence's. `insufficient` if the stored Assessment has an `evidenceGate` |
| None: it is a type, or has no claim | The evidence's |
| Passed | The evidence's |
| Failed, unsure, or changed since | `insufficient` |
| Never checked, or the checks can't be read, or the ledger is lost | `auto-accepted` if the evidence gives it and the stored Assessment's gate is `auto-accepted`. Otherwise `insufficient` |

A ledger is lost when its source has verdicts but no usable ledger.

So nothing new is accepted without a current check where a ledger has the claim, and what a check held back stays held back until a check passes or a person decides. The exception is a Statement that names no source. It has no check of its own. While the checks can be read, it goes with the other Statements of its claim.

An assessment's `evidenceGate` is the gate the evidence alone would give. It is left out when it is the same as `gate`.

## Competing types

A thing's types are `rdf:type` Statements, scored like any other. Two types of the same subject compete when their classes are `owl:disjointWith` each other, or linked by `eval:competesWith`: alternative modelling choices that aren't disjoint, such as `vcard:Individual` and [`foaf:Person`](../foaf/index.md). An assessment's `margin` is its score less the best competing score.

## Heuristics

The starter heuristics, each with its rule in `rdfs:comment`:

| Heuristic | Prefers | Over | Mode |
|---|---|---|---|
| `contact-only-person` (unless `actor-person`) | `vcard:Individual` | `foaf:Person` | advisory |
| `actor-person` | `foaf:Person` | `vcard:Individual` | advisory |
| `qualified-role` | `org:Membership` | | advisory |
| `formal-organization` | `org:FormalOrganization` | `org:OrganizationalUnit` | advisory |
| `organizational-unit` | `org:OrganizationalUnit` | `org:FormalOrganization` | advisory |
| `fictional-referent` | | `foaf:Person` | constraint |
| `bcp14-requirement` | | | advisory |
| `evaluative-claim` (cited against unsupported value judgements) | | | advisory |

Evidence cites a heuristic with `eval:cites`. A heuristic doesn't count when its `unless` heuristic is also cited about the same Statement. Refuting evidence that cites a `constraint` heuristic sets the score to 0.

# Where it fits

`Evidence`, `Assessment`, `Method` and `Heuristic` are [PROV](../prov/index.md) entities and plans, so provenance tools read them. The gates extend the curation lifecycle in the [context namespace](../context/index.md). The concept schemes are [SKOS](../skos/index.md). Organisations add their own heuristics, in `eval` or in their own namespace.

# Selecting by cogency

Assessments are indexed by `assesses`, `gate`, `score`, `fidelity`, `veracity`, `margin`, `supportSources`, `refuteSources`, `depth` and `dependents`:

```
/namespaces/<ns>/eval-assessments?apiVersion=eval.chthonios.org/v1&w=score > 0.8
/namespaces/<ns>/eval-assessments?apiVersion=eval.chthonios.org/v1&w=gate = skos.chthonios.org/v1/eval/Concept/escalated
```

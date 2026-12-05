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

Part of the [chthonios context reference](../context/index.md). The vocabulary is [`index.ttl`](index.ttl), with the namespace `https://chthonios.org/ns/eval#` (version `1.0.0`). Its current statements can be browsed as a graph in [`index.html`](index.html).

A Statement in a context namespace asserts its triple. `eval` records **why** it is believed: small pieces of evidence for and against it, and an assessment computed from that evidence. The assessment measures **cogency**, how well the evidence justifies the Statement (rational, justified belief). It isn't a claim that the Statement is true.

# The model

| Kind | What it is | Its `spec` |
|---|---|---|
| `Evidence` (⊑ `prov:Entity`) | One atomic piece of evidence, such as "Alice is mentioned as an employee in section 3" | `rdfs.comment` (the claim), `eval.basedOn` (a `Basis`), `eval.quote` (verbatim), `eval.strength` (0 to 1), `eval.sourceKey`, `eval.cites` (a `Heuristic`), `dcterms.source`, `prov.wasAttributedTo` |
| `Assessment` (⊑ `prov:Entity`) | The current cogency of one Statement, named `<statement>-assessment` | `eval.assesses`, `score`, `fidelity`, `veracity`, `margin`, `supportSources`, `refuteSources`, `depth`, `dependents`, `gate`, `computedBy` |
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

`fidelity` is computed from evidence about what the text says (corpus, heuristic and human bases), `veracity` from evidence about the world (model, web, authenticated and human), and `score` from all of it.

## Corpora, sessions and access

Each member of a corpus has an `eval:genre`, a concept in `GenreScheme` (`agent-transcript`, `meeting-notes`, `email-thread`, `chat`, `ticket`, `wiki-page`, `document`, `commit`, `feature-file`, `test-code`, `test-report`, `web-page`), and `dcterms:accessRights`, a concept in `AccessScheme`:

| Access | Meaning |
|---|---|
| `open` | Words from it may leave the corpus, so web research may run. The default |
| `closed` | Words from it must not leave the corpus. Set by the ontologist, not inferred from markings |

A corpus is closed at a version if any member is. A session's driver is the ontologist, or a persona a pipeline acts as (`prov:actedOnBehalfOf` a person). Research in a session may use the driver's connections (`eval:connectedTo`), whatever the access, and, on an open corpus, the web and models. An assessment records the corpus version it was computed against (`eval:againstCorpus`).

## Gates

A method sets a gate as the Statement's `context:status`. Each gate is `skos:broader` a core status of `context:StatementStatus`, so tools that know only the core lifecycle read it correctly:

| Gate | Broader | When |
|---|---|---|
| `auto-accepted` | `context:accepted` | The score is high and clearly ahead of any competing Statement |
| `escalated` | `context:draft` | The evidence is inconclusive and other Statements depend on this one: a person is asked |
| `insufficient` | `context:candidate` | Otherwise |

A method moves a status only among `context:candidate` and these gates. It never changes a status a person set.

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

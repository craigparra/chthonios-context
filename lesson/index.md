---
okf_version: "0.3"
type: Reference
title: Which findings relied on this guidance?
description: Trace a Lesson from source observations through adoption and use to review after a challenge.
tags: [lesson, provenance, adoption, vocabulary, chthonios]
status: draft
---

Part of the [chthonios context reference](../context/index.md). The [Turtle vocabulary](index.ttl) defines `lesson` at `https://chthonios.org/ns/lesson#`.

# Which findings relied on this guidance?

A team uses matching field aliases to find indirect readers of its data. Later it discovers that two systems use the same alias for different fields. Which decisions need review? Start with the exact wording the team adopted. Trace each finding to see whether the alias supplied the evidence or just led the analyst to a contract.

## Follow a revision through five records

All five kinds are [PROV](../prov/index.md) entities under `lesson.chthonios.org/v1`. Give each an owning graph (`inGraph`), attribution (`prov:wasAttributedTo`) and formation time. Keep graph ownership distinct from authorship.

| Kind | What to read |
| --- | --- |
| Contribution | In the source graph, check the `contributor`, `authorityBasis`, `sourceOccurrence` and exact `source`. An `observation` can point directly to a `context.chthonios.org/v1` Statement. A policy submission identifies the service, Activity and Plan. |
| Lesson | In the knowledge graph, identify the continuing subject and its `steward`. |
| LessonRevision | Follow `revisionOf` to the Lesson and `prov:wasRevisionOf` to any predecessor. Read the guidance, rationale, purpose, applicability, limitations, `structuredGuidance` and exact `synthesisedFrom` inputs together. |
| Adoption | In the adopter's graph, follow `adopter`, `adoptsRevision`, `policy` and `authorisedBy`. Check purpose, conditions, level, effective interval and succession terms. |
| AccountOfUse | In the work graph, read one perspective on one Activity, revision and adoption. Check the account author, `performer`, `work`, `concernsActivity`, `concernsRevision`, `underAdoption`, `accountsFor` and `evidence`. Distinguish observation time from recording time. |

Check origins independently. Several reports may describe one occurrence. Use a [Claim](../claim/index.md) if a proposition needs its own identity across assertions. A [Recollection](../memory/index.md) can record retention. Ordinary synthesis requires neither.

## Read the classifications

A revision can have several `lessonType` links into the [LessonTypeScheme](../../namespaces/lesson/ConceptScheme/LessonTypeScheme?apiVersion=skos.chthonios.org%2Fv1). A `technique` gives a method and a `precaution` reduces risk. A `failure-pattern` or `success-pattern` describes recurring circumstances and outcomes. A `heuristic` guides uncertain choices, a `principle` applies across situations and an `exception` identifies a departure from the usual guidance.

Each adoption has one `adoptionLevel` from the [AdoptionLevelScheme](../../namespaces/lesson/ConceptScheme/AdoptionLevelScheme?apiVersion=skos.chthonios.org%2Fv1). Check the mandate and governing rule to establish its force.

| Level | Expectation |
| --- | --- |
| `informative` | Make available for permitted consultation. |
| `recommended` | Prefer where discretion permits. |
| `required-consideration` | Record consideration and disposition before acting. |
| `presumptive` | Apply by default and justify departures. |
| `mandatory` | Require applicable proof or an authorised exception. The underlying outcome requirement still applies. |

## Trace reliance

In this illustrative work graph, a finding itself is the subject of a reliance Statement.

```yaml
apiVersion: context.chthonios.org/v1
kind: Statement
metadata:
  namespace: example-work
  name: dependency
  annotations:
    iac.chthonios.org/parent-resource: prov.chthonios.org/v1/example-work/Entity/audit
spec:
  context: {apiVersion: prov.chthonios.org/v1, kind: Entity, namespace: example-work, name: audit}
  subject: {apiVersion: context.chthonios.org/v1, kind: Statement, namespace: example-work, name: finding}
  predicate: {apiVersion: owl.chthonios.org/v1, kind: ObjectProperty, namespace: lesson, name: reliedUpon}
  object: {apiVersion: lesson.chthonios.org/v1, kind: LessonRevision, namespace: example-guidance, name: alias-check-1}
```

Find incoming `reliedUpon` Statements for the revision, then incoming `accountsFor` Statements for each reliance. Reconcile these accounts with the finding, the assessment's examined evidence and the Decision. An Activity can also have `encountered`, `investigated`, `applied`, `rejected` or `challenged` links. Delivery alone cannot establish reliance. Preserve dissenting accounts and reported uses even when an adoption is missing or expired. Mark the basis unresolved or unauthorised as appropriate.

## Check authority and history

Read the separate [Commitment](../commitment/index.md) Decisions for endorsement (`endorsedBy`), disclosure (`releasedBy`) and adoption (`authorisedBy`). At endorsement compare the pinned revision and complete set of formation Statements and inputs with the Decision's historical `commitment:addresses` targets. A later incoming `corroborates` link leaves that basis intact. A newly attached procedure cannot inherit endorsement. A material change requires a new revision and fresh approval for mandatory use.

A Contribution can contest an assertion, revision or reliance through `challenges`. Check the applicable rule, Determination and Effect for suspension and follow any review duty to its disposition. A challenge, score or `supersedes` link alone grants no authority.

Verify issuer, stable identity and revision against independent history at the decision cutoff. A current listing cannot prove that history. Incomplete pages or protected links can leave impact unknown. Require current clearance before reliance. Share only the authorised wording, conditions and limits for the permitted audience, purpose and period. Keep source identities, private notes, review details and the mapping to protected records within their authorised scope.

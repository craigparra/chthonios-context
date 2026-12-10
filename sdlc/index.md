---
okf_version: "0.3"
type: Reference
title: The sdlc namespace (software delivery traceability)
description: The chthonios vocabulary for the formal structure of agile delivery artefacts - user stories, acceptance criteria, reusable clauses and their boolean combinations, step patterns and step definitions - with decisions, constraints, targets and increments, and the findings (drift, ambiguity, conflict, gaps) and coverage of a version-pinned trace from requirements to test results.
tags: [sdlc, agile, bdd, gherkin, requirements, traceability, testing, vocabulary, namespace, chthonios]
status: draft
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-12-05T00:00:00Z
sources:
  - id: oslc-rm
    resource: https://docs.oasis-open-projects.org/oslc-op/rm/v2.1/requirements-management-spec.html
    title: OSLC Requirements Management Version 2.1
  - id: iso25010
    resource: https://www.iso.org/standard/78176.html
    title: ISO/IEC 25010 Product quality model
---

Part of the [chthonios context reference](../context/index.md). The vocabulary is [`index.ttl`](index.ttl), with the namespace `https://chthonios.org/ns/sdlc#` (version `1.1.0`). Its current statements can be browsed as a graph in [`index.html`](index.html).

`sdlc` traces software delivery from requirements to test results, over time. It defines only what the standards don't: the structure of a user story and an acceptance criterion, reusable clauses, step patterns, decisions, targets, findings and coverage. Requirements, tests, tickets and versions are [OSLC](../oslc/index.md) terms, provenance is [PROV](../prov/index.md), and requirement strength is [BCP 14](../bcp14/index.md). It covers delivery only, not project governance or finance.

# The model

| Kind | What it is |
|---|---|
| `BusinessRequirement`, `UserStory`, `AcceptanceCriterion`, `QualityRequirement`, `Constraint` | Kinds of [`oslc-rm`](../oslc-rm/index.md) `Requirement`. A story `elaborates` a business requirement, and a criterion `elaborates` its story. `strength` gives the BCP 14 keyword |
| `Persona`, `BusinessValue` | Who a story is told from (`asA`) and what it's for (`soThat`). A persona is a `foaf:Agent`, so a pipeline's persona is the same kind of thing |
| `Clause` | One atomic statement, "I clicked login", written once and reused |
| `AllOf`, `AnyOf`, `Not` | Boolean combinations of clauses (`operand`, `negates`). `AllOf` is Gherkin's `And` and `But`; `AnyOf` and `Not` extend it |
| `StepPattern`, `StepDefinition` | A Cucumber expression ("I clicked {string}") that clauses `instantiate`, and the glue code that `implements` it in one `language` |
| `Decision`, `Option` | An architecture decision record: `decisionContext`, the options `considered`, the one it `chose`, `consequence`, `decisionStatus`. A superseded decision is `dcterms:isReplacedBy` its successor |
| `Target`, `Increment` | A stack the requirements are realised in (a Python class, a Java CLI), and one delivered layer of it, which `extends` the one before |
| `Finding` | One problem in the trace (`findingType`, `concerns`), with evidence and a curation status like any claim |

A criterion's `given`, `when` and `then`, and a story's `iWant`, each point to an expression: one clause or a combination.

# Rules

- **Trace links join versions.** A tracked item (BR-12, `login.feature`, PROJ-123) is a resource, and each version of it is an [`oslc-config`](../oslc-config/index.md) `VersionResource` with `dcterms:isVersionOf` the item, `versionId`, `prov:wasRevisionOf` the version before, and the change set or edit that generated it. Links between requirements, criteria, tests and results are made between versions. Drift is then a query: an item whose latest version has lost a link an earlier version had.
- **Expressions are immutable.** A clause is its wording: rewording it makes a new clause that `dcterms:isReplacedBy` replaces the old one. A combination is named after its operands, so the same combination is one shared resource. So "which criteria start from *I clicked login*?" is one query.
- **`operand`, one Statement per member.** Each member of an `AllOf` or `AnyOf` is its own `operand` Statement, so it can be found by a query. `operands` can also give them in step order, as an RDF list.
- **Where an artefact lives is a link.** A ticket, page, email or transcript version `states` the requirement, story or decision version it contains. The same story can be stated in several places, and when they disagree that's a finding.
- **Test results.** A result is an [`oslc-qm`](../oslc-qm/index.md) `TestResult`, with `status` one of the `ResultScheme` notations (`passed`, `failed`, `skipped`, `error`) and `atRevision` the commit tested. A run (`TestExecutionRecord`), a step definition and an increment each name the target they belong to (`forTarget`), so coverage is per target.
- **Gaps are asserted.** A missing link isn't a fact the graph can return, so a gap is a `Finding`. An accepted gap ("no criteria for BR-7, by design") then stays recorded and isn't reopened.

# Concept schemes

| Scheme | Concepts |
|---|---|
| `FindingScheme` | `drift`, `ambiguity`, `conflict`, `gap`, and narrower ones: `stale-trace`, `superseded-decision-in-use`; `vague-term`, `missing-strength`, `missing-value`, `missing-persona`; `contradicting-outcome`, `inconsistent-statement`; `unelaborated-requirement`, `no-acceptance-criteria`, `undefined-step`, `unvalidated-criterion`, `unexecuted-test`, `failing-test`, `orphan-test` |
| `CoverageScheme` | `specified`, `elaborated`, `criteria-defined`, `implemented`, `verified` |
| `QualityScheme` | The eight ISO/IEC 25010 characteristics |
| `ConstraintScheme` | `language`, `runtime`, `platform`, `hosting`, `data-store`, `interface`, `regulatory` |
| `LanguageScheme`, `ResultScheme`, `DecisionStatusScheme` | Programming languages; test results; `proposed`, `accepted`, `superseded`, `deprecated`, `rejected` |
| `MethodologyScheme` | Scrum, Kanban, XP, BDD, TDD, associated artefacts, and continuous integration, delivery and deployment |

Use `continuous-integration` when a team regularly integrates changes into a shared mainline and automatically verifies them. Use `continuous-delivery` when the evidence establishes readiness to release on demand. Use `continuous-deployment` when every passing change goes to production automatically. “CD” alone leaves delivery versus deployment unresolved. Record an individual build or deployment as a [PROV activity](../prov/index.md). [Continuous Integration](https://martinfowler.com/articles/continuousIntegration.html) · [Continuous Delivery](https://martinfowler.com/bliki/ContinuousDelivery.html)

Extend a scheme in your own namespace with a concept whose `skos:broader` is one of these.

# What's deployed

| | Query |
|---|---|
| **Kinds** (`sdlc.chthonios.org/v1`) | [list](../../kinds/CustomResourceDefinition?w=name%20like%20sdlc-chthonios-org-v1%25&offset=0&limit=25) |
| **Statements** | [list](../../namespaces/sdlc/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) |

Always give `apiVersion`: `Constraint`, `Option` and `Result` are also kind names elsewhere.

# Using it

Two criteria sharing one clause:

```yaml
apiVersion: sdlc.chthonios.org/v1
kind: Clause
metadata: { name: c-i-clicked-login, namespace: acme }
spec:
  rdfs: { label: { value: I clicked login, language: en } }
---
apiVersion: context.chthonios.org/v1
kind: Statement
metadata: { name: ac-1-v1-sdlc-given-c-i-clicked-login, namespace: acme }
spec:
  subject:   { namespace: acme, apiVersion: sdlc.chthonios.org/v1, kind: AcceptanceCriterion, name: ac-1-v1 }
  predicate: { namespace: sdlc, apiVersion: owl.chthonios.org/v1, kind: ObjectProperty, name: given }
  object:    { namespace: acme, apiVersion: sdlc.chthonios.org/v1, kind: Clause, name: c-i-clicked-login }
```

A worked example of a whole trace, from a business requirement to a test result and a finding, is `sdlc/examples/example.yaml` in the chthonios-context repository.

# Citations

[1] [OSLC Requirements Management Version 2.1](https://docs.oasis-open-projects.org/oslc-op/rm/v2.1/requirements-management-spec.html)
[2] [ISO/IEC 25010 Product quality model](https://www.iso.org/standard/78176.html)

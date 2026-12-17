---
okf_version: "0.3"
type: Reference
title: Which proposition did the authority accept?
description: Trace a qualified Claim from its original assertions to the decisions and destination graphs that use it.
tags: [claim, promotion, provenance, vocabulary, chthonios]
status: draft
---

Part of the [chthonios context reference](../context/index.md). The [Turtle vocabulary](index.ttl) defines `claim` at `https://chthonios.org/ns/claim#`.

# Which proposition did the authority accept?

Use an ordinary `context.chthonios.org/v1` Statement for a single assertion. Give a proposition a **Claim** when it needs an identity across assertions. A **Promotion** records one authority's adoption of that proposition in a destination graph. Both kinds are PROV entities under `claim.chthonios.org/v1`.

Orders and Billing each say that Ledger reads the Orders field `orderNumber`. Keep each source Statement in its own graph with its author, status and history. Matching triples suggest a comparison. A reviewer checks scope and referents before linking each source to a Claim through `sourceAssertion`. The two authors may have drawn on a single mapping.

## Read the expression as a set

The steward designates a proposition graph through `inGraph`. Record the steward separately from the author (`prov:wasAttributedTo`). Creating a Statement asserts its triple, so keep canonical assertions in that graph alone. A narrower Claim can refine the first and carry these three members there.

| Link from the narrower Claim | Statement | Meaning |
| --- | --- | --- |
| `canonicalStatement` | K2 | Ledger reads orderNumber |
| `qualification` | Q1 | K2 uses the settlement interface |
| `qualification` | Q2 | Contract version 7 governs K2 |

Both qualifications have K2 as subject. For example, this membership Statement names Q1 in an illustrative data namespace.

```yaml
apiVersion: context.chthonios.org/v1
kind: Statement
metadata:
  namespace: claim-demo
  name: member-Q1
  annotations:
    iac.chthonios.org/parent-resource: prov.chthonios.org/v1/claim-demo/Entity/propositions
spec:
  context: {apiVersion: prov.chthonios.org/v1, kind: Entity, namespace: claim-demo, name: propositions}
  subject: {apiVersion: claim.chthonios.org/v1, kind: Claim, namespace: claim-demo, name: claim-2}
  predicate: {apiVersion: owl.chthonios.org/v1, kind: ObjectProperty, namespace: claim, name: qualification}
  object: {apiVersion: context.chthonios.org/v1, kind: Statement, namespace: claim-demo, name: Q1}
```

Read the [Decision](../commitment/index.md) that admitted the expression. Resolve the exact link identities and pinned endpoint revisions for one canonical Statement and every qualification at that decision. Today's links may include spelling corrections. A change in meaning requires a separate Claim. Relations such as `refines` and `equivalentTo` leave evidence and authority with their respective owners.

## Follow the adoption

Check the Promotion's scope, purpose, effective period, responsible authority, authorising Decision and destination graph. In that graph, `incorporates` identifies a separate acceptance Statement whose predicate is `acceptsProposition` and whose object is the promoted Claim.

The [promotion mode scheme](../../namespaces/claim/ConceptScheme/PromotionModeScheme?apiVersion=skos.chthonios.org%2Fv1) has two concepts.

- **referential** — Billing resolves the complete accepted expression by reference.
- **materialised** — Audit records a `localCanonical` and every `localQualification`. Each copy `materialises` its exact original. Both local qualifications must describe the local K2. Use only referential adoption where readers could take the bare triple alone.

Neither K2 nor its copies add independent support. A challenge to K2 concerns both destinations. A challenge to the Orders assertion calls for review of decisions that used that source. Each authority decides whether to suspend reliance.

## Limits of a reading

Search by graph and role. A partial page or a protected link leaves completeness uncertain. Withhold reliance pending authorised resolution or applicable current assurance covering the exact missing basis. Keep protected origins private. A graph check alone establishes neither truth nor permission to act.

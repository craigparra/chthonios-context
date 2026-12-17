# A vocabulary for Claims and promotion

17 December 2026 · Approved · [Implementation plan](../plans/2026-12-17-claim-vocabulary.md) · 2 of 3 · [Context foundations](2026-12-17-context-foundations-design.md) · [Lesson and Ledger](2026-12-17-lesson-vocabulary-design.md)

Orders and Billing separately assert that Ledger consumes Orders data. A reviewer wants to assess the proposition across both sources. If Orders retracts its assertion, the reviewer must still know exactly what was assessed, who asserted it and which organisations relied on it.

A **Claim** gives a proposition an optional, governed identity. A **Promotion** records how an authority incorporated it into a destination graph. Neither requires a Lesson. Use a context Statement directly wherever a single assertion suffices. Keep ordinary ingestion, eval gates and [Recollection](2026-12-16-memory-vocabulary-design.md) unchanged.

## Approaches

| Question | Alternatives and trade-offs | Agreed choice |
| --- | --- | --- |
| Where does Claim live? | Adding fields to Statement merges assertion and proposition histories. Defining Claim in Lesson couples unrelated domains. | Independent vocabulary with two kinds. |
| How is meaning identified? | Matching triples is cheap but misses scope. Purely manual matching misses useful candidates. | Structural matching proposes candidates. Attributable judgement establishes equivalence. Federated owners can agree on a shared Claim. |
| How is meaning expressed? | Links to sources alone depend on their continued availability. A second triple schema duplicates Statement. Unrestricted logical expressions require a reasoning system. | One canonical Statement plus explicit qualifying Statements in a dedicated proposition graph per governing authority. |
| What changes identity? | Mutable Claims or a lineage of revisions can obscure which meaning was promoted. | Each materially different proposition gets its own Claim. Link related meanings explicitly. |
| How does adoption work? | References depend on source access. Copies cost more and may lose provenance. Automatic withdrawal can overrule local judgement. | Support both promotion modes. A challenge triggers review dependencies. Local policy controls the response. |

## Vocabulary and representation

Proposed namespace and prefix `claim`, IRI `https://chthonios.org/ns/claim#`, API version `claim.chthonios.org/v1`. Both kinds specialise `prov:Entity`. Proposed names and cardinalities below apply to completed records. Use the [common graph conventions and revision pins](2026-12-17-context-foundations-design.md#exact-revision-binding). Give each substantive relationship its own context Statement. Keep term definitions in the vocabulary namespace and records in authorised data namespaces.

| Kind | Intrinsic values | Required relationships at use |
| --- | --- | --- |
| Claim | Stable identity, optional readable expression and creation time | One governing graph, one steward, attribution and `canonicalStatement`. Zero or more `qualification` and `sourceAssertion` links. |
| Promotion | Scope, purpose, effective start and optional end | One `promotes` Claim, `destinationGraph`, responsible authority, `promotionMode`, `authorisedBy` Decision and `incorporates` Statement. Materialised promotion also identifies every local constituent. |

Use `claim:inGraph`, `claim:steward`, `prov:wasAttributedTo` and, for formation, `prov:wasGeneratedBy`. The graph owner, author and authority need not coincide. Use PROV agents, including people, organisations and software agents. An authority can manage a proposition without having endorsed its truth.

### Constitutive membership and source assertions

The canonical Statement and the closed set of qualification links define the proposition at a given decision. All members must resolve to exact `context.chthonios.org/v1` Statements in the governing proposition graph. Keep the assertion graph and status of every original source intact. A membership decision records the exact member links and their pins using the [commitment contract](2026-12-16-commitment-vocabulary-design.md). Do not reconstruct historical meaning from today's links. A spelling correction preserving meaning may retain the Claim identity with its earlier expression still recoverable. A changed condition requires a new Claim.

A context Statement asserts its triple on creation. Restrict canonical assertions to the authority's proposition graph. Query explicitly by graph and role, including in cross-namespace queries. A curation status describes review of that expression. Neither its status nor graph membership establishes truth, independent evidence or permission to rely. Ordinary ingestion continues to score candidate Statements in place.

### Worked example

Use short identifiers here with [full references in fixtures](2026-12-17-context-foundations-design.md#one-relationship-one-addressable-statement). Represent “Ledger consumes Orders data” concretely using [`eai:readsField`](../../../eai/index.ttl) from the Ledger IntegrationFlow to the Orders `orderNumber` SchemaComponent. Use that same pair of identified resources in all three assertions.

| Statement | Graph | Assertion | Author and initial status |
| --- | --- | --- | --- |
| S-orders | Orders | Ledger consumes Orders data | Orders analyst, accepted |
| S-billing | Billing | Ledger consumes Orders data | Billing organisation, candidate |
| K | Review authority's proposition graph | Ledger consumes Orders data | Curator, draft |

```text
claim-1   claim:canonicalStatement   K
claim-1   claim:sourceAssertion      S-orders
claim-1   claim:sourceAssertion      S-billing
D1        commitment:assesses        claim-1
D1        commitment:examined        S-orders
D1        commitment:examined        S-billing
```

D1 records the equivalence assessment, including identity of the referents, scope, assessor and reasons. The admitting decision cites D1 and addresses the membership links. Preserve both source statuses and their history through a subsequent retraction. Two sources may reuse one mapping. Verify their origins separately. K and any copies add zero independent support. Use `eval:supports` and `eval:refutes` only from `eval:Evidence` to eligible targets. A reviewer can challenge the membership Statement independently of the source assertion.

For a narrower Claim claim-2, give it its own canonical Statement K2. A qualification Q1 says that the consumption described by K2 uses the settlement interface. Q2 identifies contract version 7 as governing that consumption. Both have K2 as subject and domain predicates with explicit references as objects. Record `claim-2 qualification Q1`, `claim-2 qualification Q2` and `claim-2 refines claim-1`. Q1 and Q2 constrain the same consumption. A recipient cannot safely extract the bare triple as the promoted meaning.

Use individual object properties `equivalentTo`, `refines`, `qualifies`, `contradicts`, `corrects` and `generalises` between Claims and reuse `prov:wasDerivedFrom` for derivation. Each is a contestable assertion. Check overlapping scope for contradiction. Equivalence carries no implicit transfer of evidence, endorsement or authority. Independent stewards can retain equivalent Claims or create a third shared Claim with protected derivation links to both. Never collapse identities automatically.

## Promotion and review

Use `claim:PromotionModeScheme` with `referential` and `materialised`. Both create a separately attributable assertion in the destination graph. Proposed pattern for the referential case:

```text
acceptance-1 = (billing-authority, claim:acceptsProposition, claim-2)
P1   claim:promotes            claim-2
P1   claim:destinationGraph    billing-knowledge
P1   claim:incorporates        acceptance-1
P1   claim:promotionMode       referential
P1   claim:authorisedBy        decision-1
```

The Decision identifies its actor, authority basis, scope, time, exact Claim and accepted membership basis, and relies on Determinations identifying what was examined. Pin the target of acceptance-1 and the references used by the decision. Confirm the full expression can be resolved for the permitted use. If unavailable, withhold reliance pending authorised resolution.

A materialised promotion P2 also has its own local acceptance Statement. Link P2 to a complete local set using `claim:localCanonical` and `claim:localQualification`. Bind every local Statement to its exact original with `claim:materialises`. Rebind internal references such as Q1's subject to the local counterpart of K2. Reject missing, extra or altered meaning. Consumers must read the set together. Where a destination exposes unqualified triples without this check, permit only referential promotion of qualified Claims. A local copy adds no independent origin.

### Which promotions need review?

Proposed fixture for a challenge to S-orders. Both authorities accept the same qualified expression. They reached their decisions on different evidence.

```text
decision-1   commitment:reliesOn   review-1
review-1     commitment:assesses   claim-2
review-1     commitment:examined   S-orders
review-1     commitment:examined   settlement-terms-7
finding-1    claim:reliedOnPromotion P1
P2           claim:authorisedBy    decision-2
decision-2   commitment:reliesOn   review-2
review-2     commitment:assesses   claim-2
review-2     commitment:examined   independent-contract-trace
finding-2    claim:reliedOnPromotion P2
counterexample claim:challenges    S-orders
```

Pin each dependency. Reverse lookup through `examined`, `reliesOn`, `authorisedBy` and `reliedOnPromotion` identifies P1 and finding-1 for review. Examining evidence warrants checking its significance. Review-1 records material reliance on S-orders for the reader identity and on the terms for the qualifications. Review-2 independently establishes both. Record why finding-2 stands. The challenge also reaches claim-1 through its source link. Neither refinement nor equivalence alone establishes dependence. A challenge to K2 itself reaches both promotions through constitutive membership.

Record the challenge in the challenger's graph. Preserve all evidence. An authority may retain, qualify through a distinct Claim, suspend or withdraw local reliance. Use a Decision or applicable policy and Effects with explicit times. Immediate suspension requires local authority.

Use direct access when permitted. Otherwise a disclosure Decision binds an approved `prov:Entity` representation to its wording, conditions, audience, purpose, period and exact basis. Keep protected origin links separate. Where a recipient cannot inspect originals, provide an authorised complete expression with a protected binding and current assurance, or withhold promotion. A materially different redaction or generalisation requires an independently assessable Claim.

## Checks and delivery

- Verify the direct Statement path and the two-graph example. Query by canonical, source, qualification, promotion destination and local counterpart. Demonstrate different local outcomes after one challenge.
- Reject a second canonical member, an RDF Statement in place of a context Statement, an incomplete qualification set and an unauthorised copy. A partial view is indeterminate. Confirm structural equality never performs consolidation.
- Use the [common validation split](2026-12-17-context-foundations-design.md#bounded-graph-profiles). Check the local rules declaratively. Check complete correspondence, meaning, origin independence and authorisation through explicit consumer or service checks.
- Supply Turtle, IRI mappings, prefix and load-order entries, generated resources, a linked served overview and separate offline examples. Follow the [pack pipeline](../../../README.md) and verify both kinds, scheme membership and versioned references. No new eval method, matching engine, general reasoning or changes to ingest.

The builder chooses concrete identifiers, organisation of fixture files and query implementation. Test behaviour with independently supplied records. Live integration belongs to 3.3f.

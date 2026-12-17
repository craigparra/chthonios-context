# Context foundations for revision identity and graph profiles

17 December 2026 · Approved · [Implementation plan](../plans/2026-12-17-context-foundations.md) · 1 of 3 · [Claim](2026-12-17-claim-vocabulary-design.md) · [Lesson and Ledger](2026-12-17-lesson-vocabulary-design.md)

A reviewer following a finding back to a mapping needs the mapping that the analyst saw. An address may now resolve to a different resource, even one with the same revision number. A reviewer with limited access might see no mapping at all. The two cases require different answers.

The agreed design adds revision predicates to `context` and small reusable graph profiles alongside JSON Schema. The names, file layout, example identifiers and precise rule format below are proposals for review. No new core kind is required.

## Approaches

| Decision | Alternatives and trade-offs | Choice |
| --- | --- | --- |
| Exact references | Repeating values on each relationship makes sharing difficult. A new revision kind duplicates the role of a versioned PROV entity. | Use one `prov:Entity` per identified revision within an authorised boundary. Put the predicates in Context so neither Claim nor Lesson owns them. |
| Completeness | Per-vocabulary checks repeat work. Service-managed profile resources introduce a second lifecycle. SHACL would require an RDF projection that preserves named Statement identities and visibility. | Extract the bounded rules already used by the [Commitment reader](../../../installer/test/commitment-profile.js) into JSON Schema validated documents. Keep [the pack's SHACL exclusion](../../../README.md#exclusions). |
| Timing | Rejecting every incomplete write obstructs incremental construction. Checking only on publication misses earlier uses. | Authors may check progress at any time. Consequential operations require their own complete checks. |
| Restricted evidence | Binary validation conflates a known defect with a partial view. Three results alone leave a recipient unable to act on protected evidence. | Use three results and let an authorised service consider separate delegated assurance. |

## One relationship, one addressable Statement

Use [the pack's Statement model](../../../context/index.md#how-it-differs-from-rdfstatement). Store intrinsic values on a resource. Write each link, including classifications and attribution for new kinds, once as a named `context.chthonios.org/v1` Statement. Retain neighbouring vocabularies' existing field placements. Use the asserting party's named graph (`prov:Entity`), matching `spec.context` and parent-resource annotation. Look up graph ownership independently. A reviewer's assertion about another graph's record belongs to the reviewer's authorised graph.

In all three designs the short names in examples stand for full references. Use `apiVersion`, kind, namespace where applicable and name. Preserve spelling and compare resource names case-insensitively. Resolve the predicate by its complete term reference too. For instance, `context:revisionOf` names an `owl.chthonios.org/v1` ObjectProperty in namespace `context`. Keep domain records in data namespaces. Track the curation status of substantive Statements with separate status Statements in the same graph. Metadata Statements need no recursive status chain.

## Exact revision binding

Proposed terms follow the hand-written [status term precedent](../../../context/status.yaml). Attach the following facts as Statements. A revision entity describes the exact source, without requiring the source bytes to be copied.

| Subject | Predicate | Object |
| --- | --- | --- |
| Revision entity | `context:revisionOf` | One full reference to the original resource, including a context Statement where appropriate |
| Revision entity | `context:issuingContext` | One stable server identifier that survives address changes |
| Revision entity | `context:resourceIdentity` | One stable resource identifier within that issuer, distinct across recreations |
| Revision entity | `context:resourceRevision` | One exact opaque revision value as text |
| Relationship Statement | `context:objectRevision` or `context:subjectRevision` | One revision entity per endpoint requiring a pin |

Use `prov:specializationOf` for an appropriate PROV specialisation. The generic binding works for resources outside PROV's Entity hierarchy. Keep the ordinary reference unextended. Put the version on the relationship that used it, so the same object can be cited at different revisions. A named LessonRevision identifies the guidance. Its underlying service resource version is a separate fact.

### Ledger example

```text
source-link   = (C1, lesson:source, orders-mapping)
source-pin    = (source-link, context:objectRevision, mapping-at-7)
mapping-at-7    context:revisionOf        orders-mapping
                context:issuingContext    "urn:example:orders"
                context:resourceIdentity  "mapping-41"
                context:resourceRevision  "7"
```

Resolve the original address relative to the issuer named by the pin. Verify that the reference matches the designated endpoint and that issuer, identity and revision match independent records for that historical cutoff. A later revision cannot fill a gap. If a name was reused, an independently verified historical binding can still establish the old reference. Never substitute the recreated resource. Keep source occurrence identity and derivation when counting origins. Two different reports of one observation provide one origin.

Require pins for consequential evidence, constitutive membership, decisions and historical use. Bind the revision of a cited link when it too is evidence. Term lookups and the pin metadata used to establish a binding do not require recursive pins. Keep recorded time distinct from occurrence, assessment and effective time. The [memory](2026-12-16-memory-vocabulary-design.md) and [commitment](2026-12-16-commitment-vocabulary-design.md) contracts continue to work unchanged.

## Bounded graph profiles

A profile document names its version, intended operation, subject type and a list of direct predicates. A closed JSON Schema checks the document itself. The example checks one required link in the adopter’s graph.

```yaml
version: "1"
operation: adopt
subject: {apiVersion: lesson.chthonios.org/v1, kind: Adoption}
links:
  - predicate: {apiVersion: owl.chthonios.org/v1, namespace: lesson, kind: ObjectProperty, name: adoptsRevision}
    minimum: 1
    maximum: 1
    targets: [{apiVersion: lesson.chthonios.org/v1, kind: LessonRevision}]
    graph: owning
    pin: object
```

Support only direct link counts, explicit endpoint types, resolution, permitted predicates, optional SKOS scheme membership, graph consistency and revision binding. Count actual link identities. Duplicate links cannot satisfy a uniqueness requirement. Check predicates within the declared profile vocabulary and preserve unrelated facts, including status and provenance. For agreed extensions accept an explicitly allowed local scheme with a verified direct `skos:broader` link to a permitted core concept. Reject ambiguous level mappings. No expressions, joins, arbitrary paths, inference, scoring, policy language or embedded code.

In this increment a local test adapter supplies example records and independent facts like the [Orders history](../../../commitment/examples/orders.json). The caller supplies the selected profile version, subject, authorised graph scope, cutoff and evidence of completeness for each lookup. Use separate checks on related subjects where the operation requires them. The caller assembles the evidence set and checks cross-record invariants. A page of results, filtered view or failed read cannot establish absence.

| Layer | Scope |
| --- | --- |
| Generated JSON Schema | Check each resource's shape, allowed properties, types and reference structures. A link to another record can be structurally valid and unresolved. |
| Statement advice | Retain existing local write guards such as [eval subject and target checks](../../../default/CustomResourceDefinitions/Statement.yaml). No new global write gate in this increment. |
| Common profile reader | Validate the authorised set of records against the bounded rules. Normalise graph references, resolve targets and compare supplied independent bindings. |
| Authorised service | Determine scope completeness, authority, independence, actual meaning, time validity, policy effects, confidentiality and whether the operation may proceed. Recheck before acting. |

Candidate construction permits incomplete graphs. Draft review checks identity, attribution and defining links. Promotion or endorsement requires the exact proposition or revision and the assessment basis. Disclosure also checks approved content and the permitted audience. Adoption and reliance check the precise decision, scope and current basis. These are operations with separate profiles. They leave the existing status scheme and ingestion gates intact.

### Results and assurance

Return **satisfied** when all required checks are established, **violated** for a demonstrated breach and **indeterminate** for unresolved checks. Within the authorised evaluation a proven violation takes precedence, then uncertainty. An upper bound exceeded by visible records is proven. A missing required link is a violation only under complete coverage. Report rule, subject and evidence only to authorised reviewers.

A trusted reviewer can check protected facts and issue a `commitment:Determination` for an exact target, criterion, basis, time and purpose. The service checks the reviewer's authority, permitted scope, freshness and applicable policy. Keep the direct result and the assurance separately. An accepted assurance may cover an otherwise unverifiable requirement. It cannot erase a known violation. Uncovered uncertainty blocks consequential reliance. Compare two indistinguishable restricted cases, routine review and confidential suspension. Neither counts, error details, identifiers nor the recipient's result may expose the hidden difference. Check the protected basis privately before any effect.

## Delivery and checks

Include core term resources in the [installer load](../../../installer/src/build/plan.js) and maintainer sequence alongside the existing core terms. Test fresh install, upgrade and removal ownership. Keep the common reader and profiles as versioned offline files for this increment. Document the contracts in served pages. A consumer of a deployment discovers terms and kinds through Chthonios. Local files supply independent offline examples only.

Exercise a valid binding, wrong endpoint, wrong API group, recreated identity at revision 7, stale revision, wrong scheme, wrong graph, incomplete page, denied evidence and expired assurance. Prove that a complete lookup with a dangling target violates the profile while a restricted lookup remains indeterminate. Reject unsupported profile syntax. Keep existing Memory and Commitment tests passing without requiring migration.

The builder chooses module boundaries, serialisation details and test helpers. Leave runtime deployment, profile management as service resources, archive operations (3.3e) and live cross-service verification (3.3f) outside this design.

# A vocabulary for Lessons and their use

17 December 2026 · Approved · [Implementation plan](../plans/2026-12-17-lesson-vocabulary.md) · 3 of 3 · [Foundations](2026-12-17-context-foundations-design.md) · [Claim](2026-12-17-claim-vocabulary-design.md) · [Approved 3.3d contract](../../../../chthonios-context-agents-server/docs/superpowers/specs/2026-12-17-class-memory-design.md#shared-contract-with-chthonios-context) · [Handoff](../../../../chthonios-context-agents-server/docs/superpowers/notes/2026-12-17-lesson-vocabulary.md)

**Can we still explain why an analyst followed a technique after its authors have retired and the technique has been corrected?** A Lesson synthesises practical guidance. Keep the knowledge, its evidence, its adoption and its actual use independently traceable. People, organisations and software agents can contribute, learn and challenge. A class adopts a particular revision for a use in its own graph. The Lesson can outlive the class.

This is the Context counterpart of the offline Ledger rehearsal at agent-server commit `34d6f0a`. The exchange is by agreed logical records and expected answers. Nothing in a build, fixture, test or runtime lookup reads the adjacent checkout.

## Approaches

| Question | Alternatives and trade-offs | Agreed choice |
| --- | --- | --- |
| How does knowledge change? | Resource history hides the individual guidance versions from ordinary links. Independent Lessons per version obscure continuity. | Stable Lesson and separately addressable LessonRevisions. |
| What does the author supply? | Narrative alone limits structured use. Requiring a complete procedure excludes informal learning. | Readable guidance with optional structured expressions. Multiple SKOS classifications per revision. |
| Who contributed what? | Bare evidence links lose the occasion of submission. A Recollection means someone retained material. | A Contribution can precede synthesis and inform several Lessons. Record its actual source and authority. |
| Who adopts and governs? | Class-only adoption excludes other participants. Decisions alone lack a stable target for use and suspension. New governance kinds duplicate existing ones. | General Adoption plus existing Commitment records. Each adopter controls its practice. |
| Who says it was used? | Activity-level links obscure reliance by individual findings. A second occurrence kind duplicates PROV. | Multiple AccountOfUse records for the same Activity. Express each use and dispute through addressable Statements. |
| How much to store in the graph? | Editable relationship lists duplicate links. Making every intrinsic value a separate Statement fragments readable guidance. | Keep intrinsic values on records. Use indexed Statements for relationships, including contested ones. |

## Five kinds and two schemes

Proposed prefix and namespace `lesson`, IRI `https://chthonios.org/ns/lesson#`, API version `lesson.chthonios.org/v1`. All five kinds specialise `prov:Entity`. The following term names, example IDs and minimum profile details are design proposals. Use [full references, graph attribution and historical bindings](2026-12-17-context-foundations-design.md#one-relationship-one-addressable-statement) throughout. Every new record has an owning named graph, attribution and formation time. Proposed links include `lesson:inGraph`, `prov:wasAttributedTo` and `prov:wasGeneratedBy`. Keep graph ownership, authorship and stewardship distinct.

| Kind | Intrinsic information | Principal links at completion |
| --- | --- | --- |
| Contribution | Circumstances, outcome, submission time and deliberate or policy submission | One accountable contributor, source occurrence, exact `source` references, evidence, authority and any observations. Pin originating class and persona revisions where applicable. For policy capture identify the responsible service, Activity and exact Plan used. |
| Lesson | Stable identity, title, subject and origin | Author and accountable `steward`. Keep stewardship changes attributable. A Lesson can serve many adopters. |
| LessonRevision | Revision identifier unique within its Lesson, guidance, rationale, purpose, applicability and limitations | Exactly one `revisionOf` Lesson, author, predecessor where present via `prov:wasRevisionOf`, one or more `lessonType` links and exact `synthesisedFrom` basis at endorsement. Optional `structuredGuidance` links. |
| Adoption | Purpose, conditions, effective interval and succession terms | One `adopter`, one `adoptsRevision`, one `adoptionLevel`, applicable policy and one `authorisedBy` Decision for active use. Keep prior adoptions. |
| AccountOfUse | Time observed, time recorded, reasons and perspective | Account author, `performer`, one `concernsActivity` PROV Activity, work, exact revision, applicable `underAdoption`, `accountsFor` links to specific use Statements, evidence and any consequential finding or decision. |

Use one account per perspective, activity, revision and adoption combination. Multiple relationships can coexist. A class or programme can be represented by its authorised identity without introducing a class kind. Use PROV Person, Organization and SoftwareAgent where appropriate. A human may submit another author's research. An organisation may contribute an investigation. A service may record an occurrence for an inactive participant. None acquires endorsement authority by contributing.

`LessonTypeScheme` permits overlapping technique, precaution, failure pattern, success pattern, heuristic, principle and exception concepts. `AdoptionLevelScheme` has one applicable level per adoption. Allow controlled SKOS extensions under the [common scheme rule](2026-12-17-context-foundations-design.md#bounded-graph-profiles).

| Level | Expected behaviour |
| --- | --- |
| Informative | Make available for permitted consultation. |
| Recommended | Prefer where relevant within discretionary choices. |
| Required consideration | Require recorded consideration and disposition before the governed act. |
| Presumptive | Apply by default. Require justification for departure. |
| Mandatory | Require applicable proof or an authorised exception. The underlying outcome requirement remains in force. |

A level describes the expectation. The mandate, governing rule and authority establish its force. Resolve mandatory requirements independently of discretionary ranking.

## Meaning, evidence and use

A direct source Statement can describe an observation or interpretation. Link a [Claim](2026-12-17-claim-vocabulary-design.md) only where separate proposition identity or governance is useful. A [Recollection](2026-12-16-memory-vocabulary-design.md) records retention. Neither is required for ordinary synthesis. Structured expressions can cite procedures, policies, Requirements or Claims. A material change of meaning, including a new condition introduced by structured guidance, requires a new revision. Reject conflicting representations at endorsement.

Freeze the actual formation basis with exact `synthesisedFrom` links from the revision. A later Contribution can `corroborate`, `challenge` or identify a limitation without revising L1. Proposed predicate names are `corroborates`, `challenges` and `identifiesLimitation`. A challenge can target the exact supporting assertion, Claim, LessonRevision or reliance Statement. The challenge is itself a Statement. Keep any review, duty and disposition separately.

**Proposed endorsement check.** At approval, compare the complete authorised formation graph at the recorded cutoff with the exact set addressed by the endorsement Decision. Include the pinned L1 record and enumerate the individual `revisionOf`, predecessor, attribution, classification, `synthesisedFrom` and `structuredGuidance` Statements as `commitment:addresses` targets. Pin those links and their inputs. The approved set for L1 includes the two formation links to C1 and C2 and no structured procedure. The Decision's own input set must be independently verifiable at that cutoff. A current listing alone cannot supply it.

Test that a third `synthesisedFrom` link or a newly attached procedure cannot acquire the earlier endorsement even if the underlying L1 resource version is unchanged. A missing approved link requires resolution against the historical record. Preserve the original endorsement and block use of a mismatched set until resolved. An incoming `corroborates` link leaves that set intact.

Use `refines`, `generalises`, `complements`, `contradicts`, `supersedes` and `prov:wasDerivedFrom` between Lessons or between revisions. Check the two levels independently. Preserve earlier disagreement. Supersession expresses replacement guidance and confers no adoption authority. A Contribution arising from application can inform a different Lesson and explain the derivation.

### A linked Ledger example

Each line below denotes a named context Statement. Identifiers are abbreviated. The examples use protected Orders records, a steward's knowledge graph, a separate class adoption graph and a Billing work graph. The class graph endures across retirements. Record the source of every use account independently of its performer.

```text
C1       lesson:source            orders-mapping
C1       lesson:observation       S-orders-reader
C2       lesson:observation       S-other-reader
C-copy   prov:wasDerivedFrom      C1
L        lesson:steward           knowledge-office
L1       lesson:revisionOf        L
L1       lesson:synthesisedFrom   C1
L1       lesson:synthesisedFrom   C2
L1       lesson:lessonType        technique
A1       lesson:adopter           analyst-class
A1       lesson:adoptsRevision    L1
A1       lesson:adoptionLevel     mandatory
A1       lesson:authorisedBy      approve-1
U1       lesson:concernsActivity  check-82
U1       lesson:underAdoption     A1
U1       lesson:accountsFor       reliance-82
reliance-82 = (finding-82, lesson:reliedUpon, L1)
U2       lesson:concernsActivity  check-83
U2       lesson:underAdoption     A1
U2       lesson:accountsFor       investigation-83
investigation-83 = (check-83, lesson:investigated, L1)
finding-83  prov:wasDerivedFrom   contract-proof-83
C3       lesson:challenges        L1
L2       lesson:revisionOf        L
L2       prov:wasRevisionOf       L1
L2       lesson:synthesisedFrom   C3
L2       lesson:synthesisedFrom   contract-proof-83
A2       lesson:adopter           analyst-class
A2       lesson:adoptsRevision    L2
A2       lesson:adoptionLevel     mandatory
A2       lesson:authorisedBy      approve-2
```

Use [the mapping-at-7 binding](2026-12-17-context-foundations-design.md#ledger-example) on C1's source link. In the fixture, give the second mapping an independently verified origin. The derived report cites the same source occurrence as C1. Assess origin independence separately from document count. The [two assertions of one Claim](2026-12-17-claim-vocabulary-design.md#worked-example) are a distinct case from these two successful observations about different readers.

Use predicates `encountered`, `investigated`, `applied`, `reliedUpon`, `rejected` and `challenged` with the exact revision as object. Use the relevant activity as subject for conduct and preferably the individual finding Statement as subject for consequential reliance. Distinguish an account of challenging a revision (`challenged`) from a submission contesting its content (`challenges`). Link the actual contest where applicable. A platform's delivery observation, the analyst's declaration and a reviewer's contrary account may coexist. An offer proves neither delivery nor reliance.

**Use without approval.** Follow 3.3d's exact adoption requirement for a complete AccountOfUse. My proposed handling of an observation with no identifiable adoption is to preserve the attributed use Statement and activity immediately. An incomplete account can point to it during investigation. Never fabricate an adoption. Include the finding in reverse lookups and report the unresolved basis to authorised reviewers. When the performer cites a suspended or expired A1, preserve that exact link. The account can be complete while the reliance was unauthorised.

For the impact query, find `reliedUpon` Statements with object L1, then `accountsFor` links targeting each such Statement. Follow each account to the exact A1 and activity, and its finding to the decision basis. Check agreement of all revision bindings. Reverse lookup from a disputed assertion must also reach affected formation bases and adoptions. Check completeness against the authorised scope before concluding no further uses exist. Finding 83 stands on positive contract evidence and a review determination. Absence of a reliance edge alone cannot establish independence.

## Governance and release

Reuse the [Commitment contract](../../../commitment/index.md). A specialist Determination assesses an exact revision against a Requirement, identifies evidence examined, reasons, outcome, assessor and both relevant times. Separate Decisions govern endorsement, release and adoption. Each identifies actor, mandate, time, scope and subjects. Link the assessments relied upon. Use Effects for consequences under the applicable rules. A challenge or score alone changes no duty.

Proposed mapping for the first increment keeps Commitment's existing scheme checks. Use a suitable existing general decision or effect type, with specific role predicates on the affected records. For Ledger, use separate `commitment:disposition` Decisions. Link the revision by `lesson:endorsedBy`, the release entity by `lesson:releasedBy` and the adoption by `lesson:authorisedBy` to the corresponding Decisions. Model suspension with an `amend` Effect that `affects` A1, cites the applicable Requirement and supporting facts, and records the effective interval. Keep any review Obligation, successor Commitment and Coverage, assessment and final disposition separately traceable.

Direct access is appropriate within a permitted boundary. Otherwise release an approved `prov:Entity` with the exact wording, conditions, audience, purpose, limitations and validity period bound by the disclosure Decision. Keep links to the original, assessments, source identities, private notes and review details protected. Use an authorised delivery identity with a protected mapping to L1 and A1 where direct identifiers cannot be exposed. Apply the same protection to use records. Reject wording changes or expired grants. A materially different generalisation needs independent synthesis or a new Claim and assessment. Only a faithful representation retains the original meaning.

## Ledger exchange and acceptance checks

The local example supplies independent records, chronological views and expected query results. Use the [3.3d rehearsal](../../../../chthonios-context-agents-server/docs/superpowers/specs/2026-12-17-class-memory-design.md#ledger-rehearsal) as the comparison. These are required outcomes for future fixtures.

| Question | Expected observation |
| --- | --- |
| How many independent origins support L1? | Two. C1 follows `orderNumber` in mapping 7. C2 finds a different reader in another mapping. C-copy adds zero. Recovering a lost acknowledgement adds zero. An unknown origin remains unverified. |
| What survives retirement? | Both submissions, authors, exact source bindings, custody, the class graph and the Lesson history remain traceable when no original analyst is active. A new appointment cannot read the private note. |
| What reaches Billing? | For eligible reviewed mappings, use a matching alias as evidence of an indirect reader, assuming unique aliases. Include approved use and limits only. A1 requires the check and permits independently assessed contract tracing from the outset. |
| What did prior decisions rely on? | Resolve L1, A1, each account, actor, work, exact evidence and decision. Finding 82 depended on L1. Finding 83 used the alias to locate independent contract proof. A later supporting observation leaves L1, its original synthesis links and A1 unchanged. |
| What happens on alias reuse? | C3 records a second namespace using the alias for an unrelated field. Invalidate the pending proof for certification even if notification is lost. A policy Effect suspends affected reliance before L2. Preserve L1, the original decisions and review history. Route one review duty for 82 to its successor. Record why 83 stands. |
| Can Billing still fulfil its duty? | The Secretariat's separate Billing duty stays open. Independently check alternative authority and contract evidence identifying the actual reader. Fresh assessment and proof permit a new certification. A separate disposition closes the duty. Unavailable or insufficient proof leaves it open. |
| When is L2 usable? | L2 treats aliases as leads and requires namespace and contract verification. Fresh assessment, endorsement and disclosure plus explicit mandatory approval establish A2. Publication alone leaves A1 suspended. Retain L1 for authorised historical review. |

Also test an unrelated change, the successor reaffirming 82 from independent proof, and a branch where its review remains open through new certification and A2. In a confidential pair compare routine pending review with a hidden suspension. Require fresh clearance in both, expose the same permitted guidance and alternative, and prevent hidden details leaking through results. Verify a person contributing research, an organisation adopting guidance, and a software service making an attributed policy submission without appointment fields.

## Validation and delivery boundary

Apply the [progressive profile contract](2026-12-17-context-foundations-design.md#bounded-graph-profiles). A candidate can be incomplete. For endorsement require a complete revision with an author, Lesson, classification and resolvable formation basis. Before adoption check exact revision, authority, purpose, conditions, level, validity and succession. Before reliance check the current revision, adoption, approved disclosure and applicable decisions. Check challenge impact and outstanding duties separately. A changed mandatory procedure needs explicit approval.

| Negative example | Expected handling |
| --- | --- |
| Malformed reference or intrinsic value | Reject with the applicable resource schema. |
| Unresolved evidence in a complete view | Profile violation. A withheld view is indeterminate. |
| Recreated mapping at the same name and revision | Reject the mismatched identity using independent historical evidence. |
| Adoption with no revision or only a Lesson | Fails the adoption profile. |
| `rdf.chthonios.org/v1` Statement as a finding assertion | Reject the wrong API group even if its name matches. |
| Denied disclosure, self-approval without authority, stale or disputed proof | Service withholds the effect. Graph completeness cannot authorise it. |

Supply source Turtle, mappings, prefix and load-order entries, generated resources, served documentation and separate linked examples with expected results. Keep examples out of the installer load. Verify offline schemas, profiles, scheme extensions, bound queries and pack contents. Discover the installed contract through versioned service calls at integration. Builders choose file organisation, identifiers and helper structure.

Do not implement agent execution, dispatch, appointments or model behaviour here. The offline example demonstrates the information required for checks. It does not establish live access control, persistence or recovery. Agent-server preservation stays in 3.3e and live verification in 3.3f.

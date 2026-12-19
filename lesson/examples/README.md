# Ledger review after alias reuse

Billing found three possible readers of `orderNumber`. An alias match supported a decision on an export, led to independent proof for an archive and still awaited certification for a report. When another namespace reused the alias, those three cases needed different treatment.

## Run the exchange offline

From the repository root with Node.js 20+, the installer dependencies and the [Python environment](../../docs/change-a-vocabulary.md#before-you-begin) present, run the checks below. The installer ships the [Lesson definitions](../index.md) only. Keep these synthetic protected records, `lesson-demo` and the [local profiles](../../profiles/README.md) out of a service load.

```sh
.venv/bin/python -I tools/validate-profiles.py
node --test installer/test/lesson-*.test.js
```

`lessonView` reads cumulative YAML in order through the requested stage. Each matching JSON file supplies separate information about ownership, history, timing, visibility, grants or coverage. Optional variants select additional labelled records or change the view. Avoid combining variants as a single history.

| Stage | Data and independent facts | New information |
| --- | --- | --- |
| formation | [YAML](formation.yaml) · [JSON](formation.json) | Orders submissions, custody and synthesis |
| approval | [YAML](approval.yaml) · [JSON](approval.json) | Review, endorsement, release and adoption |
| use | [YAML](use.yaml) · [JSON](use.json) | Billing accounts, findings and decisions |
| challenge | [YAML](challenge.yaml) · [JSON](challenge.json) | Conflict, suspension, review and separate duties |
| correction | [YAML](correction.yaml) · [JSON](correction.json) | New procedure, release and adoption |

The following queries run inside an authorised snapshot. `links` selects `context.chthonios.org/v1` Statements by full graph, subject and predicate. `ref` supplies `lesson-demo` and the kind's API version, including `lesson.chthonios.org/v1` for the five Lesson kinds, `prov.chthonios.org/v1` for graph Entities and `commitment.chthonios.org/v1` for Decisions, Determinations and Coverage. `term` selects an `owl.chthonios.org/v1` ObjectProperty in the given vocabulary namespace. Only resource names compare case-insensitively.

```sh
node --input-type=module <<'JS'
import { formation, lessonView, links, ref, term } from './installer/test/lesson-formation.js'
import { approval, approvalRequest, publicReply } from './installer/test/lesson-approval.js'
import { usesOf } from './installer/test/lesson-use.js'
import { deliveryAt, impactOf, ledgerAt } from './installer/test/lesson-review.js'

const L1 = ref('LessonRevision', 'L1')
const A1 = ref('Adoption', 'A1')
function show(view, graph, subject, predicate) {
  const hits = links(view, ref('Entity', graph), subject, predicate)
  console.log(hits.map(d => [d.metadata.name, d.spec.object.name]))
}

const retired = lessonView('formation', 'retired')
show(retired, 'knowledge', L1, term('lesson', 'synthesisedFrom'))
show(retired, 'orders', ref('Contribution', 'C1'), term('prov', 'wasAttributedTo'))
console.log(formation(retired, L1), retired.formation.custody)

const approved = lessonView('approval')
show(approved, 'class', A1, term('lesson', 'authorisedBy'))
console.log(publicReply(approval(approved, L1, A1, approvalRequest(approved, A1))))

const used = lessonView('use')
show(used, 'billing', ref('AccountOfUse', 'U1'), term('lesson', 'accountsFor'))
console.log(usesOf(used, L1))

const v = lessonView('correction')
show(v, 'billing', ref('Contribution', 'C3'), term('lesson', 'challenges'))
show(v, 'billing', ref('Coverage', 'billing-coverage'), term('commitment', 'covers'))
show(v, 'class', ref('Adoption', 'A2'), term('lesson', 'adoptsRevision'))
const times = { ...v.challenge.times, ...v.correction.times }
const ask = name => ({ actor: v.use.reader, cutoff: times[name] })
console.log(impactOf(v, ask('lost-notice'), ref('Statement', 'S-orders-reader')))
for (const name of Object.keys(times)) console.log(name, ledgerAt(v, ask(name)))
for (const stage of ['challenge', 'correction']) {
  const snapshot = lessonView(stage)
  console.log(deliveryAt(snapshot, { actor: snapshot.use.owners[0].owner, cutoff: snapshot.cutoff }))
}
JS
```

A link search locates candidates. To prove what a decision covered, resolve the named links and both relevant endpoints against the issuer's independent identity and revision records at the cutoff. Check original decision inputs separately from current clearance. Require complete coverage for the authorised graphs, reverse searches and empty pages. A missing required link in a complete view violates the profile. Withheld evidence can leave a result indeterminate. A private `null` from the review reader cannot establish that no uses exist.

These readers assume an authenticated export. A service would need to verify access, evidence and applicable authority and preserve the history. Only an authorised release may leave the review boundary. The private queries below use `reader-specialist` for review, and the recipient query uses `billing-team`.

## 1. How many independent origins support L1?

**Formation.** In `knowledge` the `synthesisedFrom` links `L1-C1` and `L1-C2` select C1 and C2. In `orders` follow each `observation` and `sourceOccurrence`. `S-orders-reader` identifies Ledger reading `orderNumber` in `orders-mapping`. Check `source-link` against issuer `urn:example:orders`, identity `mapping-41` and revision `7`. `S-other-reader` identifies Returns in `returns-mapping`. The curator verifies two origins, `urn:example:orders:trace:41` and `urn:example:orders:trace:55`.

`C-copy` shares `trace-orders` with C1. It adds zero, as does replaying a lost acknowledgement with `replay`. `C-unknown` remains unverified. A recreated mapping under the same name and revision fails the identity check.

The primary route uses direct observation Statements. The `interpretation` variant also links L1 directly to `S-orders-reader`. In the `claim` variant, the knowledge office stewards `alias-interpretation` in the `propositions` graph. The curator asserts `K-reader` there. At formation, `claim-expression` identifies that canonical Statement and `claim-source` cites `S-orders-reader` in Orders. Both links pin both endpoints. The Claim adds no independent observation. For a separate [two-source Claim](../../claim/examples/README.md), `claim.chthonios.org/v1` Claim `claim-1` in `claim-demo` links through `claim:sourceAssertion` to `S-orders` and `S-billing`. Both assert the same proposition from one mapping. They cannot stand in for the two independent observations here.

## 2. What survives retirement?

**Formation, retired variant.** `C1-wasAttributedTo` identifies Sam, while `C1-contributor` identifies Jo submitting Sam's research. `orders-team` submitted Jo's C2. The software agent `capture-service` recorded C-copy under `capture-plan` during `policy-capture`. Check `authorityBasis` against `submission-mandate` independently of authorship.

After Sam and Jo retire, `formation.custody` passes responsibility to `successor`. `analyst-class` still owns `class`, `orders-team` retains `orders` and `knowledge-office` stewards L in `knowledge`. Both submissions, their pinned sources and L1 remain available for review. Adding the successor to the readers of Sam's private note violates the separate note grant.

## 3. What reaches Billing?

**Approval.** In `knowledge`, `assess-1` informs `endorse-1`. Its `commitment:addresses` set covers L1 plus `L1-graph`, `L1-author`, `L1-activity`, `L1-lesson`, `L1-technique`, `L1-C1` and `L1-C2`. `release-1` permits `brief-1`. In `class`, `approve-1-role` points from A1 to `approve-1`. A1 makes the check mandatory and permits independent contract tracing from the outset. The Orders organisation has a separate informative adoption, `orders-training`.

Billing receives the approved use and wording for eligible reviewed mappings. Use a matching alias as evidence of an indirect reader, assuming unique aliases. The brief includes the alternative and its validity from 2 December 2026 at 10:00 UTC until 1 January 2027 at 00:00 UTC, exclusive. Changed wording, expired grants or a different audience block delivery. The `procedure` variant adds an outgoing procedure to unchanged L1 and fails endorsement. The `corroboration` variant adds incoming `C4-support` and leaves the approved set and A1 unchanged.

## 4. What did prior decisions rely on?

**Use.** In `billing` follow incoming `reliedUpon` links to L1, then `accountsFor` links to each use Statement. Also search `concernsRevision` for other perspectives. Resolve `billing-analyst`, work, Activity, L1 and A1 for each account. Check what `billing-officer` actually relied on through `commitment:reliesOn` and `commitment:examined`.

| Account and work | Evidence | Result |
| --- | --- | --- |
| U1, work-82, check-82 | `application-82` and `reliance-82`, supported by `alias-trace-82` | `decision-82` used `review-82` examining `reliance-82`. `finding-82` depended on L1. |
| U2, work-83, check-83 | `investigation-83` led to `contract-proof-83` | `decision-83` used `review-83` examining that independent proof. `finding-83` stands on the contract. |
| U3, work-provisional, check-provisional | `reliance-provisional` | `provisional` depended on L1 and awaits certification. |

Keep `delivery-account` and the dissenting `review-account` alongside U1. Neither an offer nor an absent reliance link proves how the decision was made. The `incomplete` variant keeps `finding-84` unresolved without inventing an adoption. Partial reverse coverage cannot establish a complete answer.

## 5. What happens on alias reuse?

**Challenge, 4 December 2026 UTC.** Billing's C3 reports a Repairs queue position sharing an alias with an Orders identifier. `contest-assertion` targets `S-orders-reader` and `contest-L1` targets L1. The reverse path through C1 reaches L1, A1 and `orders-training`. Only the class policy suspends A1. An unrelated postcode change and the submission alone leave L1 eligible.

At 08:10 `verify-reuse` blocks stale proof. At 08:15 the `suspend-A1` Effect applies `alias-reuse`. At `lost-notice` the review list contains only `finding-82`, no revision is eligible, the report is uncertified and the Billing duty is open. `review-duty-82` concerns `decision-82` and `successor-coverage` assigns performance. `stands-83` examines `review-83` and `contract-proof-83`. The original decisions remain intact.

Lost notification cannot restore clearance. An ordinary pending review and a hidden suspension both yield `pending` with the same permitted brief and alternative. Withdrawing the release removes the guidance too.

## 6. Can Billing still fulfil its duty?

**Challenge.** `billing-coverage-covers` links the Secretariat's `billing-coverage` to `billing-duty`. At `no-alternative` proof is unavailable. At `insufficient-proof`, `insufficient-trace` has only `contract-excerpt`. Neither permits certification.

Check the alternative authority from `approve-1` and the independent `report-contract` identifying BillingReport as the reader. `report-assessment` supports `certify-report` at 10:00. The duty stays open until `dispose-billing` and `close-billing` take effect by 10:31. A lapse of authority before discharge leaves the certificate intact and duty open. `orders-duty` stays unchanged.

Separately the successor uses `export-contract` for `reassess-82`, `reaffirm-82` and `close-review` by 11:21. Delaying this last Effect keeps the review open through certification and A2.

## 7. When is L2 usable?

**Correction, 5 December 2026 UTC.** In `knowledge`, `L2-predecessor` uses `prov:wasRevisionOf` (an `owl.chthonios.org/v1` AnnotationProperty) to identify L1. `L2-C3` and `L2-contract` select C3 and `contract-proof-83`. The `verify-namespace` Plan treats aliases as leads and requires namespace and contract verification.

At `published-L2`, `assess-2`, `endorse-2` and `release-2` cannot activate A2 by themselves. A1 stays suspended. At `approved-L2`, 10:00, the class's distinct mandatory `approve-2` authorises A2 and `A2-revision` selects L2. Billing receives `clear` and `brief-2`. Reusing the old Decision fails. L1 remains available for authorised historical review.

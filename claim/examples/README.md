# Who needs to review a challenged assertion?

These offline records use the data namespace `claim-demo`. Read `sources.yaml` first for ordinary assertions. Add `membership.yaml` for the proposition graphs, `promotions.yaml` for Billing and Audit, and `review.yaml` for the challenge and response. The corresponding independent inputs are `facts.json`, `promotions.json` and `review.json`. They provide the history, bindings, grants and coverage used by the test readers. The installer omits this directory.

## Find incoming links

Run from the repository root with Node.js 20+, the installer dependencies and the [repository Python environment](../../docs/change-a-vocabulary.md#before-you-begin). The reader validates its profiles with `.venv/bin/python` using `jsonschema` and `PyYAML`. The example searches a complete authorised snapshot. Each result gives the qualifying link's own name and the subject it leads back to. The graph is an explicit PROV Entity, even when several graphs share a namespace.

```sh
node --input-type=module <<'JS'
import { key } from './installer/test/memory-profile.js'
import { reviewView, impact } from './installer/test/claim-review.js'
const view = reviewView()
const data = (apiVersion, kind, name) => ({apiVersion, kind, namespace: 'claim-demo', name})
const statement = name => data('context.chthonios.org/v1', 'Statement', name)
const graph = name => data('prov.chthonios.org/v1', 'Entity', name)
function incoming(inGraph, role, target) {
  const predicate = {apiVersion: 'owl.chthonios.org/v1', kind: 'ObjectProperty', namespace: 'claim', name: role}
  return view.docs.filter(({apiVersion, kind, spec}) =>
    apiVersion === 'context.chthonios.org/v1' && kind === 'Statement' &&
    key(spec.predicate) === key(predicate) && key(spec.context) === key(graph(inGraph)) &&
    key(spec.object) === key(target)
  ).map(d => [d.metadata.name, key(d.spec.subject)])
}
console.log(incoming('propositions', 'canonicalStatement', statement('K2')))
console.log(incoming('propositions', 'qualification', statement('Q1')))
console.log(incoming('propositions', 'sourceAssertion', statement('S-orders')))
console.log(incoming('billing-knowledge', 'destinationGraph', graph('billing-knowledge')))
console.log(incoming('audit-knowledge', 'materialises', statement('Q1')))
console.log(incoming('audit-knowledge', 'localQualification', statement('local-Q1')))
for (const id of ['S-orders', 'K2']) console.log(id, impact(view, statement(id)))
JS
```

The keys fold only the resource name to lower case. In order, expect these links and subjects.

| Incoming link | Subject |
| --- | --- |
| canonical-2 | Claim claim-2 |
| member-Q1 | Claim claim-2 |
| source-orders | Claim claim-1 |
| P1-destination | Promotion P1 |
| maps-Q1 | Statement local-Q1 |
| P2-local-Q1 | Promotion P2 |

Audit must read local-Q1 and local-Q2 together with local-K2. Both local qualifications point to local-K2 as subject. Their `materialises` links retain the originals. Billing uses the referential mode and resolves K2, Q1 and Q2 together.

A lookup locates candidates. For historical meaning, use `membership` with the admitting Decision. In the corrected snapshot, `canonical-corrected` replaces `canonical-2`. Decision `admit-2` still selects the earlier link. Check the issuer, stable identity and revision against the independent binding at the decision cutoff.

## Interpret the review sets

| Challenged Statement | Promotions | Findings | Reason |
| --- | --- | --- | --- |
| S-orders | P1 | finding-1 | review-1 examined the Orders assertion. review-2 relied on an independent contract trace. |
| K2 | P1, P2 | finding-1, finding-2 | Both authorities adopted the expression that includes K2. |

Follow `commitment:examined` back to the Determination, `commitment:reliesOn` to its Decision, `claim:authorisedBy` to the Promotion and `claim:reliedOnPromotion` to the finding. S-orders also leads to claim-1. The refinement alone gives no reason to review P2. Orders and Billing share a mapping origin. Counting the two assertions, K2 or its local copy as independent evidence would overstate support.

Review leaves each authority in control. The separate Billing suspension runs from 03:40 until 03:45 UTC on 17 December 2026. P2 remains active. The tests exercise both boundaries and the later return to reliance.

Use the raw lookups only inside the authorised fixture. Protected source links may reveal the origin even when the wording is public. Check graph grants and reverse coverage including empty pages. Missing coverage means an indeterminate result with no disclosed identifiers or counts. Send a recipient only an authorised representation backed by the exact protected basis and current assurance, or withhold reliance.

Run `node --test installer/test/claim-*.test.js` to check the history, both destinations and the review sets.

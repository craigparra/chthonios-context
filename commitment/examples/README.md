# Orders handover

Use a disposable service with the pack installed and an empty `commitment-demo` namespace. Apply only the two named YAML files in order. Run each pair of requests relative to the service base (usually `/iac`) before adding the next file. Compare Statement names without regard to result order. A bare `# Expected` means no matches.

## 1. orders.yaml

Apply [orders.yaml](orders.yaml). Find coverage of the plan check and effects of the transfer. Only the Secretariat’s period appears.

```http
# Expected plan-secretariat
GET /namespaces/commitment-demo/statements?apiVersion=context.chthonios.org%2Fv1&w=predicate%20%3D%20owl.chthonios.org%2Fv1%2Fcommitment%2FObjectProperty%2Fcovers&w=object%20%3D%20commitment.chthonios.org%2Fv1%2Fcommitment-demo%2FObligation%2Fplan
# Expected
GET /namespaces/commitment-demo/statements?apiVersion=context.chthonios.org%2Fv1&w=predicate%20%3D%20owl.chthonios.org%2Fv1%2Fcommitment%2FObjectProperty%2FfollowsDecision&w=object%20%3D%20commitment.chthonios.org%2Fv1%2Fcommitment-demo%2FDecision%2Forders-transfer
```

## 2. handover.yaml

Add [handover.yaml](handover.yaml). Repeat the queries. The two periods meet at noon on Friday 8 January 2027 UTC. A third effect settles the separate placement duty.

```http
# Expected plan-secretariat plan-office
GET /namespaces/commitment-demo/statements?apiVersion=context.chthonios.org%2Fv1&w=predicate%20%3D%20owl.chthonios.org%2Fv1%2Fcommitment%2FObjectProperty%2Fcovers&w=object%20%3D%20commitment.chthonios.org%2Fv1%2Fcommitment-demo%2FObligation%2Fplan
# Expected transfer-end transfer-start transfer-placement
GET /namespaces/commitment-demo/statements?apiVersion=context.chthonios.org%2Fv1&w=predicate%20%3D%20owl.chthonios.org%2Fv1%2Fcommitment%2FObjectProperty%2FfollowsDecision&w=object%20%3D%20commitment.chthonios.org%2Fv1%2Fcommitment-demo%2FDecision%2Forders-transfer
```

The results identify links. Follow their subjects to the Coverage and Effect records. Check acceptance, authority, dates and supporting evidence under current grants. At Friday noon the earlier record supports the Secretariat. From the Monday 09:00 UTC entry onward, the same noon query supports the Programme Office. See the [two cutoffs](../index.md).

## Trusted inputs for offline readers

Keep all JSON local. [orders.json](orders.json) supplies expected pins, observed bindings, graph ownership, mandates, unit roles and record times. [history.json](history.json) adds the handover evidence and terms. The tests combine these inputs without overwriting entries. In real use obtain independent identity evidence and fresh permissions from the responsible authorities.

## Other offline cases

- The history tests vary acceptance, express overlap, return and correction of the placement discharge.
- Compare `custody.yaml` plus `inclusion.yaml` with the indexed rows in `manifest.json`. Verify the item and reservation against `custody.json`. Add `exception.yaml` to follow an individual duty under the same key. The tests cover stale lookups, hard limits, later operational shortages and extended retention.
- The findings tests combine the preceding records with `review.yaml` and `review.json`. They compare reopening, retrospective invalidation and a separate remedy, preserve failed checks alongside earlier findings and distinguish a recollection from a ruling. Compare views with and without the protected `challenge.yaml` graph.

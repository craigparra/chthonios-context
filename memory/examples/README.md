# Read the Ledger history

Use an isolated test service with the [memory vocabulary](../index.md) installed and scoring disabled (`--eval none`). The installer supplies definitions. Create the example namespace separately by sending the following YAML to `POST /resources` with `Content-Type: application/yaml`.

```yaml
apiVersion: iac.chthonios.org/v1
kind: Namespace
metadata: { name: memory-demo }
```

Send the five YAML files to the same endpoint in the order below, one file per request. Run each section's GETs after applying that file. Prepend the test service's IAC base (ending in `/iac`) to each path. Compare the returned `metadata.name` values as a set, ignoring case. A bare `# Expected` means an empty list. Each `w` adds another condition.

These results assume a reader authorised for all the example graphs and targets. Filtering by `context` selects a graph without granting access. The examples share a namespace and establish no access controls. The [offline tests](../../installer/test/memory.test.js) supply independent ownership, identity and permission records. Keep the JSON files and retained bytes local.

## 1. acceptance.yaml

Apply [acceptance.yaml](acceptance.yaml). Find the Statements that recall the acceptance activity, then resolve each subject.

```http
# Expected policy-recalls-acceptance secretariat-recalls-acceptance supervisor-recalls-acceptance
GET /namespaces/memory-demo/statements?apiVersion=context.chthonios.org%2Fv1&w=predicate%20%3D%20owl.chthonios.org%2Fv1%2Fmemory%2FObjectProperty%2Frecalls&w=object%20%3D%20prov.chthonios.org%2Fv1%2Fmemory-demo%2FActivity%2Facceptance
# Expected policy-entry
GET /namespaces/memory-demo/Recollection/policy-entry?apiVersion=memory.chthonios.org%2Fv1
# Expected secretariat-entry
GET /namespaces/memory-demo/Recollection/secretariat-entry?apiVersion=memory.chthonios.org%2Fv1
# Expected supervisor-entry
GET /namespaces/memory-demo/Recollection/supervisor-entry?apiVersion=memory.chthonios.org%2Fv1
# Expected acceptance
GET /namespaces/memory-demo/Activity/acceptance?apiVersion=prov.chthonios.org%2Fv1
# Expected mandate-v3
GET /namespaces/memory-demo/Plan/mandate-v3?apiVersion=prov.chthonios.org%2Fv1
# Expected policy-run
GET /namespaces/memory-demo/Activity/policy-run?apiVersion=prov.chthonios.org%2Fv1
# Expected capture-policy-v2
GET /namespaces/memory-demo/Plan/capture-policy-v2?apiVersion=prov.chthonios.org%2Fv1
```

Keep only links to the full `prov.chthonios.org/v1` Activity reference for `acceptance` in `memory-demo` whose subjects match the three source fields in `spec.memory`. The expected `sourceContext` is `urn:example:orders`, `sourceIdentity` is `urn:example:acceptance:47` and `sourceRevision` is the string `"1"`. Compare these with independent occurrence records. Three perspectives remain on one acceptance. The Secretariat accepted the Orders review under `mandate-v3`.

| Recollection | Author | Graph | Formation on 15 December 2026 (UTC) |
|---|---|---|---|
| `policy-entry` | `policy-service` | `g-secretariat` | 09:00:02 by `policy-run` using `capture-policy-v2` |
| `secretariat-entry` | `secretariat` | `g-secretariat` | 09:15 |
| `supervisor-entry` | `supervisor` | `g-supervisor` | 09:30 |

The policy entry is both `episodic` and `prospective`. Check that it makes no claim and that the supervisor responded to the Secretariat's entry.

```http
# Expected
GET /namespaces/memory-demo/statements?apiVersion=context.chthonios.org%2Fv1&w=subject%20%3D%20memory.chthonios.org%2Fv1%2Fmemory-demo%2FRecollection%2Fpolicy-entry&w=predicate%20%3D%20owl.chthonios.org%2Fv1%2Fmemory%2FObjectProperty%2Finterpretation&w=context%20%3D%20prov.chthonios.org%2Fv1%2Fmemory-demo%2FEntity%2Fg-secretariat
# Expected supervisor-responds-to-secretariat
GET /namespaces/memory-demo/statements?apiVersion=context.chthonios.org%2Fv1&w=subject%20%3D%20memory.chthonios.org%2Fv1%2Fmemory-demo%2FRecollection%2Fsupervisor-entry&w=predicate%20%3D%20owl.chthonios.org%2Fv1%2Fmemory%2FObjectProperty%2FrespondsTo&w=object%20%3D%20memory.chthonios.org%2Fv1%2Fmemory-demo%2FRecollection%2Fsecretariat-entry
```

## 2. ledger.yaml

Apply [ledger.yaml](ledger.yaml). Find the analyst's interpretations in `g-ledger`. Follow the objects of `analyst-finding` and `analyst-prediction` to the two claims, A and B. Check the `context.chthonios.org/v1` API version and matching graph and parent on each.

```http
# Expected analyst-finding analyst-prediction
GET /namespaces/memory-demo/statements?apiVersion=context.chthonios.org%2Fv1&w=subject%20%3D%20memory.chthonios.org%2Fv1%2Fmemory-demo%2FRecollection%2Fanalyst-entry&w=predicate%20%3D%20owl.chthonios.org%2Fv1%2Fmemory%2FObjectProperty%2Finterpretation&w=context%20%3D%20prov.chthonios.org%2Fv1%2Fmemory-demo%2FEntity%2Fg-ledger
# Expected indirect-use
GET /namespaces/memory-demo/Statement/indirect-use?apiVersion=context.chthonios.org%2Fv1
# Expected deployment-required
GET /namespaces/memory-demo/Statement/deployment-required?apiVersion=context.chthonios.org%2Fv1
# Expected analyst-entry
GET /namespaces/memory-demo/Recollection/analyst-entry?apiVersion=memory.chthonios.org%2Fv1
# Expected mapping-review
GET /namespaces/memory-demo/Activity/mapping-review?apiVersion=prov.chthonios.org%2Fv1
# Expected formation-v1
GET /namespaces/memory-demo/Entity/formation-v1?apiVersion=prov.chthonios.org%2Fv1
```

The analyst recalled revision `"7"` of `ledger-mapping`. Follow `prov.wasGeneratedBy` to `mapping-review` and `dcterms.references` to `formation-v1`. Compare the activity and record version with [formation.json](formation.json). The mapping and `release-plan-v2` were offered. Only the mapping was delivered and cited. Without a matching historical record, report what reached the analyst as unknown.

Look for incoming support and refutation on the claims themselves. Only A has mapping support. Neither claim has a refutation yet.

```http
# Expected mapping-supports-finding
GET /namespaces/memory-demo/statements?apiVersion=context.chthonios.org%2Fv1&w=object%20%3D%20context.chthonios.org%2Fv1%2Fmemory-demo%2FStatement%2Findirect-use&w=predicate%20%3D%20owl.chthonios.org%2Fv1%2Feval%2FObjectProperty%2Fsupports
# Expected
GET /namespaces/memory-demo/statements?apiVersion=context.chthonios.org%2Fv1&w=object%20%3D%20context.chthonios.org%2Fv1%2Fmemory-demo%2FStatement%2Fdeployment-required&w=predicate%20%3D%20owl.chthonios.org%2Fv1%2Feval%2FObjectProperty%2Fsupports
# Expected
GET /namespaces/memory-demo/statements?apiVersion=context.chthonios.org%2Fv1&w=object%20%3D%20context.chthonios.org%2Fv1%2Fmemory-demo%2FStatement%2Findirect-use&w=predicate%20%3D%20owl.chthonios.org%2Fv1%2Feval%2FObjectProperty%2Frefutes
# Expected
GET /namespaces/memory-demo/statements?apiVersion=context.chthonios.org%2Fv1&w=object%20%3D%20context.chthonios.org%2Fv1%2Fmemory-demo%2FStatement%2Fdeployment-required&w=predicate%20%3D%20owl.chthonios.org%2Fv1%2Feval%2FObjectProperty%2Frefutes
# Expected mapping-evidence
GET /namespaces/memory-demo/Evidence/mapping-evidence?apiVersion=eval.chthonios.org%2Fv1
```

## 3. private-response.yaml

Apply [private-response.yaml](private-response.yaml). A reviewer allowed to read both graphs can see the supervisor's response to `analyst-entry` and the challenge to B alone.

```http
# Expected reviewer-responds-to-analyst
GET /namespaces/memory-demo/statements?apiVersion=context.chthonios.org%2Fv1&w=subject%20%3D%20memory.chthonios.org%2Fv1%2Fmemory-demo%2FRecollection%2Freviewer-entry&w=predicate%20%3D%20owl.chthonios.org%2Fv1%2Fmemory%2FObjectProperty%2FrespondsTo&w=object%20%3D%20memory.chthonios.org%2Fv1%2Fmemory-demo%2FRecollection%2Fanalyst-entry
# Expected reviewer-challenges-prediction
GET /namespaces/memory-demo/statements?apiVersion=context.chthonios.org%2Fv1&w=object%20%3D%20context.chthonios.org%2Fv1%2Fmemory-demo%2FStatement%2Fdeployment-required&w=predicate%20%3D%20owl.chthonios.org%2Fv1%2Fmemory%2FObjectProperty%2Fchallenges&w=context%20%3D%20prov.chthonios.org%2Fv1%2Fmemory-demo%2FEntity%2Fg-supervisor
# Expected
GET /namespaces/memory-demo/statements?apiVersion=context.chthonios.org%2Fv1&w=object%20%3D%20context.chthonios.org%2Fv1%2Fmemory-demo%2FStatement%2Findirect-use&w=predicate%20%3D%20owl.chthonios.org%2Fv1%2Fmemory%2FObjectProperty%2Fchallenges&w=context%20%3D%20prov.chthonios.org%2Fv1%2Fmemory-demo%2FEntity%2Fg-supervisor
```

Repeat the Ledger queries. All Ledger resources and results remain unchanged, including B's candidate status. The challenge adds no score or refutation. The offline reader hides the private response from a Ledger-only reader. A reader lacking access to the target must also be denied the cross-graph link and its status.

## 4. correction.yaml

Apply [correction.yaml](correction.yaml). The compatibility test now refutes B alone. Its Evidence was never an input to `mapping-review`. A still has only the original mapping support.

```http
# Expected compatibility-refutes-prediction
GET /namespaces/memory-demo/statements?apiVersion=context.chthonios.org%2Fv1&w=object%20%3D%20context.chthonios.org%2Fv1%2Fmemory-demo%2FStatement%2Fdeployment-required&w=predicate%20%3D%20owl.chthonios.org%2Fv1%2Feval%2FObjectProperty%2Frefutes
# Expected
GET /namespaces/memory-demo/statements?apiVersion=context.chthonios.org%2Fv1&w=object%20%3D%20context.chthonios.org%2Fv1%2Fmemory-demo%2FStatement%2Findirect-use&w=predicate%20%3D%20owl.chthonios.org%2Fv1%2Feval%2FObjectProperty%2Frefutes
# Expected mapping-supports-finding
GET /namespaces/memory-demo/statements?apiVersion=context.chthonios.org%2Fv1&w=object%20%3D%20context.chthonios.org%2Fv1%2Fmemory-demo%2FStatement%2Findirect-use&w=predicate%20%3D%20owl.chthonios.org%2Fv1%2Feval%2FObjectProperty%2Fsupports
# Expected
GET /namespaces/memory-demo/statements?apiVersion=context.chthonios.org%2Fv1&w=object%20%3D%20context.chthonios.org%2Fv1%2Fmemory-demo%2FStatement%2Fdeployment-required&w=predicate%20%3D%20owl.chthonios.org%2Fv1%2Feval%2FObjectProperty%2Fsupports
# Expected compatibility-evidence
GET /namespaces/memory-demo/Evidence/compatibility-evidence?apiVersion=eval.chthonios.org%2Fv1
```

The analyst made a separate correction. Follow `prediction-replaced` from B and `corrected-interpretation` from `correction-entry`. Both point to C, `deployment-unnecessary`. The original interpretation links still point to A and B.

```http
# Expected prediction-replaced
GET /namespaces/memory-demo/statements?apiVersion=context.chthonios.org%2Fv1&w=subject%20%3D%20context.chthonios.org%2Fv1%2Fmemory-demo%2FStatement%2Fdeployment-required&w=predicate%20%3D%20rdf.chthonios.org%2Fv1%2Fdcterms%2FProperty%2FisReplacedBy
# Expected corrected-interpretation
GET /namespaces/memory-demo/statements?apiVersion=context.chthonios.org%2Fv1&w=subject%20%3D%20memory.chthonios.org%2Fv1%2Fmemory-demo%2FRecollection%2Fcorrection-entry&w=predicate%20%3D%20owl.chthonios.org%2Fv1%2Fmemory%2FObjectProperty%2Finterpretation&w=context%20%3D%20prov.chthonios.org%2Fv1%2Fmemory-demo%2FEntity%2Fg-ledger
# Expected deployment-unnecessary
GET /namespaces/memory-demo/Statement/deployment-unnecessary?apiVersion=context.chthonios.org%2Fv1
# Expected analyst-finding analyst-prediction
GET /namespaces/memory-demo/statements?apiVersion=context.chthonios.org%2Fv1&w=subject%20%3D%20memory.chthonios.org%2Fv1%2Fmemory-demo%2FRecollection%2Fanalyst-entry&w=predicate%20%3D%20owl.chthonios.org%2Fv1%2Fmemory%2FObjectProperty%2Finterpretation&w=context%20%3D%20prov.chthonios.org%2Fv1%2Fmemory-demo%2FEntity%2Fg-ledger
```

## 5. preservation.yaml

Apply [preservation.yaml](preservation.yaml). Follow both sets of links back to their subjects. Check the same original reference and pins on `analyst-entry` and `follow-up-entry`.

```http
# Expected analyst-recalls-mapping follow-up-recalls-mapping
GET /namespaces/memory-demo/statements?apiVersion=context.chthonios.org%2Fv1&w=predicate%20%3D%20owl.chthonios.org%2Fv1%2Fmemory%2FObjectProperty%2Frecalls&w=object%20%3D%20prov.chthonios.org%2Fv1%2Fmemory-demo%2FEntity%2Fledger-mapping
# Expected analyst-preserved-as follow-up-preserved-as
GET /namespaces/memory-demo/statements?apiVersion=context.chthonios.org%2Fv1&w=predicate%20%3D%20owl.chthonios.org%2Fv1%2Fmemory%2FObjectProperty%2FpreservedAs&w=object%20%3D%20prov.chthonios.org%2Fv1%2Fmemory-demo%2FEntity%2Fmapping-v7
# Expected analyst-entry
GET /namespaces/memory-demo/Recollection/analyst-entry?apiVersion=memory.chthonios.org%2Fv1
# Expected follow-up-entry
GET /namespaces/memory-demo/Recollection/follow-up-entry?apiVersion=memory.chthonios.org%2Fv1
# Expected mapping-v7
GET /namespaces/memory-demo/Entity/mapping-v7?apiVersion=prov.chthonios.org%2Fv1
```

Count two recollections, one source identity (`urn:example:mapping:42` in `urn:example:orders`), one revision (`"7"`) and one shared copy (`mapping-v7`). The links alone cannot verify the copy.

From the repository root, run `node --test installer/test/memory.test.js` to simulate revision 8 and removal of the original in memory. The tests check [mapping-v7.txt](mapping-v7.txt) against the independent [preservation record](preservation.json), including the original and retained references, attribution to `archive-service`, source pins and SHA-256. The separate extract covers only bytes 27 through 44, counting from zero. A missing record or missing bytes leave a history gap. Reject a changed identity even when the name, revision and bytes match.

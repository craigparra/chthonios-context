# Graph profiles

A kind's schema checks one resource. A graph profile checks the links between several, such as whether a revision has
exactly one issuer. This directory holds the profiles, in version 1 of the format.

Profiles run offline, in this repository's tests. The installer does not load them, and the reader makes no network
requests.

| Profiles | Check |
|----------|-------|
| [`revision`](v1/revision.yaml) | A [historical reference](../context/index.md#historical-references) to an exact revision |
| `claim-membership`, `claim-referential`, `claim-materialised` | [Claims](../claim/index.md) and their adoption |
| `lesson-contribution`, `lesson-draft`, `lesson-endorse`, `lesson-release`, `lesson-adopt`, `lesson-use` | [Lessons](../lesson/index.md), from a contribution to its use |

## Run the checks

You need Node.js 20 or later and the [Python environment](../docs/change-a-vocabulary.md#before-you-begin). From the
repository root, run:

```bash
.venv/bin/python -I tools/validate-profiles.py
(cd installer && npm ci)
node --test installer/test/graph-profile.test.js
```

## Evaluate a graph

[`graph-profile.js`](../installer/test/graph-profile.js) exports two functions.

- `readProfile('revision')` validates `v1/revision.yaml` and parses it.
- `evaluate(profile, subjectRef, view)` checks one subject and returns `result` and `issues`.

[`graph-profile.test.js`](../installer/test/graph-profile.test.js) has a complete example, which uses the
[revision graph](../context/examples/revision.yaml) and its [independent facts](../context/examples/revision.json).

### Results

| Result | Meaning |
|--------|---------|
| `satisfied` | Every check was completed and passed |
| `violated` | Something is wrong, such as a second link where one is allowed. This wins even if other checks are incomplete |
| `indeterminate` | A check could not be completed, because the view does not cover it |

A missing link is `violated` only if the view is complete for that search. Otherwise it is `indeterminate`.

`issues` is sorted by rule, subject, evidence and result. It can name protected records, so keep it inside the
authorised review. The caller checks any rule that spans records, and decides whether to go ahead.

## The view

The view is a snapshot that you are authorised to read, with evidence about it from independent sources. The reader
cannot tell whether either is genuine.

| Field | Contents |
|-------|----------|
| `cutoff` | The instant of the snapshot |
| `docs` | The subject, its data, the graphs, their owners and the named Statements, as full documents |
| `terms` | The vocabulary resources: predicates, SKOS concepts and schemes |
| `owning`, `asserting` | The graph to search and its expected owner, each `{graph, owner}` |
| `owners` | A map from graph key to its owner, verified independently |
| `bindings` | Historical records that tie a link's endpoint to an identity and revision |
| `coverage` | A map that says which searches were complete |

### Keys

Make keys with `key(ref)` from [`memory-profile.js`](../installer/test/memory-profile.js). The reference has exactly
`apiVersion`, `kind`, `namespace` and `name`. Only the name is folded to lower case. A key that appears twice breaks the
contract.

### Documents and terms

`docs` and `terms` do not overlap. Subjects are looked up in `docs`, and predicates and classifications in `terms`. Other
targets are looked up in both.

### Graphs and owners

Supply `owning` or `asserting`, whichever the profile uses. When one party reviews another's record, `asserting` is the
reviewer's graph.

A graph is a PROV `Entity`. Its key must match both `spec.context` and the link's parent annotation.

### Bindings

Each binding has `link`, `side`, `endpoint`, `issuer`, `identity`, `revision` and `recordedAt`. Supply one for each side
that the profile asks about. [`checkPin`](../installer/test/revision.js) ignores bindings recorded after the cutoff.

An address and a revision do not prove identity, because a resource that is deleted and created again can reuse both.

### Coverage

Set a key to `'complete'` only if you have evidence that the search was complete at the cutoff. If a key is absent or
`'partial'`, the result can be indeterminate.

| To cover | Use the key |
|----------|-------------|
| One resource | `key(ref)` |
| A search for links | `JSON.stringify([key(graph), key(subject), key(predicate)])` |
| Every outgoing link | `JSON.stringify([key(graph), key(subject), '*'])` |

Cover a search even if it found nothing. The `'*'` key is needed only for a profile with `closedNamespaces`.

## What a rule checks

- Each named Statement in the chosen graph counts once. Other graphs are ignored.
- Each link needs exactly one status in the same graph, from the `StatementStatus` scheme. The status itself and the six
  revision predicates need none.
- A target is one of the listed types, any resource that can be found, or a string that is not empty.
- For a rule that names a scheme, the target is a SKOS concept in that scheme.
- A local scheme must be allowed by name. Its concept needs one direct `skos:broader` link to a concept in the core
  scheme. Longer chains are not followed.

## Example: decide whether to rely on a result

[`assessReliance`](../installer/test/assurance.js) shows how a service could use a report to allow or refuse an action.
Run its tests with `node --test installer/test/assurance.test.js`.

The service evaluates the target itself, and verifies the evidence, the current grants and the complete set of findings.

- A request names the actor, purpose, instant, target, criterion, evidence basis and delegation policy.
- A grant ties an actor to that purpose, target, criterion and basis, from a start until an end. The end is excluded.
- A `violated` report always blocks.
- A `satisfied` report still needs a grant.
- An `indeterminate` report needs a current [Determination](../commitment/index.md) for each open issue, by a reviewer whose
  grant covers both the assessment and the action. Only `commitment:satisfied` allows it.

The report and the decision stay inside the service. The example replies `{"status":"pending"}` both for an ordinary
review and for a confidential suspension, so the reply does not reveal which one it is.

# Offline graph profiles

Run `.venv/bin/python -I tools/validate-profiles.py` from the repository root
before `node --test installer/test/graph-profile.test.js`. The test helper
`installer/test/graph-profile.js` exports `readProfile('revision')` for
[v1/revision.yaml](v1/revision.yaml). It validates the local YAML with the
same Python checker before parsing. Pass a validated v1 profile, a full
subject reference and an authorised snapshot to `evaluate(profile, subjectRef, view)`.
No profile or example is installed by this reader.

## Supplying a View

Start with the [revision graph](../context/examples/revision.yaml) and
[independent facts](../context/examples/revision.json). See the fixture in
[graph-profile.test.js](../installer/test/graph-profile.test.js) for a complete adapter.
Use `key(ref)` from `installer/test/memory-profile.js` with exactly
`{apiVersion, kind, namespace, name}`. Only the name is folded to lower case.
Keep original spelling on resources and references. Duplicate keys anywhere
in the snapshot violate the contract.

- `cutoff` is the instant of the authorised snapshot. Supply shape-checked
  resources visible at that instant. The reader performs no network reads.
- `docs` contains the subject, data resources, graph Entities, owners and
  named context Statements. `terms` contains vocabulary resources, including
  predicates, SKOS concepts and schemes. Both are arrays of full documents.
  Subjects resolve in docs. Predicates and classifications resolve in terms.
  Ordinary targets resolve by full reference across the two disjoint sets.
  A Statement target identifies the actual named record, even when another
  link has identical endpoints. Check its own relationships separately.
- `owning` and `asserting` each hold `{graph, owner}` as full references.
  Supply the modes used by the profile. These select the authorised graph
  and expected party for this evaluation. For a review of a third party's
  record, asserting selects the reviewer's graph regardless of the subject.
  `owners` is a separate Map from graph key to independently verified owner
  reference. The graph must be a PROV Entity. Its key must match both
  `spec.context` and the link's parent-resource annotation.
- `bindings` contains independent records with `link`, `side`, `endpoint`,
  `issuer`, `identity`, `revision` and `recordedAt`. The link and endpoint
  are references. Supply the issuer-relative historical lookup for each
  requested side. [checkPin](../installer/test/revision.js) excludes later
  bindings. Address and revision alone cannot establish identity.
- `coverage` is a Map. Use `'complete'` only with evidence of completeness
  at the cutoff. An absent key or `'partial'` leaves the lookup uncertain.
  A resource key covers its resolution, including independent ownership
  for a graph and historical evidence for an endpoint. A link search uses
  `JSON.stringify([key(graph), key(subject), key(predicate)])`, including
  searches returning zero links, status searches on link identities and
  pin searches. For `closedNamespaces` also supply
  `JSON.stringify([key(graph), key(subject), '*'])` covering enumeration
  of all outgoing predicates. Omit closure on partial operation profiles.

## Direct checks

Each distinct named context Statement in the selected graph counts once.
A substantive link requires exactly one separate context status in that
graph, pointing to a concept in context's StatementStatus scheme. Status
and the six revision metadata predicates need no further status. Closure
allows status metadata and checks only the specified predicate namespaces.
Other graphs and unrelated properties remain outside the selected rules.

A rule accepts explicit target types, any resolved resource or a nonempty
plain or xsd:string literal. For a scheme rule supply a SKOS Concept with
`spec.skos.inScheme` and the referenced ConceptScheme in terms. A local
scheme must be explicitly allowed. Its concept must have exactly one direct
`spec.skos.broader` reference (single or one-element array) to a resolved
concept in the core scheme. No transitive mapping is inferred.

The private report contains `result` and `issues` sorted by rule, subject,
evidence and result. A proven conflict such as exceeding a maximum wins
even on a partial page (`violated`). A missing required record violates
only under complete coverage. Otherwise unresolved checks yield
`indeterminate`, and fully established checks yield `satisfied`. Keep
issues within the authorised review. The caller checks cross-record
invariants and decides whether the operation may proceed.

## Example consumer decision

[assessReliance](../installer/test/assurance.js) illustrates how an authorised
service could decide privately whether to act. Run
`node --test installer/test/assurance.test.js` for the offline cases.
The service must evaluate the requested target and operation itself and
supply the matching report. It must independently verify the protected
basis, current grants and complete set of applicable findings before any
effect. The reader cannot authenticate inputs or detect withheld disputes.

The request identifies the actor, purpose, instant, target, Commitment
Requirement (criterion), evidence basis and delegation policy (`delegate`).
Target, criterion and each member of the nonempty basis use
`{endpoint, issuer, identity, revision}` with a full endpoint reference.
Each active grant binds its actor to that purpose, target, criterion and
exact basis from an inclusive start until an exclusive end. Even direct
satisfaction needs the operation grant. A known violation always blocks.

For an indeterminate report this example requires one distinct, current
[Commitment Determination](../commitment/index.md) per unresolved
`{subject, rule, evidence}` tuple. The adapter projects `assessor`,
`assesses`, `criterion`, `examined`, `assessedAt` and `outcome` from
verified records and links. It supplies the issue, purpose and expiry
separately. The same reviewer grant must cover assessment and operation.
Only `commitment:satisfied` supports reliance. A disputed or insufficient
finding blocks it. The private result can then be
`{direct: 'indeterminate', permitted: true}` when every check succeeds.

Keep the report and the decision inside the service. In this example a
recipient sees only `{"status":"pending"}` for both ordinary review and
confidential suspension. Neither response includes counts, identifiers or
reasons. The service decides runtime policy and disclosure.

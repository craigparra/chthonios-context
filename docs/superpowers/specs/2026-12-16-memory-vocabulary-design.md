# Phase 3.3a — A vocabulary for memory

16 December 2026 · Chthonios Context · Approved · [Implementation plan](../plans/2026-12-16-memory-vocabulary.md)

## What a recollection preserves

An analyst reads revision 7 of the Ledger mapping. She concludes that Ledger consumes an order number indirectly and predicts that a field change will require a Ledger deployment. A subsequent compatibility test refutes the prediction. A reviewer needs to recover both original interpretations, who formed them, the evidence available at the time and which conclusion the test challenged.

Build the general memory vocabulary first. A person, organisation or software agent can remember something. A policy can record an occurrence on behalf of a participant while that participant is inactive. A recollection can contain **zero interpretations**. Each independently contestable interpretation is a separate Statement. This lets the reviewer challenge a claim without discarding the historical attribution.

## Approaches

| Choice | Trade-off | Decision |
| --- | --- | --- |
| Store a recollection as a few links directly on the original claim | Cheap to write, difficult to distinguish two perspectives on the same source or cite the occasion on which one was formed. | Give the recollection its own identity and provenance. |
| Give every use of memory its own kind | Straightforward for one category, awkward for the same experience serving several purposes. | One general kind and overlapping SKOS classifications. Reuse Statements and eval for interpretations. |
| Combine memory, commitment and agent operation | One schema set would require every user of memory to adopt the same model of duties and appointments. | Independent domains. Memory can refer to an obligation without issuing, accepting or discharging it. |
| Retain references only or snapshot everything | References can outlive the evidence. Universal copies multiply cost and disclosure. | Selectively preserve significant material, sharing one verified copy of the same evidence revision within each authorised access boundary. |

The [working notes](../notes/2026-12-16-memory-vocabulary.md) give the competency questions. Model enough to answer them using the service’s resource and Statement queries. Follow the [eval design](2026-12-04-eval-design.md) for the division between a process resource, claims in a graph and supporting evidence.

## Proposed vocabulary contract

The names and field placement below are design proposals. Use prefix and namespace `memory`, IRI `https://chthonios.org/ns/memory#` and API version `memory.chthonios.org/v1`. Install definitions in the vocabulary namespace. Keep recollections in their owners’ authorised data namespaces. For the examples use a separate `memory-demo` namespace outside the installer’s load.

### One new resource kind

`memory:Recollection` is a subclass of `prov:Entity`. It records one act of retention by one accountable author or service for one graph. An existing `prov:Activity` can describe its formation. Distinguish three roles in the examples.

- The **graph owner** is the participant or class whose history this is. Use the existing named `prov:Entity` graph convention. The service checks ownership independently.
- The **author** is responsible for the entry. For automatic capture, attribute the entry to the responsible service and identify the rule run. A person or agent can later record a separate view.
- The **source** is the occurrence or material recalled. Its author may be someone else entirely.

Use the following application profile for examples and consumers. All new predicates have `memory:Recollection` as their domain. Use OWL object properties for references and datatype properties for literals. Reuse the inherited PROV terms directly.

| On the Recollection resource | Expected value |
| --- | --- |
| `memory:inGraph` | One `prov:Entity` reference to the owning named graph. |
| `prov:wasAttributedTo` | One `prov:Agent` or supported subtype. |
| `prov:generatedAtTime` | One date-time recording formation. The source can be much older. |
| `prov:wasGeneratedBy` | A `prov:Activity` identifying the formation process. Required for a policy entry. Record the policy revision used by that activity through `prov:used` on a versioned `prov:Plan`. |
| `memory:memoryType` | One or more `skos:Concept` references in `memory:MemoryTypeScheme`. |
| `memory:sourceContext` | Stable identifier of the issuing server context, independent of its network address. |
| `memory:sourceRevision` | Exact source revision as text. Use the revision of an independently recorded occurrence when remembering an action. |
| `memory:sourceIdentity` | Stable resource or occurrence identifier when available. Require independent identity evidence if an address and revision can be reused. |
| `dcterms:description` | Optional account of circumstances or significance. Put any disputable conclusion in a linked Statement. |

Use five ordinary SKOS concepts in the scheme. `working` helps continue an unfinished step, `episodic` records an occurrence, `semantic` preserves knowledge, `procedural` retains a method and `prospective` recalls a future responsibility. An acceptance can be both episodic and prospective. No new kind is needed for these concepts.

### Relationships in the graph

Represent the links below as `context.chthonios.org/v1` Statements. Use the Recollection as subject and the indicated OWL object property in the `memory` namespace as predicate. Use the graph from `memory:inGraph` as `spec.context` and set the matching `iac.chthonios.org/parent-resource` annotation. Keep the links queryable using the existing Statement indexes. Write each link once, without a second editable list in the Recollection spec.

| Predicate | Target and meaning |
| --- | --- |
| `memory:recalls` | One original resource reference, qualified by the source identity and revision on the recollection. A shared subject of discussion may be a Statement, a review activity or another record. |
| `memory:interpretation` | Zero or more separate `context.chthonios.org/v1` Statements expressing what this author made of that source. |
| `memory:preservedAs` | Optional reference to an independently addressable verified extract or snapshot of the source. Keep the original `recalls` link. |
| `memory:respondsTo` | Optional `memory:Recollection` reference for a distinct perspective on an earlier recollection. A response alone says nothing about whether its author agrees. |
| `memory:challenges` | A reference to the exact interpretation Statement being disputed. One link per challenged claim in the respondent’s authorised graph. |

Use a typed range for `respondsTo`. For the remaining links, use reference-valued object properties without a narrow range. The service’s context Statement is distinct from `rdf:Statement`. Check the required interpretation and challenge target kind and API version explicitly in the worked example and consumer contract. Use full references including API version, namespace where applicable, kind and name. The live generic reference schema rejects an extra revision field. Keep pins separate.

The generated schemas express vocabulary domains, ranges and allowed property groups. The stricter application profile above includes cardinality, target resolution, scheme membership, graph consistency and identity checks. Test those invariants in the example validator. Runtime consumers must verify them before relying on a record. This increment adds no service admission controller or new global Statement advice.

## Disagreement and correction

Use a distinct stable name for each new claim. Keep the interpretation and its link in the remembering participant’s authorised graph. An existing claim can be cited directly where its identity, graph and access scope match. Distinct actors can interpret one occurrence differently. Where only a private graph is authorised, record the response there and avoid writing into another owner’s graph.

Each claim has a separate `context:status` Statement, initially `context:candidate`. Follow the existing curation convention for the other Statement links. A Statement asserts its triple in its graph. Present a disputed or superseded interpretation with its attribution and status. Never promote it automatically to organisational knowledge.

The following shorthand illustrates the example. Each row represents a separate relationship. A and B denote identified Statements.

```text
Analyst recollection    memory:recalls           Ledger mapping
Analyst recollection    memory:interpretation   A  (indirect use of order number)
Analyst recollection    memory:interpretation   B  (deployment required)
Mapping evidence        eval:supports           A
Compatibility evidence  eval:refutes            B
```

Only `eval:Evidence` can be the subject of those eval links. Link to the actual interpretation Statement. A recollection and its relationship to B are distinct from the claim B makes. A new corrected claim gets its own identity. Use an explicit replacement link such as `dcterms:isReplacedBy` where an authorised correction supersedes an earlier claim. Preserve the earlier author, time, evidence and status history required for review. A refutation alone does not authorise changing a human decision.

**Proposed private challenge.** A reviewer allowed to read B but unable to write to its graph can record a new recollection with `memory:challenges` pointing to B and `memory:respondsTo` pointing to the analyst’s recollection. Use a second protected example graph. Keep the reason and supporting material there. An authorised contribution to B’s graph is a separate operation. The challenge alone leaves B’s status, score and graph untouched. Never disclose a private link or its target to an unauthorised reader.

**Proposed evidence history.** Distinguish what was delivered at formation from evidence attached to a claim later. Use `prov:used` on the formation activity for attested inputs such as the versioned mapping entity. Link the recollection through `dcterms:references` to a protected, versioned activity record when available. The example record lists exact references offered, delivered and cited separately. For agent execution use the existing attempt record. A later compatibility test must not appear among the analyst’s inputs, even if its underlying data predates the review. If no historical record exists, report the original inputs as unknown.

## Formation and preservation boundaries

Policy formation is asynchronous. The accepted duty exists before the recollection. A RuleSession or equivalent listener can form the entry independently of dispatch. A later reconciliation can fill a missing mandatory entry from the committed occurrence. The deliberate path records an author’s judgement within their mandate. Two perspectives can share a source. Repeated delivery of an acceptance is still one acceptance. Runtime identity checks, retry handling and commissioning belong to later service work.

For material evidence, retain a verified extract or snapshot when permitted, either at formation or before source pruning. Preserve the original reference, revision and provenance. Use a version-specific retained entity with a verifiable content digest and source attribution in the example. Distinguish an extract from the full content. Recheck access to each target. If revision 7 cannot be recovered, report the gap. Never silently retrieve revision 8 in its place.

**Proposed verification fixture.** Supply a separate trusted preservation record outside the graph under test. Bind source context, original qualified reference, stable identity, revision, retained reference, full copy or exact extract boundaries, and SHA-256 of the retained bytes. Simulate the service recording this information while authorised to read revision 7. Verify the binding and bytes after removing the original from the fixture. Missing proof gives an unverified history gap. Reject conflicting identities or digests, including reuse of the original name and revision by another resource. This test does not require a new receipt kind or a live archive.

The proposed `context-archive-*` convention separates archival storage from routine selection. A direct authorised citation can resolve an archived item. The Librarian can conduct an explicitly commissioned historical search and the Curator can return relevant material to operational use. A prefix confers no authority. The ontology expresses links. It does not move, copy or delete data.

## Deliverables and checks

1. Add the vocabulary source, prefix, namespace, generator registration, service-facing reference page and catalogue entry. Follow the [pack pipeline](../../../README.md#pipeline). Regenerate all affected kinds because every kind declares a closed property group per loaded vocabulary. Include the generated references, typed terms and Statements, installer and manual load coverage, and a graph illustration in the Markdown reference. The current installer excludes the legacy HTML graph view. Avoid hand edits to generated output.
2. Add a small synthetic Ledger example and executable contract checks outside the default load. Use existing kinds for the acceptance activity, policy plan, participant identities, graph and versioned mapping. The example must work without any agent or commitment extension and with scoring disabled.
3. Verify a machine-recorded acceptance with zero interpretations, a Secretariat entry and a human overseer’s response concerning the same acceptance. Query by `memory:recalls` and source, then compare the pins. Expect three independently attributed perspectives and one occurrence. Demonstrate the two classifications on the policy entry.
4. Query the analyst’s two interpretations by subject, predicate and graph. Follow incoming evidence links. Only A has the mapping support and only B has the test refutation. Preserve both when adding a correction. Verify a private challenge singles out B without changing the analyst’s graph. Compare the recorded formation inputs with the later evidence. Include exact service requests and expected identities in the example guide.
5. Show two authorised recollections sharing one preserved source at revision 7 after revision 8 arrives. Count distinct source identities and revisions separately from recollection count. Test missing history and reuse of the source name. Reject malformed references, an RDF Statement substituted for a context Statement, mismatched graph and parent, and classification outside the scheme.
6. Validate the generated pack and sample, verify installer inclusion and exclusion of sample data, and test the example on an isolated local service when available. Record which checks actually ran. Keep the user’s running service unchanged unless explicitly authorised.

The builder chooses example names, synthetic data, validator implementation and test layout consistent with the repository. Exclude runtime memory selection, automatic curation, retention jobs, policy execution, live agent integration, new indexing infrastructure and scale testing from this pack increment. The later agent-server implementation consumes this contract through Chthonios.

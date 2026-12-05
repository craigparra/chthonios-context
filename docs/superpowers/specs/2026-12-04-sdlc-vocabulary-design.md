# Software delivery traceability (`sdlc`, OSLC, `eval` corpus typing): design

## Intent

Trace fixtures, unit tests and their results back to a corpus of requirements, and track **drift** over time. Requirements arrive from many places: Confluence page versions, Jira tickets, Trello cards, GitLab issues, emails, meetings and agent session transcripts. Fixtures and tests arrive from git history. The graph has to show, at any version:

- **drift**: a requirement changed and what verifies it didn't, or the reverse
- **ambiguity**: requirement text that doesn't reduce to clauses, or is missing a strength, persona or value
- **conflict**: two criteria with the same Given and When but contradictory Thens, or a decision that contradicts a requirement
- **gaps**: a link missing anywhere in the chain
- **status**: how far each requirement is covered, from specified to verified by passing tests

Links between these things are messy in practice. They depend on the silo, team or individual: Jira keys in commit messages, tags in feature files, links between pages, or nothing written down at all. Explicit links are harvested. The rest are inferred as candidate Statements with evidence, scored by `eval`.

This is the first of three projects:
1. **The vocabulary** (this design)
2. The per-source adapters (Confluence, Jira, Trello, GitLab, SharePoint, email, git, CI)
3. The analysis that computes drift, ambiguity, conflict, gaps and status

Projects 2 and 3 are out of scope here, but the vocabulary has to give them everything they need to write.

## Goals

- Model the structure of agile artefacts formally: a user story (*as a* persona, *I want* an expression, *so that* a business value) and an acceptance criterion (*given* an expression, *when* an expression, *then* an expression).
- **Clauses and their boolean combinations are resources of their own.** They are always reused across criteria ("Given I clicked login"). A query like "which criteria start from this clause?" or "which criteria share a Given and When?" must work.
- Trace from numbered business requirements down through stories and criteria, clauses, step patterns, step definitions per language, test cases and scripts, to test **results**. Completion needs results, not just tests.
- **Every trace link points at versions**, so that drift can be computed.
- Source-neutral: one shape for an artefact, whatever system it lives in.
- Typed, versioned corpora, with access set per member, a session driver and that driver's connections, and evidence from authenticated sources.
- Technical requirements and constraints (the engineer dictates the language, the architecture insists on AWS) and non-functional qualities.
- Decisions, with their options, consequences and supersession.

## Non-goals

- Project management, finance and governance methodologies (PRINCE2, Six Sigma, budgets, RAID logs). The agile flavours appear only as concept schemes that classify artefacts.
- The adapters and the analysis (projects 2 and 3).
- Generating feature files or code from the graph. The model shouldn't prevent it, but it isn't a goal.

## Anti-goals

- **Reinventing standard terms.** The ontology guides say to prefer existing standards, designed by experts. `sdlc` defines only what OSLC, PROV, DCMI, DCAT, SKOS, FOAF, BIBO and BCP 14 don't.
- **Links to the living item only.** A trace that can't say which version it was made against can't show drift. That would make the whole exercise pointless.
- **Clauses as free text inside a criterion.** That loses reuse and the conflict query.
- **Inferring that a corpus is closed.** Access is the ontologist's decision (see `eval` below).

## Approaches considered

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | Load OSLC (Requirements, Quality, Change and Configuration Management, plus a subset of Core) as reference vocabularies, and write a thin `sdlc` on top for what OSLC lacks | Standard terms where they exist, and alignment with tools that speak OSLC (Jira adapters, DOORS, IBM ELM). Costs two vocabularies and OSLC's quirks. |
| B | One self-contained `sdlc`, with `skos:closeMatch` to OSLC | Coherent and quick, but it reinvents standard terms, against the repository's inclusion rule and the ontology guides. |
| C (dropped) | Only what's already loaded (`prov`, `skos`, `dcterms`, `bibo`) | Can't express Given/When/Then or step patterns except as free text. |

Chosen by the user: "prefer standards that exist; they were designed by experts, use them."

## Findings that shape the build

- **OSLC Turtle is available and parses cleanly under `riot`** (OASIS OSLC Open Project, `docs.oasis-open-projects.org/oslc-op/…/os/`):
  - `requirements-management-vocab.ttl` (RM 2.1): `Requirement`, `RequirementCollection`, and the trace links `elaborates`/`elaboratedBy`, `satisfies`/`satisfiedBy`, `specifies`/`specifiedBy`, `decomposes`/`decomposedBy`, `constrains`/`constrainedBy`, `validatedBy`, `implementedBy`, `trackedBy`, `affectedBy`, `uses`
  - `quality-management-vocab.ttl` (QM 2.1): `TestPlan`, `TestCase`, `TestScript`, `TestExecutionRecord`, `TestResult`, `status`, `validatesRequirement`, `runsTestCase`, `executesTestScript`, `reportsOnTestCase`, `producedByTestExecutionRecord`, `runsOnTestEnvironment`, and the change-request links
  - `change-mgt-vocab.ttl` (CM 3.0): change requests, defects, tasks and enhancements, which is how tickets are typed
  - `config-vocab.ttl` (Config 1.0): `VersionResource`, `versionId`, `ChangeSet`, `Baseline`, `Stream`, `committer`, `committed`. With `dcterms:isVersionOf` and `prov:wasRevisionOf`, that's the standard model for versioned artefacts.
  - `core-vocab.ttl` (Core 3.0): mostly service discovery (`Dialog`, `OAuthConfiguration`, `CreationFactory`). Load a subset, as was done for `bibo`: `Discussion`, `Comment`, `shortId`, `shortTitle`, `inReplyTo`, `discussedBy`, `modifiedBy`, the impact types, and whatever the other OSLC vocabularies reference.
- **The OSLC vocabularies declare no `rdfs:domain` or `rdfs:range`.** Those live in the separate resource-shape files (`*-shapes.ttl`), which also parse cleanly. See OSLC domains from the shapes files.
- `bcp14` is loaded already: a requirement's strength (`MUST`, `SHOULD`, `MAY`) cites it.
- No standard RDF exists for Gherkin, the user-story template, step patterns or architecture decision records. Those are what `sdlc` adds.

## Versioning: the core rule

Each tracked thing has a **concept resource**, the living item ("BR-12", "login.feature", "PROJ-123"). Each version of it is a separate **version resource**, typed `oslc_config:VersionResource` as well as its own type:
- `dcterms:isVersionOf` points to the concept resource
- `oslc_config:versionId` holds the version: a Confluence version number, a git blob or commit SHA, a Jira change id
- `prov:wasRevisionOf` points to the previous version
- `prov:wasGeneratedBy` points to the activity that made it: an `oslc_config:ChangeSet` for a git commit, a page edit or a ticket update (a `prov:Activity`), with `prov:wasAssociatedWith` and `oslc_config:committer` for the author and `prov:endedAtTime` for when
- `dcterms:source` holds its URL or key in the source system

**Trace links (`oslc_rm:*`, `oslc_qm:*`, `sdlc:*` links) are made between version resources.** A link between concept resources is a convenience, derived from the latest versions. It is never the only record. Drift is then a query: a concept whose latest version has no trace link, while an earlier version had one.

A **baseline** (`oslc_config:Baseline`) is a frozen set of versions across sources. Use it for "the state when layer 2 of lecho shipped" and as the corpus version an assessment was made against.

## OSLC domains from the shapes files

The OSLC vocabularies declare no domains, so under the generator's rules their properties would land on every kind in the context base. The OSLC resource-shape files (`*-shapes.ttl`, alongside each vocabulary) do give them: every RM, QM, CM and Config class has a shape listing its properties (`oslc:describes` the class, `oslc:property` / `oslc:propertyDefinition` the property, `oslc:range` the range).

Strictness is kept: every kind still has a closed group for every loaded vocabulary. Regenerating everything is an up-front, one-time step, as today. No generator change and no service-side schema composition is needed. Overlays were rejected because vocabularies aren't loaded and unloaded at runtime, and open groups were rejected because they lose strictness.

- **A preprocessing step**, like `tools/subset.py` for `bibo`, writes each OSLC `index.ttl` from the OASIS vocabulary, plus its shapes converted to **`schema:domainIncludes`** and **`schema:rangeIncludes`**. The generator already reads those where `rdfs:domain` and `rdfs:range` are missing. It uses `domainIncludes`, not `rdfs:domain`, because a property in several shapes applies to any of them, where several `rdfs:domain`s would mean all of them.
- **Only each vocabulary's own properties.** The shapes also list `dcterms:title` and similar, and importing those would narrow `dcterms` for every kind.
- **Leftovers are reported.** A property still without a domain is given its vocabulary's main class by hand in the subset file, not left to apply everywhere.
- **Honest documents.** Each OSLC `index.md` says which statements were derived from the shapes, and which subset of OSLC Core was kept.
- **Built and checked on a separate local instance first**, then the whole context base is regenerated and applied together.

## Vocabulary additions

### OSLC namespaces

Load RM, QM, CM, Config and the Core subset through the normal pipeline. Each gets a line in `tools/prefixes.yaml`, a namespace, an API group, `index.md`, `index.ttl` and a graph view, and goes into `VOCABS` in the load sequence and the table in `context/index.md`. Their prefixes in the specifications are `oslc`, `oslc_rm`, `oslc_qm`, `oslc_cm` and `oslc_config`.

### `sdlc`: namespace `sdlc`, API group `sdlc.chthonios.org/v1`, IRI `https://chthonios.org/ns/sdlc#`

Hand-written in `sdlc/index.ttl`, like `eval`, and generated through the normal pipeline. The ontology header uses `vann` and `owl:versionInfo`.

**Requirements**

| Term | Type | Meaning |
|---|---|---|
| `sdlc:BusinessRequirement` | Class ⊑ `oslc_rm:Requirement` | A numbered business requirement. Its number is `dcterms:identifier` ("BR-12") |
| `sdlc:UserStory` | Class ⊑ `oslc_rm:Requirement` | As a persona, I want an expression, so that a business value. Connected to business requirements by `oslc_rm:elaborates` |
| `sdlc:asA` | ObjectProperty, UserStory → `sdlc:Persona` | |
| `sdlc:iWant` | ObjectProperty, UserStory → `sdlc:Expression` | |
| `sdlc:soThat` | ObjectProperty, UserStory → `sdlc:BusinessValue` | |
| `sdlc:BusinessValue` | Class ⊑ `prov:Entity` | A reusable statement of value ("customers don't abandon their basket") |
| `sdlc:Persona` | Class ⊑ `foaf:Agent` | An archetype that a story is told from. The same class serves the persona a pipeline acts as (with `prov:actedOnBehalfOf` a person) |
| `sdlc:AcceptanceCriterion` | Class ⊑ `oslc_rm:Requirement` | Given, when, then. Connected to its story by `oslc_rm:elaborates` |
| `sdlc:given`, `sdlc:when`, `sdlc:then` | ObjectProperty, AcceptanceCriterion → `sdlc:Expression` | |
| `sdlc:QualityRequirement` | Class ⊑ `oslc_rm:Requirement` | A non-functional requirement. `sdlc:quality` points to a concept in `sdlc:QualityScheme` |
| `sdlc:Constraint` | Class ⊑ `oslc_rm:Requirement` | A technical requirement imposed on the solution: a language, a platform, a cloud. Connected to what it constrains by `oslc_rm:constrains`. `sdlc:constraintType` points to a concept in `sdlc:ConstraintScheme` |
| `sdlc:strength` | ObjectProperty, `oslc_rm:Requirement` → `bcp14` concept | `MUST`, `SHOULD`, `MAY` and their negations |
| `sdlc:QualityScheme` | SKOS scheme | The ISO/IEC 25010 product quality characteristics (performance efficiency, compatibility, usability, reliability, security, maintainability, portability, functional suitability) and their sub-characteristics |
| `sdlc:ConstraintScheme` | SKOS scheme | Language, runtime, platform, hosting, data store, interface, regulatory |

**Expressions (the formal structure)**

| Term | Type | Meaning |
|---|---|---|
| `sdlc:Expression` | Class ⊑ `prov:Entity` | Anything a story's want or a criterion's given, when or then points to |
| `sdlc:Clause` | Class ⊑ `sdlc:Expression` | One atomic statement, with `rdfs:label` "I clicked login". Written once and reused everywhere |
| `sdlc:AllOf`, `sdlc:AnyOf` | Class ⊑ `sdlc:Expression` | Conjunction and disjunction. One `sdlc:operand` per member Expression. Optionally, `sdlc:operands` holds them in step order as an `@list` |
| `sdlc:Not` | Class ⊑ `sdlc:Expression` | Negation. `sdlc:negates` points to one Expression |
| `sdlc:StepPattern` | Class ⊑ `prov:Entity` | A Cucumber expression or regular expression (`sdlc:pattern`, "I clicked {string}") |
| `sdlc:instantiates` | ObjectProperty, Clause → StepPattern | A concrete clause is an instance of a pattern. `sdlc:arguments` holds an `@list` of its argument literals |
| `sdlc:StepDefinition` | Class ⊑ `oslc_qm:TestScript` | Glue code that implements a pattern in one language, at one file version |
| `sdlc:implements` | ObjectProperty, StepDefinition → StepPattern | |
| `sdlc:language` | ObjectProperty → concept in `sdlc:LanguageScheme` | The programming language |

**Clauses and expressions aren't versioned. They're immutable.** A clause is identified by its wording, so rewording "I clicked login" makes a new clause. The old one gets `dcterms:isReplacedBy` the new one, and criteria still using the old clause are a `stale-trace` finding. A combination is identified by its operator and operands: its name is derived from them (for example, a short hash of the sorted operand names). So two criteria with the same operands share one `AllOf`. Personas and business values are the same: a change is a replacement. That keeps reuse queries simple, with no climbing from versions to concepts. What *is* versioned is the requirement, story or criterion that points at them. A criterion version's `sdlc:given` points at the clause or combination it used at that version.

**Operands are indexed one by one.** The Statement index stores an embedded list as text, not as references. So `AllOf` and `AnyOf` carry one `sdlc:operand` Statement per member (unordered, so a query can find them), and also `sdlc:operands` as an `@list` when the order of the Gherkin steps matters.

A Gherkin `And` or `But` is an `AllOf`. `AnyOf` and `Not` extend Gherkin. A writer that turns the graph into feature files needs a rule for them, which is out of scope.

A feature file's scenario is an `oslc_qm:TestCase` with `oslc_qm:validatesRequirement` its criterion. The feature file itself is an `oslc_qm:TestScript`. A unit test is a `TestCase` and `TestScript` in the same way. A run is an `oslc_qm:TestExecutionRecord`. Each result is an `oslc_qm:TestResult` with `oslc_qm:status` (a pass, fail, skip or error concept from `sdlc:ResultScheme`) and `sdlc:atRevision`, the git revision tested.

**Where artefacts live**

| Term | Type | Meaning |
|---|---|---|
| `sdlc:states` | ObjectProperty, source item version → requirement, story, criterion, decision or constraint version | "This Jira ticket version / Confluence page version / email states this story." The same story can be stated in several places, and they can disagree |

Source items keep standard types: tickets `oslc_cm:ChangeRequest` (and its subclasses), emails `bibo:Email`, wiki and Confluence pages `bibo:Webpage`, transcripts and meeting notes `foaf:Document`. Their genre comes from `eval:GenreScheme` (below).

**Decisions and the solution**

| Term | Type | Meaning |
|---|---|---|
| `sdlc:Decision` | Class ⊑ `prov:Entity` | An architecture decision record: `sdlc:decisionContext`, `sdlc:option` (several), `sdlc:chose`, `sdlc:consequence`, `sdlc:decisionStatus`. Made in a `prov:Activity` (a meeting, session or thread) and attributed to agents |
| `sdlc:Option` | Class ⊑ `prov:Entity` | A considered alternative |
| `sdlc:DecisionStatusScheme` | SKOS scheme | `proposed`, `accepted`, `superseded`, `deprecated`, `rejected`. A superseded decision has `dcterms:isReplacedBy` the decision that replaced it |
| `sdlc:Increment` | Class ⊑ `prov:Entity` | One delivered layer of a solution (lecho as a class, then CLI, API, web app, mobile app). `sdlc:extends` the previous increment, `oslc_rm:satisfies` the requirement versions it meets, `dcterms:hasPart` its scripts and components, `sdlc:baseline` the `oslc_config:Baseline` it was built from |
| `sdlc:MethodologyScheme` | SKOS scheme | Scrum, Kanban, XP, BDD, TDD, and the artefacts each names (Scrum's increment and product backlog item, BDD's scenario), `skos:related` to the `sdlc` and OSLC classes they correspond to |

**Findings**

| Term | Type | Meaning |
|---|---|---|
| `sdlc:Finding` | Class ⊑ `prov:Entity` | One detected problem. `sdlc:findingType` points to a concept in `sdlc:FindingScheme`. `sdlc:concerns` points to the versions involved, `rdfs:comment` explains it, and `eval:Evidence` supports or refutes it like any claim. Curated with `context:status` and the `eval` gates |
| `sdlc:FindingScheme` | SKOS scheme | `drift`, `ambiguity`, `conflict`, `gap` (broader concepts), with narrower ones: `unelaborated-requirement` (no story), `no-acceptance-criteria`, `undefined-step` (a clause with no step definition in a target language), `unvalidated-criterion` (no test case), `unexecuted-test` (no result at the revision), `failing-test`, `orphan-test` (no requirement), `stale-trace` (the link is to a version that isn't the latest), `contradicting-outcome`, `superseded-decision-in-use`, `vague-term`, `missing-strength`, `missing-value`, `missing-persona`, `inconsistent-statement` (the same artefact stated differently in two places) |
| `sdlc:coverage` | ObjectProperty, requirement version → concept in `sdlc:CoverageScheme` | `specified`, `elaborated`, `criteria-defined`, `implemented` (every clause has a step definition in each target language), `verified` (every test case passes at the latest revision). Computed by project 3 and confirmed by a curator |

A gap is a missing link, and the graph is open-world, so a gap isn't a query result on its own: it's asserted as a Finding by the analysis, with the query it ran as evidence. That way, a gap someone has accepted ("no criteria for BR-7, by design") stays recorded and isn't reopened.

### `eval` additions: typed, versioned corpora

| Term | Type | Meaning |
|---|---|---|
| `eval:Corpus` | Class ⊑ `dcmitype:Collection`, `prov:Entity` | A corpus. It's versioned like any artefact (`dcterms:isVersionOf`, `prov:wasRevisionOf`). Members are `dcterms:hasPart` |
| `eval:genre` | ObjectProperty → concept in `eval:GenreScheme` | `agent-transcript`, `meeting-notes`, `email-thread`, `chat`, `ticket`, `wiki-page`, `document`, `commit`, `feature-file`, `test-code`, `test-report`, `web-page` |
| `dcterms:accessRights` | (existing) on each member → concept in `eval:AccessScheme` | `open` (the default) or `closed`. The corpus's effective access is the most restrictive of its members, at that version |
| `eval:Session` | Class ⊑ `prov:Activity` | One curation session. `prov:wasAssociatedWith` its **driver**: the ontologist, or a `sdlc:Persona` with `prov:actedOnBehalfOf` a person when a pipeline drives |
| `eval:connectedTo` | ObjectProperty, Session → `dcat:DataService` | An authenticated source reachable in the session (an Atlassian site, a SharePoint tenant, a GitLab instance), with `dcat:endpointURL` |
| `eval:authenticated` | concept in `eval:BasisScheme` | Evidence from a source that needs credentials to read: a corporate system, a private repository, a paywalled publication. The evidence names the source (`dcterms:source`, the item's URL or key) and the session it came from (`prov:wasGeneratedBy`) |
| `eval:againstCorpus` | ObjectProperty, Assessment → Corpus version | The corpus version an assessment was computed against |

**Research reach, as decided:** the boundary is the driver, not the corpus. Research may use whatever the driver is connected to in that session, plus the public web and models. `closed` is an exception that only the ontologist sets (an NDA, say), and it turns off the web pass for that corpus. It isn't inferred from markings.

**This changes `corpus-to-statements`:** Phase 0 no longer classifies access from markings ("internal", "confidential", "paywalled"). Access moves from `plan.yaml` into the graph, per member, defaulting to `open`. An `authenticated` research pass runs over the session's connections, and the skill asks for a connection when one is needed but missing, rather than falling back to the web. `eval.md`, the evidence table and the service's default bases need updating. The default base for `authenticated` is 0.75: below a corpus quote (0.9), above the web (0.6), because it's the organisation's own record.

## Validation

**In this project:** `tools/validate.py` passes, and a hand-written example (`sdlc/examples/`, like `eval/examples/alice.yaml`) validates and applies. The example has one business requirement, story, criterion with a reused clause and an `AllOf`, step pattern, step definition, test case and test result, all version-pinned, plus one Finding. The Statement query "criteria whose `sdlc:given` is clause X" returns both criteria that share it.

**After this project: lecho**, a worked example in a separate session and a new repository. **lecho** takes a string and echoes it back whole, then shorter and shorter, until nothing is left (`hello`, `hell`, `hel`, `he`, `h`). It's a play on the Unix `echo` command.

- **The requirements corpus is kept apart from the targets.** The requirements (transcripts, notes, email, the Statements made from them) live in a corpus of their own. Each implementation is a **target**: a stack that the same requirements are cycled against, such as a Python class, a Java class or a TypeScript API. Each target is its own repository.
- **Layers:** a class, then a CLI, an API, a web app and a mobile app. Each layer is an `sdlc:Increment` that extends the one before it **in its target**. The non-functional requirements vary, and decisions are made and replaced along the way (drift planted on purpose).
- **Built-in ambiguities** that the findings must catch: shorter from which end? Is the empty string the last line? What happens with several words?

So the vocabulary needs:

| Term | Type | Meaning |
|---|---|---|
| `sdlc:Target` | Class ⊑ `prov:Entity` | A stack that requirements are realised in. `oslc_rm:constrainedBy` its `sdlc:Constraint`s (language, runtime, platform). `dcterms:source` is its repository |
| `sdlc:target` | ObjectProperty, Increment, TestExecutionRecord or StepDefinition → Target | Which target it belongs to. Coverage and findings are then per target: BR-12 can be `verified` in Python and have an `undefined-step` in Java |

## Decided by the user

- Approach A: prefer existing standards.
- Clauses and boolean combinations are resources of their own, reused across criteria.
- Every trace link is version-pinned, and test results are required.
- Sources are Confluence, Jira, Trello, GitLab issues, SharePoint, email, meetings and agent transcripts.
- The evidence basis is named `authenticated`, not "internal".
- Corpus type is dynamic: corpora are typed and versioned, with access per member.
- Research reach is whatever the driver (an ontologist or a pipeline persona) is connected to, plus the public web and models.
- Scope is delivery only, with no finance or project governance.
- lecho is the worked example. It runs in a later session and a new repository, with the requirements corpus kept apart from the targets, so the same requirements can be cycled against different stacks.
- **Strictness is kept.** Regeneration is an up-front, one-time step. OSLC properties get domains from the OSLC shapes, so they don't land on every kind (see OSLC domains from the shapes files).

## My calls (correct as needed)

- The namespace is `sdlc`.
- `sdlc:Persona` ⊑ `foaf:Agent`, shared by story personas and pipeline personas.
- `UserStory`, `AcceptanceCriterion`, `QualityRequirement` and `Constraint` are all `oslc_rm:Requirement`s, connected by `oslc_rm:elaborates` and `oslc_rm:constrains`.
- Decisions follow the architecture decision record shape and statuses, with supersession by `dcterms:isReplacedBy`.
- Qualities come from ISO/IEC 25010 characteristics, as a SKOS scheme.
- A gap is asserted as a Finding, not left only as a query.
- The `authenticated` base is 0.75.
- Load only a subset of OSLC Core.
- Clauses, expressions, personas and business values are immutable, so a change is a replacement (`dcterms:isReplacedBy`). Combinations are named by their operands, so the same combination is shared.
- `sdlc:operand` is one Statement per member, and can be queried. `sdlc:operands` is an optional ordered list.
- **What a connection is:** an MCP server or plugin available to the session for an authenticated source, such as Atlassian, SharePoint or GitLab. Each is recorded as a `dcat:DataService` that the session is `eval:connectedTo`. This project adds the `authenticated` pass to `corpus-to-statements`: use the session's connectors for research, cite the item's URL or key, and ask the ontologist to connect one when it's needed but missing. lecho is local only, so it doesn't exercise this pass. It gets checked on the first real internal corpus.

## Left to the builder

- ~~Prefix and namespace names for OSLC~~ **Settled in planning:** a `spec` group key must match `^([a-z][a-z0-9-]*|@list)$`, so `_` can't be used. The chthonios prefixes, namespaces and groups are `oslc`, `oslc-rm`, `oslc-qm`, `oslc-cm` and `oslc-config` (`oslc-rm:Requirement`, `oslc-rm.chthonios.org/v1`). The IRIs are unchanged, and each `index.md` gives the specification's own prefix (`oslc_rm`). This design writes the specifications' prefixes.
- Which OSLC Core terms the subset needs: the closure of what RM, QM, CM and Config reference, plus the discussion terms.
- Whether the CM and Config vocabularies need subsetting.
- Exact concept lists for the language, constraint, genre and result schemes. Keep them small, and extendable by `skos:broader` in a user's namespace.
- `index.md` for each new namespace (OKF, no build notes, linking back to `../context/index.md`) and the rows in `context/index.md`.
- Updates to the load sequence in `AGENTS.md` (the new vocabularies in `VOCABS`, in dependency order: OSLC Core before RM, QM, CM and Config, and `sdlc` after them, `bibo`, `bcp14` and `eval`).

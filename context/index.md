---
okf_version: "0.3"
type: Index
title: The chthonios context reference
description: Overview of the reference vocabularies loaded into chthonios, how RDF terms and triples become chthonios kinds, typed resources and Statements, how the context Statement differs from rdf:Statement, how corpus namespaces are organised, and how to build new knowledge in your own namespace on top of them.
tags: [chthonios, context, knowledge-graph, rdf, statement, vocabulary, namespace, rbac, index]
status: draft
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-12-04T00:00:00Z
sources:
  - id: rdf12-concepts
    resource: https://www.w3.org/TR/rdf12-concepts/
    title: RDF 1.2 Concepts and Abstract Syntax
  - id: rdf-ns
    resource: http://www.w3.org/1999/02/22-rdf-syntax-ns#
    title: The RDF Concepts Vocabulary (RDF)
---

The context base is a set of vocabularies, and the knowledge described with them, in which every fact is a chthonios resource. You read it, extend it and control access to it with the same API as everything else in chthonios. Start here, in the `context` namespace.

Two documents in this namespace say what the server holds:
- **[`DISCOVER.md`](DISCOVER.md)** lists every indexed corpus: its namespace, its title, what it covers and its parent. Read it to find which namespace could answer a question. If the file is missing, no corpus has been indexed yet.
- **`index.md`**, this page, is the reference for the loaded vocabularies and the data model.

The base has two layers:
- **Vocabularies.** W3C, DCMI and OASIS standards, with others for software delivery, evidence and memory. Each one has a namespace of its own, holding kinds, typed term resources and `Statement`s.
- **Your knowledge.** New namespaces whose resources are instances of those kinds, linked by `Statement`s that use the reference terms as predicates.

Every reference namespace publishes two documents next to its resources:
- **`index.md`**: what the vocabulary is, what's deployed and where it fits.
- **`index.ttl`**: the Turtle that was ingested, the formal shape of the namespace.

Both are served at `/iac/documents/<namespace>/<file>`, so the links on this page are relative to that path.

# Reference namespaces

Vocabularies that others build on come first. The Kinds and Statements counts link to the queries that list them, 25 at a time. To get the next page, raise `offset` by `limit`.

| Namespace | Vocabulary | Role in the context base | API group | Kinds | Statements | Shape |
|---|---|---|---|---|---|---|
| [`rdf`](../rdf/index.md) | RDF 1.2 concepts | The data model: `type`, `Property`, lists, containers, `rdf:Statement` | `rdf.chthonios.org/v1` | [8](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20rdf-chthonios-org-v1%25&offset=0&limit=25) | [182](../../namespaces/rdf/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) | [ttl](../rdf/index.ttl) |
| [`rdfs`](../rdfs/index.md) | RDF Schema | Classes, hierarchies, domains and ranges, `label` and `comment`. Every other vocabulary describes itself with it | `rdfs.chthonios.org/v1` | [6](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20rdfs-chthonios-org-v1%25&offset=0&limit=25) | [91](../../namespaces/rdfs/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) | [ttl](../rdfs/index.ttl) |
| [`dcam`](../dcam/index.md) | DCMI Abstract Model | Vocabulary encoding schemes | `dcam.chthonios.org/v1` | [1](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20dcam-chthonios-org-v1%25&offset=0&limit=25) | [26](../../namespaces/dcam/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) | [ttl](../dcam/index.ttl) |
| [`dc`](../dc/index.md) | Dublin Core elements 1.1 | The 15 legacy metadata elements; prefer `dcterms` | `dc.chthonios.org/v1` | 0 | [107](../../namespaces/dc/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) | [ttl](../dc/index.ttl) |
| [`dcterms`](../dcterms/index.md) | DCMI Metadata Terms | Descriptive metadata for anything: title, creator, date, licence, source | `dcterms.chthonios.org/v1` | [22](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20dcterms-chthonios-org-v1%25&offset=0&limit=25) | [700](../../namespaces/dcterms/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) | [ttl](../dcterms/index.ttl) |
| [`dcmitype`](../dcmitype/index.md) | DCMI Type Vocabulary | Coarse resource types: `Text`, `Dataset`, `Image`, `Event`, ... | `dcmitype.chthonios.org/v1` | [12](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20dcmitype-chthonios-org-v1%25&offset=0&limit=25) | [89](../../namespaces/dcmitype/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) | [ttl](../dcmitype/index.ttl) |
| [`xsd`](../xsd/index.md) | XML Schema datatypes | The datatypes of typed literals (`xsd:date`, `xsd:integer`) | none | 0 | [182](../../namespaces/xsd/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) | [ttl](../xsd/index.ttl) |
| [`owl`](../owl/index.md) | OWL 2 | Ontology headers, class and property characteristics, equivalence | `owl.chthonios.org/v1` | [26](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20owl-chthonios-org-v1%25&offset=0&limit=25) | [450](../../namespaces/owl/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) | [ttl](../owl/index.ttl) |
| [`skos`](../skos/index.md) | SKOS | Taxonomies, thesauri and controlled vocabularies | `skos.chthonios.org/v1` | [4](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20skos-chthonios-org-v1%25&offset=0&limit=25) | [246](../../namespaces/skos/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) | [ttl](../skos/index.ttl) |
| [`skosxl`](../skosxl/index.md) | SKOS-XL | Labels as resources | `skosxl.chthonios.org/v1` | [1](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20skosxl-chthonios-org-v1%25&offset=0&limit=25) | [57](../../namespaces/skosxl/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) | [ttl](../skosxl/index.ttl) |
| [`foaf`](../foaf/index.md) | FOAF | People, agents, documents and online accounts | `foaf.chthonios.org/v1` | [13](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20foaf-chthonios-org-v1%25&offset=0&limit=25) | [626](../../namespaces/foaf/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) | [ttl](../foaf/index.ttl) |
| [`vann`](../vann/index.md) | VANN | Annotations for vocabulary descriptions (preferred prefix, usage notes) | none | 0 | [38](../../namespaces/vann/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) | [ttl](../vann/index.ttl) |
| [`prov`](../prov/index.md) | PROV-O | Provenance: entities, activities, agents and how they're related | `prov.chthonios.org/v1` | [50](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20prov-chthonios-org-v1%25&offset=0&limit=25) | [1,493](../../namespaces/prov/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) | [ttl](../prov/index.ttl) |
| [`time`](../time/index.md) | OWL-Time | Instants, intervals, durations and calendar descriptions | `time.chthonios.org/v1` | [20](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20time-chthonios-org-v1%25&offset=0&limit=25) | [1,103](../../namespaces/time/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) | [ttl](../time/index.ttl) |
| [`vcard`](../vcard/index.md) | vCard ontology | Contact details: addresses, telephones, email | `vcard.chthonios.org/v1` | [62](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20vcard-chthonios-org-v1%25&offset=0&limit=25) | [707](../../namespaces/vcard/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) | [ttl](../vcard/index.ttl) |
| [`org`](../org/index.md) | Organization Ontology | Organisations, units, posts, roles and memberships | `org.chthonios.org/v1` | [9](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20org-chthonios-org-v1%25&offset=0&limit=25) | [696](../../namespaces/org/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) | [ttl](../org/index.ttl) |
| [`dcat`](../dcat/index.md) | DCAT 3 | Catalogues, datasets, distributions and data services | `dcat.chthonios.org/v1` | [9](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20dcat-chthonios-org-v1%25&offset=0&limit=25) | [1,627](../../namespaces/dcat/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) | [ttl](../dcat/index.ttl) |
| [`rfc`](../rfc/index.md) | RFC vocabulary | IETF documents and their streams, categories and maturity | `rfc.chthonios.org/v1` | [7](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20rfc-chthonios-org-v1%25&offset=0&limit=25) | [137](../../namespaces/rfc/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) | [ttl](../rfc/index.ttl) |
| [`bcp14`](../bcp14/index.md) | BCP 14 keywords | `MUST`, `SHOULD`, `MAY` and their negations, as SKOS concepts | `bcp14.chthonios.org/v1` | [1](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20bcp14-chthonios-org-v1%25&offset=0&limit=25) | [94](../../namespaces/bcp14/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) | [ttl](../bcp14/index.ttl) |
| [`bibo`](../bibo/index.md) | BIBO (subset) | Corporate documents and citations: reports, specifications, standards, authorship | `bibo.chthonios.org/v1` | [25](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20bibo-chthonios-org-v1%25&offset=0&limit=25) | [432](../../namespaces/bibo/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) | [ttl](../bibo/index.ttl) |
| [`eval`](../eval/index.md) | Evidence and cogency | Evidence for and against Statements, their assessments (cogency scores and gates), corpus coverage, gaps, verdicts and spot checks, scoring methods, modelling heuristics, and typed corpora and sessions | `eval.chthonios.org/v1` | [14](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20eval-chthonios-org-v1%25&offset=0&limit=25) | [606](../../namespaces/eval/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) | [ttl](../eval/index.ttl) |
| [`oslc`](../oslc/index.md) | OSLC Core (subset) | Discussions, comments, short identifiers and titles, link impact: the base of the OSLC lifecycle vocabularies | `oslc.chthonios.org/v1` | [3](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20oslc-chthonios-org-v1%25&offset=0&limit=25) | [127](../../namespaces/oslc/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) | [ttl](../oslc/index.ttl) |
| [`oslc-rm`](../oslc-rm/index.md) | OSLC Requirements Management | Requirements and their trace links: elaborates, satisfies, constrains, validatedBy, implementedBy | `oslc-rm.chthonios.org/v1` | [2](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20oslc-rm-chthonios-org-v1%25&offset=0&limit=25) | [109](../../namespaces/oslc-rm/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) | [ttl](../oslc-rm/index.ttl) |
| [`oslc-qm`](../oslc-qm/index.md) | OSLC Quality Management | Test plans, cases, scripts, runs and results, and the requirements they validate | `oslc-qm.chthonios.org/v1` | [5](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20oslc-qm-chthonios-org-v1%25&offset=0&limit=25) | [147](../../namespaces/oslc-qm/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) | [ttl](../oslc-qm/index.ttl) |
| [`oslc-cm`](../oslc-cm/index.md) | OSLC Change Management | Change requests (tickets, issues, cards): defects, enhancements, tasks, their state and links | `oslc-cm.chthonios.org/v1` | [9](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20oslc-cm-chthonios-org-v1%25&offset=0&limit=25) | [326](../../namespaces/oslc-cm/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) | [ttl](../oslc-cm/index.ttl) |
| [`oslc-config`](../oslc-config/index.md) | OSLC Configuration Management | Versions, change sets, streams and baselines | `oslc-config.chthonios.org/v1` | [15](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20oslc-config-chthonios-org-v1%25&offset=0&limit=25) | [222](../../namespaces/oslc-config/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) | [ttl](../oslc-config/index.ttl) |
| [`sdlc`](../sdlc/index.md) | Software delivery traceability | User stories, acceptance criteria, reusable clauses, step patterns, decisions, targets, findings and coverage of a version-pinned trace | `sdlc.chthonios.org/v1` | [27](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20sdlc-chthonios-org-v1%25&offset=0&limit=25) | [679](../../namespaces/sdlc/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) | [ttl](../sdlc/index.ttl) |
| [`eai`](../eai/index.md) | Enterprise application integration | Services, operations, OpenAPI and SOAP message schemas, field mappings, channels and design patterns | `eai.chthonios.org/v1` | [16](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20eai-chthonios-org-v1%25&offset=0&limit=25) | [287](../../namespaces/eai/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) | [ttl](../eai/index.ttl) |
| [`bacm`](../bacm/index.md) | BACM 1.1 (OMG), core | Business architecture: the base classes and how BACM relates one thing to another | `bacm.chthonios.org/v1` | [12](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20bacm-chthonios-org-v1%25&offset=0&limit=25) | [158](../../namespaces/bacm/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) | [ttl](../bacm/index.ttl) |
| [`bacm-smm`](../bacm-smm/index.md) | BACM measures | Measure libraries, measurements and their scope | `bacm-smm.chthonios.org/v1` | [4](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20bacm-smm-chthonios-org-v1%25&offset=0&limit=25) | [23](../../namespaces/bacm-smm/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) | [ttl](../bacm-smm/index.ttl) |
| [`bacm-sgy`](../bacm-sgy/index.md) | BACM strategy | Means, ends, initiatives and changes | `bacm-sgy.chthonios.org/v1` | [23](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20bacm-sgy-chthonios-org-v1%25&offset=0&limit=25) | [240](../../namespaces/bacm-sgy/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) | [ttl](../bacm-sgy/index.ttl) |
| [`bacm-cap`](../bacm-cap/index.md) | BACM capabilities | What a business does: capabilities, business objects, information, outcomes and roles | `bacm-cap.chthonios.org/v1` | [46](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20bacm-cap-chthonios-org-v1%25&offset=0&limit=25) | [537](../../namespaces/bacm-cap/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) | [ttl](../bacm-cap/index.ttl) |
| [`bacm-prd`](../bacm-prd/index.md) | BACM products and offerings | Offerings to customers and suppliers, and their outcomes | `bacm-prd.chthonios.org/v1` | [17](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20bacm-prd-chthonios-org-v1%25&offset=0&limit=25) | [141](../../namespaces/bacm-prd/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) | [ttl](../bacm-prd/index.ttl) |
| [`bacm-prc`](../bacm-prc/index.md) | BACM processes | Processes and activities | `bacm-prc.chthonios.org/v1` | [5](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20bacm-prc-chthonios-org-v1%25&offset=0&limit=25) | [43](../../namespaces/bacm-prc/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) | [ttl](../bacm-prc/index.ttl) |
| [`bacm-cus`](../bacm-cus/index.md) | BACM customers and value | Customers, journeys, value propositions and value streams | `bacm-cus.chthonios.org/v1` | [20](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20bacm-cus-chthonios-org-v1%25&offset=0&limit=25) | [251](../../namespaces/bacm-cus/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) | [ttl](../bacm-cus/index.ttl) |
| [`bacm-org`](../bacm-org/index.md) | BACM organisation | Legal entities, organisation units and systems | `bacm-org.chthonios.org/v1` | [18](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20bacm-org-chthonios-org-v1%25&offset=0&limit=25) | [237](../../namespaces/bacm-org/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) | [ttl](../bacm-org/index.ttl) |
| [`bacm-vdml`](../bacm-vdml/index.md) | VDML 1.1 (OMG), joined to BACM | How work delivers value, and the trace from software to strategy | `bacm-vdml.chthonios.org/v1` | [65](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20bacm-vdml-chthonios-org-v1%25&offset=0&limit=25) | [2086](../../namespaces/bacm-vdml/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) | [ttl](../bacm-vdml/index.ttl) |
| [`togaf`](../togaf/index.md) | TOGAF architecture terminology | Architecture building blocks, views, stakeholder concerns and the roadmap from baseline to target. | `togaf.chthonios.org/v1` | [1](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20togaf-chthonios-org-v1%25&offset=0&limit=25) | [76](../../namespaces/togaf/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) | [ttl](../togaf/index.ttl) |
| [`babok`](../babok/index.md) | BABOK business analysis terminology | The six business analysis core concepts, requirement categories, acceptance criteria and traceability. | `babok.chthonios.org/v1` | [1](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20babok-chthonios-org-v1%25&offset=0&limit=25) | [78](../../namespaces/babok/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) | [ttl](../babok/index.ttl) |
| [`pmbok`](../pmbok/index.md) | PMBOK project management terminology | Charters, deliverables, work packages, milestones, baselines, risks, issues and change requests. | `pmbok.chthonios.org/v1` | [1](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20pmbok-chthonios-org-v1%25&offset=0&limit=25) | [64](../../namespaces/pmbok/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) | [ttl](../pmbok/index.ttl) |
| [`kit`](../kit/index.md) | Agent kit | Skills, hook handlers and persona profiles that agents load from the server, with their versions and releases | `kit.chthonios.org/v1` | [6](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20kit-chthonios-org-v1%25&offset=0&limit=25) | [95](../../namespaces/kit/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) | [ttl](../kit/index.ttl) |
| [`agent`](../agent/index.md) | Agent routes and praxes | What the agent server does with each request: the tool that prepares the input, the skill and model that answer, and what is written back; and the praxes that gather one area of agent work | `agent.chthonios.org/v1` | [2](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20agent-chthonios-org-v1-%25&offset=0&limit=25) | [89](../../namespaces/agent/Statement?apiVersion=context.chthonios.org%2Fv1&offset=0&limit=25) | [ttl](../agent/index.ttl) |
| [`memory`](../memory/index.md) | Memory | Recollections, their sources and the claims each author drew from them | `memory.chthonios.org/v1` | [1](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20memory-chthonios-org-v1-%25&offset=0&limit=25) | [78](../../namespaces/memory/Statement?apiVersion=context.chthonios.org%2Fv1&offset=0&limit=25) | [ttl](../memory/index.ttl) |
| [`commitment`](../commitment/index.md) | Commitments | Duties, undertakings and the history of responsibility | `commitment.chthonios.org/v1` | [7](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20commitment-chthonios-org-v1-%25&offset=0&limit=25) | [437](../../namespaces/commitment/Statement?apiVersion=context.chthonios.org%2Fv1&offset=0&limit=25) | [ttl](../commitment/index.ttl) |
| [`claim`](../claim/index.md) | Claims | Shared propositions, qualifying Statements and adoption in destination graphs | `claim.chthonios.org/v1` | [2](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20claim-chthonios-org-v1-%25&offset=0&limit=25) | [148](../../namespaces/claim/Statement?apiVersion=context.chthonios.org%2Fv1&offset=0&limit=25) | [ttl](../claim/index.ttl) |
| [`lesson`](../lesson/index.md) | Lessons | How observations become guidance, who adopts each revision and which findings rely on it | `lesson.chthonios.org/v1` | [5](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20lesson-chthonios-org-v1-%25&offset=0&limit=25) | [363](../../namespaces/lesson/Statement?apiVersion=context.chthonios.org%2Fv1&offset=0&limit=25) | [ttl](../lesson/index.ttl) |
| [`flow`](../flow/index.md) | Flows | Programs as graphs of typed nodes and rules on edges, and what a check of each graph proved | `flow.chthonios.org/v1` | [6](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20flow-chthonios-org-v1-%25&offset=0&limit=25) | [221](../../namespaces/flow/Statement?apiVersion=context.chthonios.org%2Fv1&offset=0&limit=25) | [ttl](../flow/index.ttl) |
| [`flow-bind`](../flow-bind/index.md) | Flow bindings | What a flow is emitted as: bindings, and directions that hold no source in any language | `flow-bind.chthonios.org/v1` | [3](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20flow-bind-chthonios-org-v1-%25&offset=0&limit=25) | [97](../../namespaces/flow-bind/Statement?apiVersion=context.chthonios.org%2Fv1&offset=0&limit=25) | [ttl](../flow-bind/index.ttl) |
| [`flow-bind-py`](../flow-bind-py/index.md) | Flow bindings for Python | Python's directions, and the profiles that gather them | `flow-bind-py.chthonios.org/v1` | [1](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20flow-bind-py-chthonios-org-v1-%25&offset=0&limit=25) | [97](../../namespaces/flow-bind-py/Statement?apiVersion=context.chthonios.org%2Fv1&offset=0&limit=25) | [ttl](../flow-bind-py/index.ttl) |
| [`flow-bind-js`](../flow-bind-js/index.md) | Flow bindings for JavaScript | JavaScript's directions, and the profiles that gather them | `flow-bind-js.chthonios.org/v1` | [1](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20flow-bind-js-chthonios-org-v1-%25&offset=0&limit=25) | [97](../../namespaces/flow-bind-js/Statement?apiVersion=context.chthonios.org%2Fv1&offset=0&limit=25) | [ttl](../flow-bind-js/index.ttl) |
| [`flow-bind-java`](../flow-bind-java/index.md) | Flow bindings for Java | Java's directions, and the profiles that gather them | `flow-bind-java.chthonios.org/v1` | [1](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20flow-bind-java-chthonios-org-v1-%25&offset=0&limit=25) | [97](../../namespaces/flow-bind-java/Statement?apiVersion=context.chthonios.org%2Fv1&offset=0&limit=25) | [ttl](../flow-bind-java/index.ttl) |
| [`flow-bind-rs`](../flow-bind-rs/index.md) | Flow bindings for Rust | Rust's directions, and the profiles that gather them | `flow-bind-rs.chthonios.org/v1` | [1](../../kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name%20like%20flow-bind-rs-chthonios-org-v1-%25&offset=0&limit=25) | [110](../../namespaces/flow-bind-rs/Statement?apiVersion=context.chthonios.org%2Fv1&offset=0&limit=25) | [ttl](../flow-bind-rs/index.ttl) |
| [`schema`](../schema/index.md) | schema.org | Not ingested. The namespace exists so `schema:` CURIEs resolve to a prefix | none | 0 | 0 | none |

## What's left out, and why

These vocabularies aren't loaded:

- **schema.org** redefines types that the loaded vocabularies cover (`Person`, `Organization`, `PostalAddress`, `Dataset`), in more general terms. See [`schema`](../schema/index.md).
- **SHACL.** The kind schemas already behave like closed shapes, and further constraints belong in chthonios statement advice.
- **VoID, UDC and IATA ONE Record.** They're out of scope. UDC is classification data rather than a schema, and IATA is a large domain model.
- **SPARQL Service Description.**

# Corpus namespaces

A corpus is a body of source material held as Statements in a namespace of its own. [`DISCOVER.md`](DISCOVER.md) has one row for each indexed corpus, and the corpus's own `index.md` describes it: what it can answer, its graphs, the documents it holds and its sub-namespaces.

Corpus namespaces form a tree, from a topic down to narrower subtopics:

| Namespace | Holds | Parent |
|---|---|---|
| `context-<topic>` | A topic, such as `context-payments` | None |
| `context-<topic>-<subtopic>` | A narrower subject, or one with different maintainers, such as `context-payments-cards`. Deeper levels add a further `-<subtopic>` | The namespace one level up |
| `context-bench-<corpus>-<run id>` | A benchmark run. These names are reserved. Benchmark runs aren't indexed, so `DISCOVER.md` doesn't list them | `context-bench` |
| `context-kit` | The kit agents load: skills, hook handlers and persona profiles. This name is reserved. It isn't a corpus, so `DISCOVER.md` doesn't list it | None |

Names are lower case and at most 63 characters in all. A corpus can also be in a namespace that doesn't follow this pattern, so rely on `DISCOVER.md` rather than on the name.

The name alone doesn't make the tree. The service takes the hierarchy from an annotation on the child's `Namespace`:

```yaml
apiVersion: iac.chthonios.org/v1
kind: Namespace
metadata:
  name: context-payments-cards
  annotations:
    iac.chthonios.org/parent-resource: iac.chthonios.org/v1/default/Namespace/context-payments
```

Role bindings on a namespace apply to everything linked below it, so a grant on `context-payments` also covers `context-payments-cards`. A top-level topic has no parent annotation. It isn't linked to `context`, so write access to `context` doesn't reach every corpus.

# How RDF becomes chthonios resources

| RDF | chthonios |
|---|---|
| A vocabulary prefix (`foaf:`) | A `Namespace` (`foaf`) and an API group (`foaf.chthonios.org/v1`) |
| A class (`foaf:Person`) | A kind (`Person` in `foaf.chthonios.org/v1`), whose JSON schema lists the properties whose domain the class falls in, grouped by prefix |
| A term (class, property or individual) | A typed resource in the vocabulary's namespace, of the kind of its most specific `rdf:type`. For example, `foaf:knows` is kind `ObjectProperty` (`owl.chthonios.org/v1`) named `knows` in namespace `foaf` |
| An instance of a class | A resource of that kind, in any namespace. Its `spec` groups values by prefix: `spec.foaf.name`, `spec.dcterms.title` |
| A triple | A `Statement` (`context.chthonios.org/v1`) with `subject`, `predicate` and `object` |
| A literal | A scalar, or `{value, language}` / `{value, datatype}` |
| A blank node or RDF list | Embedded in the value that uses it: a map of prefix groups, or `{'@list': [...]}` |

The kind schemas are **closed within a loaded vocabulary and open beyond it**. A misspelt `foaf.nmae` is rejected. A property outside a class's domain (`org.headOf` on a `Document`) is rejected. A structured reference must point at a resource of the range's kind or a subclass of it. A CURIE (`foaf:Person`) or an absolute IRI is accepted without that check. A group for a prefix that isn't loaded is accepted as-is.

A few naming rules come from chthonios rather than RDF:
- **Names are matched case-insensitively.** When two terms differ only in case (`org:Organization` and `org:organization`, `foaf:givenName` and `foaf:givenname`), the property is renamed `-2` (`organization-2`), and its real CURIE is recorded in the annotation `rdf.chthonios.org/curie`. The key in a `spec` stays `organization`.
- **`.` and a leading `_` aren't allowed in names.** So `rdf:version-1.2` is `version-1_2`, and `rdf:_1` is `seq_1` or `alt_1`.

Each vocabulary's terms carry RDFS and OWL facts (`subClassOf`, `domain`, `range`) as data. chthonios doesn't reason over them. The generated kind schemas are where those facts take effect.

# Statements

A `Statement` in `context.chthonios.org/v1` is the edge of the knowledge graph. Each one is a resource of its own: named, namespaced, permissioned, indexed and addressable.

```yaml
apiVersion: context.chthonios.org/v1
kind: Statement
metadata:
  name: <subject>-<prefix>-<predicate>-<prefix>-<object>
  namespace: <namespace>
spec:
  subject:   <reference>                     # required
  predicate: <reference> | "free text"       # required
  object:    <reference> | literal | {value, language|datatype} | embedded node   # required
  context:   <reference> | "free text" | null   # optional: the bounding context, as in a quad
```

A reference is `{namespace, apiVersion, kind, name}`. The service indexes every Statement by subject, predicate, object and context, so you can query across namespaces by any of them. It also records whether the statement is **bounded**: whether its predicate and object, and its context if it has one, are references rather than free text. Free text lets you capture a relationship before it's modelled ("is married to"). A bounded statement says the same thing in reference terms (`foaf:knows`), so it can be found by the term it uses and its ends can be followed.

## How it differs from rdf:Statement

RDF has its own `rdf:Statement` class, loaded here as kind `Statement` in `rdf.chthonios.org/v1`, with properties `rdf:subject`, `rdf:predicate` and `rdf:object`. They differ:

| | `context.chthonios.org/v1` `Statement` | `rdf.chthonios.org/v1` `Statement` |
|---|---|---|
| Meaning | **Asserts** the triple: it's a fact in the graph | **Describes** a triple (RDF reification). The triple it describes isn't asserted |
| Shape | `spec.subject`, `spec.predicate`, `spec.object`, `spec.context` | `spec.rdf.subject`, `spec.rdf.predicate`, `spec.rdf.object`, like any other RDF class instance |
| Predicate | A reference or free text | A reference to an `rdf:Property` |
| Context | Optional, a fourth element (a quad, like a named graph) | None |
| Use it for | Every fact you want in the graph, including statements about statements | Reproducing RDF data that uses reification |

A context `Statement` can itself be the subject of other Statements. That's how provenance, confidence or sources are attached to a fact. It's the same idea as RDF 1.2's triple terms and `rdf:reifies`, without a separate reifier resource. PROV-O's own axiom annotations are held this way (see [`prov`](../prov/index.md)).

## Curation status

A Statement asserts its triple as soon as it exists, so a Statement that hasn't been reviewed yet says so with a second Statement about it. The predicate is `context:status`, and the object is a concept from the scheme `context:StatementStatus`:

| Status | Meaning |
|---|---|
| `candidate` | Proposed, by an agent or a person, and not yet reviewed |
| `draft` | Reviewed and kept, but changed in review or waiting on a decision |
| `accepted` | Accepted by the responsible curator as asserting what its source means |
| `published` | Accepted, and released for consumers to rely on |

```yaml
apiVersion: context.chthonios.org/v1
kind: Statement
metadata:
  name: alice-org-headOf-acme-status
  namespace: acme
spec:
  subject:   { namespace: acme, apiVersion: context.chthonios.org/v1, kind: Statement, name: alice-org-headOf-acme }
  predicate: { namespace: context, apiVersion: owl.chthonios.org/v1, kind: ObjectProperty, name: status }
  object:    { namespace: context, apiVersion: skos.chthonios.org/v1, kind: Concept, name: candidate }
```

To add approval steps of your own, such as a legal review, define each one as a `skos:Concept` in your namespace whose `skos:broader` is the core status it refines (`acme:legal-approved` broader `context:accepted`). Anything that understands only the core lifecycle still reads it correctly.

To list a namespace's unreviewed Statements, query the status Statements and follow their subjects:

```text
GET /iac/namespaces/acme/Statement?apiVersion=context.chthonios.org/v1&w=predicate = owl.chthonios.org/v1/context/ObjectProperty/status&w=object = skos.chthonios.org/v1/context/Concept/candidate
```

Repeat `w=` to combine conditions. The [property](../../namespaces/context/ObjectProperty/status?apiVersion=owl.chthonios.org/v1) and the [status concepts](../../namespaces/context/Concept?apiVersion=skos.chthonios.org/v1&offset=0&limit=25) are in the `context` namespace.

## Historical references

A relationship can identify the exact revision of either endpoint. Write a
separate Statement whose subject is the relationship Statement and whose object
is a [PROV Entity](../prov/index.md) describing the revision. Use
`context:subjectRevision` for the subject or `context:objectRevision` for the
object. Keep the relationship's ordinary endpoint reference.

For example, a review activity uses `orders-mapping` through a `prov:used`
Statement. An `objectRevision` Statement links that use to `mapping-at-7`.
Four Statements about `mapping-at-7` establish its binding:

| Predicate | Value |
| --- | --- |
| `context:revisionOf` | Full reference to `orders-mapping` |
| `context:issuingContext` | `urn:example:orders` |
| `context:resourceIdentity` | `mapping-41` |
| `context:resourceRevision` | `"7"` |

The issuer identifier survives network address changes. The resource identity
distinguishes recreations at the same address, even when they reuse a revision
value. Verify these facts against independent records at the historical cutoff.
A complete lookup can establish a mismatch or absence. A restricted lookup
leaves the pin indeterminate.

## The apiVersion collision

Two kinds are named `Statement`, one in `context.chthonios.org/v1` and one in `rdf.chthonios.org/v1`. A bare `Statement` is ambiguous, and the service refuses it:

```text
GET /iac/namespaces/acme/statements
"Ambiguous unspecified apiVersion found for Statement, candidates are [[rdf.chthonios.org/v1, context.chthonios.org/v1]]."
```

The same applies to every kind name that several vocabularies define. These are common in the reference set:

| Kind | API groups |
|---|---|
| `Statement` | `context`, `rdf` |
| `Resource` | `iac` (built in), `rdfs`, `dcat` |
| `Role` | `rbac` (built in), `org`, `prov`, `dcat` |
| `Class` | `rdfs`, `owl` |
| `Agent` | `dcterms`, `foaf`, `prov`, `vcard` |
| `Organization` | `foaf`, `org`, `prov`, `vcard` |
| `Person` | `foaf`, `prov` |
| `Collection` | `bibo`, `dcmitype`, `prov`, `skos` |
| `Location` | `dcterms`, `prov`, `vcard` |
| `Document`, `Dataset`, `Email`, `Group`, `Image`, `Label`, `Series`, `Standard`, `Text` | two each |

The `.chthonios.org/v1` suffix is left out of the API groups above. So:
- **Always write `apiVersion`** in resources and in every reference.
- **Always pass `?apiVersion=`** when you list, get or delete by kind, for example `/iac/namespaces/acme/Statement?apiVersion=context.chthonios.org/v1`. The plural and prefixed aliases (`statements`, `foaf-persons`) don't resolve the ambiguity.
- **Name the API group in role rules.** RBAC rules match `apiGroup/resource`, so `apiGroups: ["context.chthonios.org"], resources: ["Statement"]` grants the context kind only. A wildcard `apiGroups: ["*"]` with `resources: ["Statement"]` covers both.

# Access

| What | How |
|---|---|
| A namespace's documents | `GET /iac/documents/<ns>/index.md`, `GET /iac/documents/<ns>/index.ttl` |
| A term | `GET /iac/namespaces/foaf/Class/Person?apiVersion=owl.chthonios.org/v1` |
| A namespace's terms of one kind | `GET /iac/namespaces/foaf/ObjectProperty?apiVersion=owl.chthonios.org/v1` |
| A vocabulary's kinds | `GET /iac/kinds/CustomResourceDefinition?apiVersion=iac.chthonios.org%2Fv1&w=name like foaf-chthonios-org-v1%` |
| Statements in a namespace | `GET /iac/namespaces/foaf/Statement?apiVersion=context.chthonios.org/v1` |
| Statements about a subject, anywhere | `GET /iac/kinds/Statement?apiVersion=context.chthonios.org/v1&w=subject = owl.chthonios.org/v1/foaf/Class/Person` |
| Statements using a predicate, anywhere | `GET /iac/kinds/Statement?apiVersion=context.chthonios.org/v1&w=predicate = owl.chthonios.org/v1/org/ObjectProperty/headOf` |

The index columns hold references as `[apiVersion/]namespace/kind/name`, and literals as their value, cut to 512 characters.

Namespaces are the unit of distribution and control. A team can own a namespace and bind roles in it, and its statements can reference the shared vocabularies and other teams' namespaces.

# How to: model your own knowledge

This example creates a namespace `acme` with an organisation, its head, a fact linking them, a source for that fact, and a role that can read the namespace's statements. It uses FOAF, ORG, DCMI Terms and the context `Statement`. Apply it with `POST /iac/resources` (`Content-Type: application/yaml`).

The name `acme` keeps the example short. A corpus that's meant to be found should follow the naming in [Corpus namespaces](#corpus-namespaces), for example `context-acme`.

```yaml
---
apiVersion: iac.chthonios.org/v1
kind: Namespace
metadata:
  name: acme
---
# An instance of a reference kind: org:FormalOrganization, described with foaf and dcterms properties
apiVersion: org.chthonios.org/v1
kind: FormalOrganization
metadata:
  name: acme
  namespace: acme
spec:
  foaf:
    name: Acme Ltd
  dcterms:
    description: { value: A fictional widget maker, language: en }
---
# A foaf:Person. org:headOf has domain foaf:Agent and range org:Organization, so the schema checks both ends
apiVersion: foaf.chthonios.org/v1
kind: Person
metadata:
  name: alice
  namespace: acme
spec:
  foaf:
    name: Alice Example
  org:
    headOf: { namespace: acme, apiVersion: org.chthonios.org/v1, kind: FormalOrganization, name: acme }
---
# The same fact as an edge: a bounded Statement whose predicate is the org:headOf term itself
apiVersion: context.chthonios.org/v1
kind: Statement
metadata:
  name: alice-org-headOf-acme
  namespace: acme
spec:
  subject:   { namespace: acme, apiVersion: foaf.chthonios.org/v1, kind: Person, name: alice }
  predicate: { namespace: org, apiVersion: owl.chthonios.org/v1, kind: ObjectProperty, name: headOf }
  object:    { namespace: acme, apiVersion: org.chthonios.org/v1, kind: FormalOrganization, name: acme }
---
# A statement about that statement: where the fact came from
apiVersion: context.chthonios.org/v1
kind: Statement
metadata:
  name: alice-org-headOf-acme-dcterms-source
  namespace: acme
spec:
  subject:   { namespace: acme, apiVersion: context.chthonios.org/v1, kind: Statement, name: alice-org-headOf-acme }
  predicate: { namespace: dcterms, apiVersion: rdf.chthonios.org/v1, kind: Property, name: source }
  object:    { value: Companies House filing 2026, language: en }
---
# Read access to acme's statements only: the API group keeps it off rdf:Statement
apiVersion: rbac.chthonios.org/v1
kind: Role
metadata:
  name: acme-statement-reader
  namespace: acme
spec:
  rules:
    - apiGroups: ["context.chthonios.org"]
      resources: ["Statement"]
      verbs: ["get", "list"]
```

Then query it:

```text
GET /iac/namespaces/acme/Statement?apiVersion=context.chthonios.org/v1
GET /iac/kinds/Statement?apiVersion=context.chthonios.org/v1&w=predicate = owl.chthonios.org/v1/org/ObjectProperty/headOf
GET /iac/kinds/Statement?apiVersion=context.chthonios.org/v1&w=subject = context.chthonios.org/v1/acme/Statement/alice-org-headOf-acme
```

The schemas reject mistakes. For example, `org.headOf` pointing at a `Person` fails, because the range of `headOf` is `org:Organization`.

To find the right term, start from the table above. Read the namespace's `index.md`, then list its terms by kind, or read their `rdfs.comment` and `rdfs.domain`/`range` on the term resource. To add a new type of your own, define it in your own namespace as a subclass of a reference class (`rdfs.subClassOf` pointing at, say, `foaf:Agent`). A resource can only be a kind that has been generated as a CRD, so until yours has one, use the nearest reference kind and add your class to `spec.rdf.type`.

# Citations

[1] [RDF 1.2 Concepts and Abstract Syntax](https://www.w3.org/TR/rdf12-concepts/)
[2] [The RDF Concepts Vocabulary (RDF)](http://www.w3.org/1999/02/22-rdf-syntax-ns#)

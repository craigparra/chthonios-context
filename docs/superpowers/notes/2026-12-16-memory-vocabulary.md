# Memory vocabulary — questions for the ontology

Phase 3.3a · 16 December 2026 · Working notes

Define the vocabulary in Chthonios Context before implementing the agent-server client. A human reviewer, an organisation and a software agent should be able to use the same vocabulary. No agent appointment or model execution is required to describe a recollection.

## Agreed vocabulary boundaries

| Domain | Owns |
| --- | --- |
| Memory | Recollections, their significance, interpretations and retention |
| Commitment | Obligations, acceptance, delegation, discharge and disposition |
| Agent | Operating definitions, appointments and execution |

Only the memory vocabulary is in scope for this increment. A prospective recollection can refer to an obligation just as a semantic recollection can refer to a Statement. Its creation, correction or archival leaves the obligation unchanged. Use existing resource references so the vocabulary can be installed independently of future commitment and agent kinds. The precise API names for those domains remain open.

## One acceptance, several perspectives

The Secretariat accepts a duty to review the architect’s plan against the Ledger finding. A rule records that acceptance in its memory. Later, the Secretariat interprets the review as covering every use of the alias. The Orders overseer challenges that interpretation because the mandate covers Orders alone.

The graph must let an authorised reader answer these questions.

- What duty was accepted, by whom and under which mandate revision?
- Which recollections concern that same acceptance? Who formed each one, when and by what process? Whose memory contains it?
- Which interpretation did the overseer challenge? What evidence supported either view?
- Which mapping revision informed the analyst? If the current mapping is revision 8, can a reviewer still find the verified evidence from revision 7?
- When several recollections cite the same preserved evidence, how many distinct sources support the finding?

## Candidate mapping from the live service

| Meaning | Proposed representation |
| --- | --- |
| The enduring record | `memory:Recollection`, a subclass of `prov:Entity` |
| Formation | `prov:wasGeneratedBy` links to a `prov:Activity` when the rule run or review has its own record. `prov:generatedAtTime` dates formation. |
| Responsibility | `prov:wasAttributedTo` identifies a responsible agent. `prov:wasAssociatedWith` relates an activity to a participant. Keep graph ownership distinct from attribution. |
| What is recalled | A reference to the original occurrence or resource, including independent evidence of the exact revision. A bare resource reference cannot pin a revision. |
| Memory graph | Retain the existing named graph convention. Statements identify the graph in `spec.context`. |
| Uses of memory | A SKOS concept scheme for working, episodic, semantic, procedural and prospective uses, allowing more than one classification. |

An automated entry in the Secretariat’s graph must not attribute a judgement to the Secretariat. Corrections preserve the original view and its evidence. A recollection does not confer a duty, permission or right to access the evidence.

**Agreed interpretation model.** A recollection can link to zero or more claims in its authorised graph. Give each independently contestable interpretation a `context.chthonios.org/v1` Statement and its own curation status. The live eval contract allows Evidence to support or refute a Statement or other Evidence. Direct a challenge at the particular claim. Preserve the record of who held that view even when the claim is subsequently refuted.

## Delivery boundary

Follow the [pack pipeline](../../../README.md#pipeline) and the [eval precedent](../specs/2026-12-04-eval-design.md). The vocabulary supplies terms, schemes, typed references, schemas, documented examples and queries. The proposed namespace is `memory` and the proposed API version is `memory.chthonios.org/v1`. Adding a vocabulary requires regeneration across the pack because each generated kind declares its supported property groups.

Keep runtime policy, asynchronous formation, access enforcement, archive operations and recovery in their respective services. The adjacent agent server’s `docs/architecture.md` follows the same example through those services.

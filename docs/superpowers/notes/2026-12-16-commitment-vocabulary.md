# Commitment vocabulary — brief for a separate design session

16 December 2026 · Parallel to Phase 3.3b · Open for design

Begin with the general question **who owes what, to whom, under which authority, and from when until what disposition?** A person, organisation or agent can be responsible. A two-day analytical assignment and seven years of subsequent evidence custody have different lifetimes.

Read the adjacent agent server’s [governance decisions and shared contract](../../../../chthonios-context-agents-server/docs/commitments-and-custody.md) first. The [Monday example](../../../../chthonios-context-agents-server/docs/commitments-and-custody.md#the-missed-monday-notification) and [comparison scenarios](../../../../chthonios-context-agents-server/docs/commitments-and-custody.md#how-to-compare-the-designs) are shared with the formation work. Links between repositories assume adjacent checkouts.

## Agreed boundaries

- Policy defines requirements. Mandate establishes authority. A commitment records what is owed. A [recollection](../../../memory/index.md) can refer to an acceptance. An assessor can find that an existing recollection satisfies a requirement without changing its authorship or creating another memory.
- An authorised standing acceptance can cover a category within a mandate. Responsibility attaches when the conditions hold, even if every notification is lost. Keep historical coverage separate from present permission to act. When coverage cannot be established, the originating authority remains accountable for resolving the exception.
- A designated custodian can outlive the contributor’s appointment. One standing undertaking can cover many items. Keep lightweight evidence of inclusion. Allow individual disputes, failed checks, extensions and transfers to acquire their own lifecycle.
- A hard acceptance condition can prevent attachment. An operational shortfall leaves a duty outstanding. Model both cases, including concurrent competition for limited capacity.
- Policy can regulate formation, retention, verification and disposition separately. Keep subsequent recognition and reassessment attributable and time-specific. A policy revision can permit retrospective work. An authorised delegate commissions it within scope and budget.

## Questions for the ontology

1. What identifies an enduring obligation through assignment, acceptance, amendment, transfer, escalation and discharge? Which changes create a successor obligation? How does an overseer reconstruct responsibility at a past instant?
2. Which decisions require independent resources? Which relationships can use named graphs, indexed Statements or annotations? Compare ordinary coverage with an individually managed exception. Avoid requiring a separate mutable workflow for every item.
3. What evidence establishes the governing revision and acceptance conditions when inclusion is recorded late? Can a reviewer distinguish an excluded item from one with missing or inaccessible history?
4. Can existing provenance and [evaluation concepts](../specs/2026-12-04-eval-design.md) express a challengeable determination of satisfaction? Separate an assessment from the authorised action that closes or transfers a duty.
5. Can the same model explain an ordinary non-custodial obligation, such as the Secretariat’s duty to check the eventual plan, without requiring agent execution or a memory graph?

## Handoff

Use Superpowers brainstorming in `chthonios-context`. Compare possible representations with the [memory design](../specs/2026-12-16-memory-vocabulary-design.md) and the [pack conventions](../../../AGENTS.md). Start with the identity and lifetime of the obligation. Namespace, term names, kinds, schemas and the first implementation boundary are open. Bring the design back for approval before planning implementation.

The other session uses controlled facts to exercise formation and reconciliation. Return a mapping to the [shared facts](../../../../chthonios-context-agents-server/docs/commitments-and-custody.md#shared-contract-for-the-two-workstreams), example decisions and any mismatches. Keep the pack independent of the prototype’s fixture types. Runtime listeners, custody operations, agent code and live deployment are outside this design session.

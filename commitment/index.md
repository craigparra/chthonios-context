---
okf_version: "0.3"
type: Reference
title: Who owed the duty?
description: Trace a duty through a transfer and distinguish when responsibility changed from when the evidence entered the record.
tags: [commitment, obligation, responsibility, provenance, vocabulary, chthonios]
status: draft
---

Part of the [chthonios context reference](../context/index.md). The [Turtle vocabulary](index.ttl) defines `commitment` at `https://chthonios.org/ns/commitment#`.

# Who owed the Orders plan check on Friday?

The Secretariat undertook to check the plan. The Programme Office accepted on Wednesday. An authorised transfer on Friday at 10:00 took effect at noon. The recorder entered it the following Monday at 09:00. The duty, its origin and its deadline survived the handover.

Ask for an **effective instant** and a **record cutoff**. Here are three readings of the same open duty, with all times in UTC.

| Effective instant | History recorded through | Who owed performance according to that history? |
| --- | --- | --- |
| Friday 8 January 2027, 12:00 | Monday 11 January, 08:59:59 | Secretariat |
| Friday 8 January 2027, 11:59:59 | Monday 11 January, 09:00 | Secretariat |
| Friday 8 January 2027, 12:00 | Monday 11 January, 09:00 | Programme Office |

Follow `covers` back from the duty to both periods of coverage. Follow `followsDecision` back from the transfer to three effects. Two end one period and start the next. The third discharges a separate duty to arrange placement. Invalidating that discharge alone leaves the handover intact.

## Read the records

Keep definitions in `commitment` and records in authorised data namespaces. All seven kinds are [PROV](../prov/index.md) entities in `commitment.chthonios.org/v1`. The following application profile uses indexed Statements for links and `spec.commitment` for literals and classifications. Each link occurs once unless marked optional (?), repeatable (*) or one or more (+).

| Kind | Links and their targets | Facts to keep |
| --- | --- | --- |
| Requirement | `governedBy` a policy Plan | `triggerRule`, `unitRule`, `applicability`, `performanceMode`, `satisfactionRule`, `consequenceRule` |
| Obligation | `arisesUnder` a Requirement, `triggeredBy` an occurrence, `concerns` subjects (+), `relatedDuty` other Obligations (*). Agent roles are `owedTo` (*), `beneficiary` (*), `governingAuthority` (?) and `overseer` (?) | Original duty key and any `dueAt` deadline. A duty can precede its first undertaking. |
| Commitment | `participant` an Agent, `acceptedByDecision` an acceptance Decision, `underMandate` a Plan, `includesItem` qualifying records (*) | Match `scopeTerms` to the participant’s authorised acceptance. Keep `acceptanceConditions`, `continuationTerms`, `intakeFrom` and any `intakeUntil`. |
| Coverage | `undertaking` a Commitment, `covers` an Obligation, `attachmentBasis` a supporting record, `previousCoverage` an earlier Coverage (?) for this undertaking and duty | One period per `attachmentKey` and `responsibility`. A return starts a fresh period even for the same participant. |
| Determination | `assessor` an Agent, `assesses` a target, `criterion` a Requirement, `examined` evidence (+), `challenges` other Determinations (*) | `question`, `reasoning`, `outcome` and `assessedAt`. Preserve the time being assessed separately. |
| Decision | `actor` an Agent, `authorityBasis` a Plan, `addresses` subjects (+), `reliesOn` Determinations (*) | `decisionType`, `decidedAt` and `authorisedScope`. Verify the mandate at the act. |
| Effect | `affects` a target (?), `followsDecision` a Decision (?), `appliesRule` a Requirement, `supportedBy` facts (+), `revisesEffect` an earlier Effect (?) | `effectType`, `effectiveFrom` and any `effectiveUntil`. Supply a full `targetKey` for an unmaterialised target and check agreement when both forms exist. |

The schemas constrain property groups and reference ranges. Readers check the stricter link counts, target types, identity, authority and timing above. In particular a [SKOS](../skos/index.md) Concept reference must belong to the right scheme in `commitment`.

| Property | Scheme | Members |
| --- | --- | --- |
| `responsibility` | ResponsibilityScheme | accountability, performance |
| `performanceMode` | PerformanceModeScheme | joint, independent, alternative |
| `outcome` | OutcomeScheme | satisfied, unsatisfied, included, excluded, insufficient, disputed |
| `decisionType` | DecisionTypeScheme | assignment, acceptance, transfer, amendment, escalation, disposition, adjudication, commissioning |
| `effectType` | EffectTypeScheme | arise, attach, detach, amend, replace, supplement, breach, cure, discharge, reopen, invalidate |

## Verify identity and evidence

Give each reference its `apiVersion`, namespace where applicable, kind and name. Preserve spelling and compare resource names case-insensitively. Keep indexed keys within 512 characters. Bind each reference separately to its issuer, stable identity and exact revision. Verify against independent evidence. A recreated source can reuse both name and revision.

A duty key combines the trigger occurrence, enduring requirement and distinguishing subjects or scope selected by the original unit rule. Pin the original governing revision separately. A coverage key combines the duty, undertaking, capacity and occurrence that established attachment. Keep these keys and dates when creating dedicated records later. Link to the originating evidence until the target can be addressed directly.

Use a named graph for attributed `context.chthonios.org/v1` Statements. Match `spec.context` to the `iac.chthonios.org/parent-resource` annotation and verify graph ownership. Give each claim a separate `context:status` Statement, initially `context:candidate`. Trace acts through `prov:wasGeneratedBy` to an Activity, its inputs through `prov:used` and authorship through `prov:wasAttributedTo`. Attribution alone establishes no mandate.

## Reconstruct responsibility

1. Check current grants for the reader, purpose, scope and operation. Select history recorded through the cutoff. Keep protected challenges in their authorised graphs and omit restricted links, counts and explanations from public answers. Historical responsibility grants no permission today.
2. Verify qualifying facts against standing terms. Coverage can attach automatically despite a lost notice. Check an indexed Statement or verify the exact item, occurrence, time, rule, acceptance and reservation in a pinned manifest. A proven failed reservation can exclude that item under this undertaking. Missing evidence leaves inclusion unresolved. Later storage exhaustion can prevent performance while coverage continues.
3. Derive effects supported by those facts, including consequences of deadlines. Keep the act, effective instant and history entry distinct. Include interval starts and exclude ends. For explicit intervals use [OWL-Time](../time/index.md) `time:Interval` with `time:hasBeginning` and `time:hasEnd` pointing to instants. Closing intake leaves existing coverage subject to its continuation terms.
4. Apply authorised revisions within their scope. Preserve opposing findings and report unresolved disagreement separately from insufficient evidence. A challenge or evidence score alone changes no duty. Link `eval:Evidence` through `eval:supports` or `eval:refutes` to the specific claim Statement. A reopening from June leaves March intact. An invalidation back to January can change the answer for March.
5. Report the duty, commitments, periods by role, evidence and outstanding gaps. Check the performance rule before inferring discharge. The programme may retain accountability throughout a transfer of performance.

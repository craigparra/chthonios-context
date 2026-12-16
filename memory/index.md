---
okf_version: "0.3"
type: Reference
title: Memory and interpretation
description: How to trace a recollection to its author, source revision and graph, and follow evidence and corrections for each claim.
tags: [memory, provenance, interpretation, evidence, vocabulary, chthonios]
status: draft
---

Part of the [chthonios context reference](../context/index.md). The [Turtle vocabulary](index.ttl) defines `memory` at `https://chthonios.org/ns/memory#`.

# What did the analyst conclude?

An analyst reads revision 7 of a Ledger mapping. She finds that Ledger consumes an order number through an alias. She also predicts that renaming the field will require a Ledger deployment. A compatibility test later shows that the installed build still works. Which part of her analysis did the test overturn?

Each arrow below is a [context Statement](../context/index.md#statements). A and B are themselves Statements, so evidence can address each claim separately.

```text
analyst-entry           ┬─ memory:recalls ─────────► ledger-mapping
                        ├─ memory:interpretation ─► A  indirect-use
                        └─ memory:interpretation ─► B  deployment-required

mapping-evidence        ── eval:supports ─────────► A
compatibility-evidence  ── eval:refutes ──────────► B
B                       ── dcterms:isReplacedBy ─► C  deployment-unnecessary
correction-entry        ── memory:interpretation ─► C
```

The test refutes B. A still has the mapping as support. C records the narrower conclusion that the tested rename needs no deployment while the alias remains in place. Keep B with its original attribution, time, evidence and status history so a reader can reconstruct the prediction.

# Who remembered what?

A `Recollection` in `memory.chthonios.org/v1` is a [PROV](../prov/index.md) Entity recording one act of retention. Store it in an authorised data namespace. The `memory` namespace holds the definitions.

The **graph owner** is the participant whose history the graph records. The **author** is responsible for the entry. The **source** is the occurrence or material recalled. For example, a service can record the Secretariat's acceptance of a duty in the Secretariat's graph. The service authored that entry. The acceptance already happened and the entry can have zero interpretations.

The following application profile adds checks beyond the kind schema. Before relying on an entry, resolve its references and check these fields in `spec`.

| Field | What to check |
|---|---|
| `memory.inGraph` | One named `prov:Entity` graph. Verify ownership independently. |
| `prov.wasAttributedTo` | One accountable `prov:Agent` or supported subtype, such as a person, organisation or software agent. |
| `prov.generatedAtTime` | One date-time for formation of the recollection. The source may be older. |
| `prov.wasGeneratedBy` | The formation activity, required for policy capture. Follow its `prov.used` to the versioned `prov:Plan` for the rule. |
| `memory.memoryType` | One or more [SKOS](../skos/index.md) concepts belonging to [MemoryTypeScheme](../../namespaces/memory/ConceptScheme/MemoryTypeScheme?apiVersion=skos.chthonios.org%2Fv1). |
| `memory.sourceContext` | The stable identifier of the issuing server context, independent of its URL. |
| `memory.sourceRevision` | The exact revision as text. For an occurrence, use the revision of its independent record. |
| `memory.sourceIdentity` | The stable resource or occurrence identifier when available. Require independent proof of identity if a name and revision can be reused. |
| `dcterms.description` | Optional circumstances or significance. Give each disputable conclusion its own Statement. |

The five uses can overlap. A policy entry can be both `episodic` (what happened) and `prospective` (what remains to be done). Use `working` to resume an unfinished step, `semantic` to preserve knowledge and `procedural` to retain a method. Remembering a responsibility neither creates nor discharges it.

# Following the links

Write each relationship once as a `context.chthonios.org/v1` Statement with the recollection as subject. Its predicate is an `owl.chthonios.org/v1` ObjectProperty in `memory`. Set both `spec.context` and the `iac.chthonios.org/parent-resource` annotation to the graph identified by `memory.inGraph`. Check the graph and parent on claims and status Statements too.

| Predicate | Object |
|---|---|
| `memory:recalls` | Exactly one original source. Combine this reference with the source fields on the recollection. |
| `memory:interpretation` | One claim per link, in the same graph. A recollection can have any number of claims. |
| `memory:respondsTo` | An earlier recollection that prompted a response. The response can agree, disagree or do neither. |
| `memory:challenges` | The precise claim in dispute. Keep the challenge and reason in the respondent's authorised graph. |
| `memory:preservedAs` | An optional verified snapshot or extract. Keep the original `memory:recalls` link. |

Include `apiVersion`, namespace where applicable, kind and name in references. Keep revision details on the recollection. Compare resource names ignoring case and preserve their spelling for display. Confirm that interpretations and challenge targets resolve to `context.chthonios.org/v1` Statements. An `rdf.chthonios.org/v1` Statement describes a triple and cannot serve as a claim here.

Give each claim and relationship a separate [curation status](../context/index.md#curation-status), initially `context:candidate`. Report disputed interpretations with their author and status. Only `eval:Evidence` supplies the support or refutation shown above. A private challenge leaves the target's graph, status and score unchanged. A refutation alone cannot change a human decision. An authorised correction gives the new claim a distinct name and links the earlier claim to it.

# What can a reader verify?

Check access to the graph, link and target before following or disclosing a reference. A query filter grants no access. Keep a private response visible only to its authorised readers.

Follow `prov.used` on the formation activity for attested inputs. Where available, follow `dcterms.references` to a protected, versioned record distinguishing material offered, delivered and cited. Later evidence can change how a reader assesses the claim. It cannot establish what the author saw. Report unknown inputs when the historical record is missing.

For preserved evidence, verify an independent record binding the issuing context, original reference, identity and revision to the retained reference, provenance and SHA-256 of the retained bytes. Check whether the record covers a full copy or only a specified byte range. A digest alone establishes no source identity. Count two recollections sharing that revision as one source at one revision. Reject conflicting identity or bytes. If revision 7 is unavailable and its copy cannot be verified, report the gap. Revision 8 cannot fill it.

# Agent identity resources for the first appointment test

This is a proposed mapping for the agent server. The first test uses existing kinds and keeps appointment policy in a test service. These examples are local design fixtures, outside the installer’s load sequence.

## Reuse the existing vocabulary

| Logical record | API version and kind | Meaning in the example |
|---|---|---|
| Class | `dcterms.chthonios.org/v1` · `AgentClass` | Stable identity of the order change coordinator class |
| Class revision | `prov.chthonios.org/v1` · `Plan` | An exact operating definition that requires a particular persona version |
| Persona version | `kit.chthonios.org/v1` · `Version` | Follow `dcterms.isVersionOf` and verify that the target is a `kit.chthonios.org/v1` · `PersonaProfile` |
| Instance | `prov.chthonios.org/v1` · `SoftwareAgent` | The appointed participant, independent of worker and model |
| Memory graph | `prov.chthonios.org/v1` · `Entity` | A graph for one owner. Its Statements use the graph reference as their context. |

## One class, one appointment, two graphs

The names below are illustrative. Replace the sample version with a verified persona version. The `orders` namespace is an example scope. Its name alone cannot establish the server context or confer access.

```yaml
apiVersion: dcterms.chthonios.org/v1
kind: AgentClass
metadata: {namespace: orders, name: coordinator}
spec:
  dcterms:
    title: {value: Order change coordinator, language: en}
---
apiVersion: prov.chthonios.org/v1
kind: Plan
metadata: {namespace: orders, name: coordinator-r1}
spec:
  dcterms:
    isVersionOf: {apiVersion: dcterms.chthonios.org/v1, namespace: orders, kind: AgentClass, name: coordinator}
    requires: {apiVersion: kit.chthonios.org/v1, namespace: context-kit, kind: Version, name: coordinator-0123456789ab}
---
apiVersion: prov.chthonios.org/v1
kind: SoftwareAgent
metadata: {namespace: orders, name: coordinator-a1}
spec:
  rdf:
    type: {apiVersion: dcterms.chthonios.org/v1, namespace: orders, kind: AgentClass, name: coordinator}
---
apiVersion: prov.chthonios.org/v1
kind: Entity
metadata: {namespace: orders, name: class-memory-coordinator}
spec:
  dcterms:
    subject: {apiVersion: dcterms.chthonios.org/v1, namespace: orders, kind: AgentClass, name: coordinator}
---
apiVersion: prov.chthonios.org/v1
kind: Entity
metadata: {namespace: orders, name: instance-memory-coordinator-a1}
spec:
  dcterms:
    subject: {apiVersion: prov.chthonios.org/v1, namespace: orders, kind: SoftwareAgent, name: coordinator-a1}
```

## What the references leave open

The class and instance are the subjects of their respective graphs. That relationship does not grant access or enforce exclusive ownership. The agent server must verify an explicit owner binding. A persona version and a plan alone cannot appoint an agent.

| Proposed record | Information to preserve |
|---|---|
| Appointment | Server context, request identity, standing or temporary lifetime, class revision, participant, instance graph, appointer, authorising decision and overseer |
| Principal binding | Participant, authenticated principal, effective period and authorising decision. Exclude secrets. |
| Lifecycle decision | Participant, actor, decision, reason and effective order. Retain earlier decisions when suspending, reinstating or retiring. |

Before introducing new kinds, verify the service’s support for conditional creation, immutable decision history and independent graph access. Two concurrent appointments for a standing class must share a single lifetime slot, even after retirement. This condition spans resources and workers, so schema validation alone cannot establish it.

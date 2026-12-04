# Automated evidence and cogency scoring (`eval`): design

## Problem

The corpus-to-statements skill gates every Statement on an ontologist's accept, reject, change or defer. That is slow, and for most decisions (is Alice a person? does this predicate fit?) a frontier LLM is a broad and accurate judge. We want the LLM to produce evidence, a deterministic method on the server side to turn evidence into a score, and the ontologist to be asked only where the evidence runs out on a Statement that matters.

The score is **cogency**: how well justified a Statement is (rational, justified belief), not a claim that it is true. It is advice attached to the Statement, and Statements can be selected by it.

## Principles

1. **Kinds before relations.** Every entity starts as `owl:Thing`. Its types are `rdf:type` Statements that compete and are scored like any other claim. Predicates are chosen against settled types.
2. **The LLM produces evidence, never scores.** Evidence is small and atomic ("Alice is mentioned as an employee in §3"), each with a basis and a source.
3. **Scores are deterministic.** The same evidence and the same method version always give the same score. The method is site-specific and recorded on every Assessment.
4. **Humans are evidence.** The ontologist's yes or no is evidence with basis `human`, the strongest basis. Their standing role is policy (heuristics, competition between classes), calibration and audit.
5. **Never overrule a person.** Automation moves a Statement's status only among `candidate` and the eval gates. It never changes `draft`, `accepted` or `published`.

## Vocabulary: namespace `eval`, API group `eval.chthonios.org/v1`, IRI `https://chthonios.org/ns/eval#`

Defined in `eval/index.ttl` and generated through the normal pipeline, except the gate concepts (hand-written in `eval/gates.yaml`, because they are `skos:broader` the hand-written `context` statuses).

| Term | Type | Meaning |
|---|---|---|
| `eval:Evidence` | Class ⊑ `prov:Entity` | One atomic piece of evidence. `rdfs:comment` holds the short claim. |
| `eval:basedOn` | ObjectProperty → `skos:Concept` | Where the evidence comes from: a concept in `eval:BasisScheme` |
| `eval:quote` | DatatypeProperty, `xsd:string` | A verbatim passage, when there is one |
| `eval:strength` | DatatypeProperty, `xsd:decimal` in [0, 1] | How directly the evidence bears on its target (default 1) |
| `eval:sourceKey` | DatatypeProperty, `xsd:string` | Independence group, when `dcterms:source` doesn't identify it |
| `eval:cites` | ObjectProperty → `eval:Heuristic` | The heuristic applied, for basis `heuristic-basis` |
| `eval:supports`, `eval:refutes` | ObjectProperty, domain `eval:Evidence` | Evidence for or against a Statement or another Evidence (chains) |
| `eval:Assessment` | Class ⊑ `prov:Entity` | The current score of one Statement, named `<statement>-assessment` |
| `eval:assesses` | ObjectProperty | The Statement assessed |
| `eval:score`, `eval:fidelity`, `eval:veracity`, `eval:margin` | DatatypeProperty, `xsd:decimal` | All bases; text bases (corpus, heuristic, human); world bases (model, web, human); lead over the best competing type |
| `eval:supportSources`, `eval:refuteSources`, `eval:depth`, `eval:dependents` | DatatypeProperty, `xsd:integer` | Distinct supporting and refuting sources, deepest chain used, Statements depending on the subject's typing |
| `eval:gate` | ObjectProperty → `skos:Concept` | The gate the method chose |
| `eval:computedBy` | ObjectProperty → `eval:Method` | The method and version that produced it |
| `eval:Method` | Class ⊑ `prov:Plan` | A scoring method: `eval:version`, `eval:parameters` (JSON) |
| `eval:Heuristic` | Class ⊑ `prov:Plan` | A modelling rule, written once by the ontologist |
| `eval:appliesTo`, `eval:prefers`, `eval:over` | ObjectProperty → `owl:Class` | Where a heuristic applies, and the type it prefers over another |
| `eval:unless` | ObjectProperty → `eval:Heuristic` | An exception: when that heuristic is also cited, this one doesn't count |
| `eval:priority` | `xsd:integer`; `eval:weight` `xsd:decimal`; `eval:heuristicMode` → `eval:ModeScheme` (`advisory`, `constraint`) | |
| `eval:competesWith` | SymmetricProperty, `owl:Class` ↔ `owl:Class` | Two classes compete as a modelling choice, though they aren't disjoint (`vcard:Individual` and `foaf:Person`) |
| `eval:BasisScheme` | `corpus-verbatim`, `corpus-inferred`, `heuristic-basis`, `model`, `web`, `human` | |
| Gates (`eval/gates.yaml`) | `eval:auto-accepted` ⊑ `context:accepted`, `eval:escalated` ⊑ `context:draft`, `eval:insufficient` ⊑ `context:candidate` | |

Links are Statements in the target's namespace and graph: `<evidence> eval:supports <statement>`. Evidence and Assessments are resources whose `spec` describes them fully (they are process resources, not corpus claims).

## Method (default, version 1.2.0)

1.2.0 carries credibility per source: web pages that confirm model evidence count as their own sources, and a claim's strength bounds it however well it's confirmed. Before, sources reaching a Statement through model evidence collapsed into the one model source, so the score depended on how evidence was linked (found by the `writers` corpus, s02).

1.1.0 adds type entailment (a type scores at least as high as any subclass type of the same subject) and counts subclass types as a type's dependents. Found by the `writers` test corpus: writers auto-accepted as `writers:FantasyWriter` (⊑ `foaf:Person`) scored 0.74 as people.

For a node N (the target Statement, or an Evidence in a chain):

- Each evidence e has a `base(basis)`. For basis `heuristic-basis`, it is the heuristic's weight. Default bases: corpus-verbatim 0.9, corpus-inferred 0.6, heuristic-basis 0.5, model 0.4, web 0.6, human 0.95.
- Its **source**: `eval:sourceKey`, else `dcterms:source`, else `model` for the model basis, else the heuristic, else the evidence's own name.
- Its credibility is **carried per source**: `c(e)[source(e)] = base(e)`, and for every source g that supports e, `c(e)[g] = S(e)[g]` (the best of the two when they coincide). Every value is then scaled by `strength(e) × (1 − R(e))`. With no links to e, `c(e) = {source(e): base × strength}`.
- `S(N)[g]` and `R(N)[g]`: the best value each source g reaches N with, over the evidence about N. `S(N)` and `R(N)` combine the sources with noisy-OR: `1 − Π(1 − S(N)[g])`. A source reaching N by several paths counts once, so linking evidence directly or through other evidence gives the same score. With one path per source this equals `(base + (1 − base) × S(e)) × (1 − R(e)) × strength`.
- `score(T) = S(T) × (1 − R(T))`. Fidelity and veracity are the same formula over their subsets of bases.
- Chains are followed to depth 5, with a cycle guard. Depth multiplies naturally, since `cred` ≤ `p`.
- **Heuristics:** evidence citing a heuristic whose `eval:unless` heuristic is also cited for the same node is dropped. A refuting evidence citing a `constraint` heuristic is a veto: the score is 0.
- **Competition:** for `s rdf:type C`, the competitors are the other `rdf:type` Statements of `s` whose class is linked to C by `owl:disjointWith` or `eval:competesWith`. `margin = score − max(competitor scores)`, or the score itself when there are none.
- **Gate:** `auto-accepted` if score ≥ 0.85 and margin ≥ 0.2. Otherwise `escalated` if score ≥ 0.5 and dependents ≥ 3. Otherwise `insufficient`.

Parameters live in the Method resource, which the service publishes at start-up as `eval/<method-name>`.

## Runtime

```
writer ──create/update/delete Statement──▶ chthonios
                                            │ sync advice (Groovy, Statement CRD, before create/update):
                                            │   eval link? check subject is Evidence and object is Statement|Evidence, else reject
                                            ▼
                                      event topic (JMS)
                                            │ Route resource eval/evidence-events (master: one consumer in the cluster)
                                            │   kind == Statement, predicate eval:supports|refutes → durable queue
                                            ▼
                               POST {{chthonios.eval.uri}}/events
                                            │ Python service (docker network only): normalise, find the target,
                                            │   debounce per target, rescore from stored state
                                            ▼
                     apply Assessment(s) and the gate status Statement back to chthonios
```

- **One copy of each event:** the topic consumer is pinned to `concurrentConsumers=1&maxConcurrentConsumers=1`, like chthonios's own topic URI. Unpinned, the JMS default ran about 160 consumers, each a separate topic subscription, and every event (including the service's own Assessment writes) was copied that many times. Filters have one condition each, and the queue isn't transacted.
- **Writes only:** chthonios publishes events for reads (`list`, `get`) too. The Route forwards only `create`, `update`, `patch` and `delete`, and the service ignores any other verb: the service lists links while rescoring, so reacting to reads looped.
- **No loops:** the Route passes only `eval:supports` and `eval:refutes`. The service writes Assessments (not Statements) and `context:status` Statements.
- **At-least-once, unordered delivery is harmless:** an event only means "rescore this target", and rescoring reads stored state.
- **Repair:** `POST /rescore?namespace=…` rescores every Statement with evidence.
- **Competing types are rescored together**, since one's score changes the others' margins.
- **Queries:** a `ResourceIndexPolicy` for `eval.chthonios.org/v1` `Assessment` indexes `assesses` (s0), `gate` (s1), `score` (f0), `fidelity` (f1), `veracity` (f2), `margin` (f3), `supportSources` (i0), `refuteSources` (i1), `depth` (i2), `dependents` (i3). So `w=score > 0.8` selects them.
- **Site-specific:** the Route's target (`{{chthonios.eval.uri:http://localhost:8000}}`) and the service image and parameters differ per site. Nothing in the vocabulary does.

## Not in scope

- Writing the score as an annotation on the target Statement (an update would race with corpus re-applies; the Assessment's index gives the query).
- The service running heuristics itself. Agents apply heuristics and cite them; the service weighs and resolves them.
- MCP tools for evidence (a later addition).

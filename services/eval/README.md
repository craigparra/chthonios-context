# chthonios eval service

Scores the evidence for chthonios context Statements and records the result. Agents (an LLM, a person) write `eval:Evidence` and `eval:supports` / `eval:refutes` links. This service turns them into an `eval:Assessment` per Statement and a gate as its `context:status`. It's deterministic: no model, and no outbound calls except to chthonios. The vocabulary is described in [`eval/index.md`](../../eval/index.md), the design in [`docs/superpowers/specs/2026-12-04-eval-design.md`](../../docs/superpowers/specs/2026-12-04-eval-design.md).

## How events reach it

```
Statement write ─▶ chthonios ─ advice (Statement CRD): an eval link must run from Evidence to Statement|Evidence
                      │
                 event topic ─▶ Route eval/evidence-topic (one consumer) ─▶ the eval queue ─▶ Route eval/evidence-forward
                                                                                 │ (not transacted)
                                                                 POST $EVAL_URI/events ─▶ this service

POST .../Statement/<name>/similar|rescore ─▶ advice (Statement CRD) ─▶ direct:eval-statement-verbs
                                                                 POST $EVAL_URI/verbs ─▶ this service ─▶ the reply
```

The Route is a template, [`deploy/eval/routes.yaml.tmpl`](../../deploy/eval/routes.yaml.tmpl), rendered for each deployment by `deploy/eval/render.sh` with `standalone.env` (the in-process topic and queue of the standalone image) or `full.env` (a leader-elected JMS topic consumer and a JMS queue). See [`deploy/README.md`](../../deploy/README.md).

The topic consumer is pinned to one consumer (in `full.env`, `concurrentConsumers=1&maxConcurrentConsumers=1`): the JMS component's default runs many, and each consumer of a topic is a separate subscription that receives its own copy of every event. Only writes are forwarded (chthonios also publishes events for `list` and `get`, and the service's own reads would loop); the service ignores other verbs too. The queue isn't transacted, so a failing service can't start a redelivery storm; a missed event is repaired by the `rescore` verb.

`/events` replies at once. The target is queued, a burst of events about one target is merged (`EVAL_DEBOUNCE_SECONDS`), and the rescore reads what's stored. So repeated, out-of-order or missed events are harmless; the `rescore` verb repairs anything missed.

## Endpoints

| | |
|---|---|
| `POST /events` | A resource event (the Statement, or a wrapper holding it, as JSON). Anything but an `eval:supports`/`eval:refutes` link is ignored. Returns `{"targets": n}` |
| `POST /verbs` | The Statement kind's extended verbs, from the Route: `x-chth-iac-event-verb` is `similar` or `rescore`, with the Statement in `x-chth-iac-event-namespace` and `x-chth-iac-event-name`. Replies as `GET /similar` or `POST /rescore` do; 400 for another verb or no namespace. Agents call the verbs on chthonios (`POST /namespaces/<ns>/Statement/<name>/similar?apiVersion=context.chthonios.org/v1`), never this service |
| `POST /rescore?namespace=<ns>` | Rescores every Statement with evidence in the namespace. Returns `{"namespace", "rescored"}` |
| `GET /similar?namespace=<ns>&statement=<name>` | Existing evidence that may bear on the Statement: `same-claim` (the same triple elsewhere), `same-entity` (through `owl:sameAs` or `skos:exactMatch`), `pattern` (the same predicate and object on an auto-accepted Statement; text bases only, at strength 0.4). Each with its statement, evidence, link kind, basis, comment, source key and suggested strength. Read-only: the agent decides what to link |
| `GET /health` | `{"status": "ok", "method": "default 1.3.0", "pending": n}` |

## What a rescore writes

For the target Statement, and for each Statement competing with it (another `rdf:type` of the same subject, in a class that is `owl:disjointWith` it or `eval:competesWith` it):

- `eval.chthonios.org/v1` `Assessment` `<statement>-assessment`: `score`, `fidelity`, `veracity`, `margin`, `supportSources`, `refuteSources`, `depth`, `dependents`, `gate`, `computedBy`, `prov.generatedAtTime`.
- `<statement>-status`, a `context:status` Statement whose object is the gate (`eval:auto-accepted`, `eval:escalated`, `eval:insufficient`), in the Statement's graph. Only when the current status is missing, `context:candidate` or another eval gate: a status a person set (`draft`, `accepted`, `published`) is never changed.

When the target no longer exists, its Assessment is deleted. Only link events trigger a rescore: after re-applying a corpus (its `-status` Statements reset the gates to `context:candidate`) or deleting an Evidence resource without its links, call the `rescore` verb. At start-up the service publishes its method as `eval/<method>` (`eval:Method`, with its version and parameters as JSON).

## The method (default 1.3.0)

| | |
|---|---|
| Base | corpus-verbatim 0.9, corpus-inferred 0.6, heuristic-basis 0.5 (or the heuristic's weight), model 0.4, web 0.6, authenticated 0.75, human 0.95 |
| Credibility | Carried per source. A piece of evidence passes on its own source at its base, and every source that supports it (to depth 5) at that source's value; all scaled by its strength × (1 − its refutation). Confirmation never raises how much a claim bears on its target |
| Support, refutation | Noisy-OR over independent sources (`eval:sourceKey`, else `dcterms:source`; all `model` evidence is one source) of the best value each source reaches the node with, directly or through evidence. A source counts once however it's linked |
| Score | S × (1 − R). Fidelity and veracity use the text bases and the world bases |
| Heuristics | A heuristic's evidence doesn't count when its `unless` heuristic is cited about the same node. Refuting evidence citing a `constraint` heuristic sets the score to 0 |
| Types | A subject's types are scored together. A type scores at least as high as any type of the same subject whose class is a subclass of its class (`rdfs:subClassOf`, transitively, from the class resources); the Assessment's `rdfs:comment` then names the entailing Statement. A type's dependents are the subject's relation Statements and its subclass types |
| Gate | auto-accepted: score ≥ 0.85 and margin ≥ 0.2. escalated: score ≥ 0.5 and dependents ≥ 3. Otherwise insufficient |

## Running it

```zsh
cd services/eval
/opt/homebrew/bin/python3.12 -m venv .venv && .venv/bin/pip install -e '.[test]'
.venv/bin/pytest -q                                              # the tests
cd ../.. && docker compose -f deploy/compose.yml up -d --build  # beside chthonios, with no published port (deploy/README.md)
docker compose -f deploy/compose.yml exec eval python -c "import urllib.request;print(urllib.request.urlopen('http://localhost:8000/health').read().decode())"
```

| Variable | Default | |
|---|---|---|
| `CHTHONIOS_BASE` | `http://localhost:8080/iac`; `http://chthonios:8080/iac` in the deployment | The iac API |
| `EVAL_DEBOUNCE_SECONDS` | `2` | Quiet time before a target is rescored |
| `EVAL_LOG_LEVEL` | `INFO` | |

## Site configuration

Everything site-specific is outside the vocabulary:

- **Where events and verbs go:** `EVAL_URI` in the Route's env file: `http://eval:8000` beside the standalone image, or the Spring property `chthonios.eval.uri` (default `http://localhost:8000`) in the full stack. The service publishes no port outside the deployment.
- **How scores are computed:** this image, or another one that honours the same contract (`POST /events`, Assessments and gates written back). A different method publishes itself under its own name and version, and every Assessment says which method made it.

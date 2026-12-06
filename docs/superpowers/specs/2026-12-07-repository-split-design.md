# Separating the context pack, the eval service, the agents and the benchmark: design

## Intent

This repository mixes intents: the ontologies that get installed into a chthonios server, the agent skills and MCP server that use one, their installation into agent harnesses, the eval service, and test corpora. An agent working here can read the ontology files, the design specs and earlier runs' answers. That makes it impossible to judge what actually matters.

**What we want to measure:** how well the consumer pipeline renders a corpus as **scored Statements** that further agent work can build on, given only what a real consumer has: a chthonios server (with eval beside it) and the installed skills and MCP server. The shape of the ontologies is vetted separately, against a throwaway server.

## The pieces

| # | Piece | What it is | Deployed as |
|---|---|---|---|
| 1 | Context pack | The reference vocabularies (including `eval`'s and `sdlc`'s), the generation pipeline, the served documents and the load sequence | Applied to a chthonios server |
| 2 | Eval service | The scoring service and its server-side wiring: the Route (rendered from a template for each deployment) and the Assessment index policy | An image, run beside chthonios in compose or minikube on the internal network only, never exposed outside it. Needs pack 1's `eval` vocabulary |
| 3 | Agent toolkit | The skills (`corpus-to-statements`, `graph-view`, `neo4j-export`) and the `chthonios` MCP server. They reach the service only through its API or the MCP server | A package for each harness |
| 4 | Harness packaging | Installing 3 into Claude Code, Codex, opencode and others: plugin manifests, MCP registration, instruction files, profiles | Plugins and install docs |
| 5 | Benchmark | Corpora the user understands well, with expected results, and a harness that runs the pipeline on one in a clean workspace and scores the output | Run locally or in CI |

## Approaches considered

| | Approach | Trade-off |
|---|---|---|
| A | Five repositories, one per piece | Hardest isolation and independent releases. But one change often spans three of them (a new `eval` term touches the vocabulary, the service and `eval.md`), which is a lot of ceremony for one developer working locally |
| B | One repository, strictly divided into directories | Atomic changes, least to move. But development sessions still see everything, so isolation depends on the harness and on discipline |
| **C (chosen)** | Three repositories, split on the server/client line, plus the benchmark | Most changes stay in one repository. The client repository has no ontology files, so "service only" is enforced by what isn't there. The benchmark can test any combination of versions. The costs: a change to the evidence format spans two repositories, and the eval service shares a repository with the pack (it's still its own image) |

Chosen by the user as the pragmatic choice.

## The repositories

Names are the user's: they're specific to context graphs, a pluggable set of resources for chthonios.

### `chthonios-context` (server side: pieces 1 and 2), this repository

It keeps:
- every vocabulary folder, `default/`, `context/`, `schema/`
- `tools/` (the pipeline, `apply.py`, `validate.py`, `subset.py`, `views.py`)
- `.http/`, `.bruno/`, and the `docs/` design history

The eval service becomes a deployment of its own inside it:
- **`eval/` stays the vocabulary.** Its index, Turtle and generated files remain part of the pack.
- **`services/eval/` stays the service**: its code, tests and Dockerfile.
- **New `deploy/`** holds the compose file and minikube manifests that run chthonios and the eval service together:
  - The eval service has no published host port.
  - chthonios reaches it by service name on the internal network.
  - A separate development override file may publish `127.0.0.1:8000` for local debugging. It isn't part of the deployment.
- **The eval wiring moves out of the pack's load sequence** into the eval deployment's own apply step: the Route and the Assessment index policy (`default/ResourceIndexPolicy/eval-chthonios-org-v1-Assessment.yaml`). The pack loads and validates without them.
- **The Route is a template.** A deployed resource is fixed, and the Route can't know the architecture it runs in. So `eval/routes.yaml` becomes a template, rendered with `envsubst` (as elsewhere in the user's deployments) for each deployment. The variables are the event topic URI, the queue URI and the eval service's URI. There are two renderings:
  - **standalone (development, benchmark):** the `craigparra/chthonios` standalone image, where the external dependencies are replaced in process (Artemis by an in-memory pub/sub on `camel-disruptor`, and so on), with the eval container running beside it.
  - **full stack:** the broker-backed topic and queue, as today.

  The eval service stays in Python. The rendered Route keeps the event-path safeguards that stopped the earlier flood: one topic consumer, writes only, and only `eval:supports` and `eval:refutes` links.
- **Agents reach eval through Statement verbs, not its port.** chthonios allows extended verbs on a kind. The Statement kind gains two:
  - `similar`: returns existing evidence that may bear on the Statement. This replaces `GET /similar`.
  - `rescore`: rescores the Statement's namespace, or the Statement. This replaces `POST /rescore`.

  The Statement kind's advice routes each verb to the eval service, where it lands as its own verb and is dispatched by it. The logic stays in the eval service, with no second copy. The existing link-check advice stays on the Statement kind as well. Agents call the verbs through chthonios's API, and the MCP server exposes them as tools. On a server without eval, the two verbs fail with a clear error and everything else works.

**The graph views stop borrowing a skill.** `tools/views.py` currently runs `.claude/skills/graph-view/scripts/render.py`. The pack gets its own copy, as `tools/graph_view/render.py`, with a header naming the toolkit version it was copied from. The two copies may drift. The pack's copy only has to render the namespace views.

Removed from this repository: `.claude/skills/`, `mcp/`, `.mcp.json`, `corpora/`, and the agent-facing parts of `AGENTS.md` and `CLAUDE.md` (the skills table, the MCP line). `AGENTS.md` keeps the working rules for building the pack.

### `chthonios-context-agents` (client side: pieces 3 and 4)

It holds:
- `skills/` (the three skills)
- `mcp/` (the MCP server)
- `plugins/` (packaging per harness: piece 4, designed separately)

Its own `AGENTS.md` describes using a server, not building one.

**Service only.** No script reads generated vocabulary YAML. Two scripts need rewriting:
- **`corpus-to-statements/scripts/terms.py`** (search, get, props): today it reads `*/classes.yaml`, `properties.yaml`, `instances.yaml` and `*/CustomResourceDefinitions.yaml` from the pack's root. It's replaced by the MCP server's existing `search_terms`, `get_term`, `kind_properties` and `describe` tools, or becomes a thin CLI over the same API calls for use without MCP.
- **`corpus-to-statements/scripts/check.py`** (offline checks before applying): today it validates against the pack's CRD schemas and generated term files. It gets them from the service instead (`GET /kinds/CustomResourceDefinition`, the value schemas, and the term resources), cached for the run. It keeps working offline from that cache.
- **The working-directory rule is dropped.** The skills' "run from the chthonios-context repository root" requirement goes. They run from any workspace, and take the server from the MCP profile or a `--base` option.

`neo4j-export` and `graph-view` already read from the service. Their tests that use the pack's files (`test_mapping.py`) get small fixtures of their own.

### `chthonios-context-bench` (piece 5)

It holds:
- `corpora/<name>/`: the source material, and the **expected results** a run is scored against. `hunter-s-thompson` and `writers` move here as the first cases. lecho joins later.
- the harness, designed separately

The harness's contract, which this design fixes:
1. **A clean server.** Start chthonios from the `craigparra/chthonios` image (`:unstable` or `:latest`) with the eval service, using the server repository's `deploy/` at a pinned version. Load the context pack at a pinned version.
2. **A clean client.** Install the agent toolkit at a pinned version into the chosen harness.
3. **A clean workspace.** Copy **only** the corpus's source material into an empty temporary directory, and run the harness there. The expected results are never copied.
4. **Read the results back** from the server: the corpus namespace's Statements, their gates and their assessments.
5. **Score them** against the expected results, and record the versions of the pack, toolkit, model, harness and eval method with the score.

Run workspaces and their outputs live outside all three repositories. A run's report can be committed to the benchmark as a dated result.

## Goals

- An agent being measured can reach the ontologies only through the service.
- Each piece can be versioned and installed independently: pack version, eval image, toolkit version.
- The pack loads, validates and serves documents without the eval service or any agent files.
- Eval runs only on the internal network beside chthonios.
- Existing behaviour is unchanged: the same vocabularies, the same skills, the same scores.

## Non-goals

- The benchmark's scoring method and the format of expected results. That's its own design (project 2), and this one only fixes the harness contract above.
- Plugin manifests for each harness. That's its own design (project 3).
- Publishing the repositories to a remote. They're local for now.
- Changing any vocabulary or scoring method. The skill procedure changes only in how it calls `similar` and `rescore`.

## Anti-goals

- A skill or script in the toolkit that silently falls back to local ontology files.
- A benchmark workspace that contains anything but the corpus's source.
- The eval service reachable from outside the deployment, or called by agents other than through chthonios.
- Losing history. Files that move keep their git history in the new repository.

## Decided by the user

- Option C: three repositories, split on the server/client line, plus the benchmark.
- The names `chthonios-context`, `chthonios-context-agents` and `chthonios-context-bench`.
- What's measured is the corpus rendered as scored Statements. The ontologies are vetted separately.
- Eval is an independent deployable, served beside chthonios in compose or minikube, and not exposed outside it.
- Agents reach eval through two extended Statement verbs, `similar` and `rescore`, routed by the Statement kind's advice. The link-check advice stays on the Statement kind.
- The Route is rendered from a template for each deployment, standalone or full stack. The eval service stays in Python, and runs beside the standalone image in development.
- The local server on :8080 isn't permanent. It can be rebuilt at any time, so migrating it needs no special care.
- The existing corpora are smoke tests that should work as benchmarks.
- Test servers come from `craigparra/chthonios:unstable` and `:latest` (standalone, no eval, port 8080 inside the container).

## My calls (correct as needed)

- The eval vocabulary stays in the pack. It's an ontology, and the pack must load it before the service can run.
- The eval service stays in the server repository as its own image, beside the pack, rather than in a fourth repository.
- Skills and harness packaging share the client repository.
- The pack keeps its own copy of the graph-view renderer.
- **The corpora move whole.** Everything in `corpora/<name>/` that isn't `source/` (plans, claims, statements, evidence, assessments, reviews) moves as **provisional expected results**. Project 2 decides their final format. The baseline for "the same scores" is the committed `assessments-*.json`. The untracked `HST.html` and `HST.yaml` are committed before the move, so they travel with it.
- **Versions are local.** Pinned versions are git tags in the local repositories. The benchmark builds the eval image from the server repository's tag (`chthonios/eval:<tag>`). Pushing to a registry comes later.
- History is preserved for moved paths, using `git filter-repo` (or `git subtree split`) into the new repositories.
- `docs/superpowers/` (specs and plans) stays in the server repository as history. New designs go in the repository they concern.

## Left to the builder

- **How the advice for an extended verb reaches eval and returns its reply.** `similar` is request and reply, and `rescore` can be fire-and-forget. Spike this first against the standalone image: it's the one mechanism this design assumes and hasn't seen working.
- How the eval service tells the verbs apart from the link events it already receives (a header or the verb name), and how its HTTP endpoints map onto them.
- The exact compose and minikube layout, the template variables' names, and how `chthonios.eval.uri` is set.
- Where the MCP profile config is documented (`~/.config/chthonios-mcp`).
- The order of the moves, so that each repository passes its own tests after every step.

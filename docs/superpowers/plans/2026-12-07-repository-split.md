# Repository split (pack, eval deployment, agent toolkit, benchmark): implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Split this repository along the design's lines. `chthonios-context` keeps the pack and gains an eval deployment. `chthonios-context-agents` takes the skills and the MCP server, reading only from the service. `chthonios-context-bench` takes the corpora. Agents reach eval only through two extended Statement verbs.

**Architecture:**
- chthonios advice actions with a `uri` make a request-and-reply Camel call (`CustomResourceAdviceController.request`). It passes the headers `x-chth-iac-event-verb`, `-namespace` and `-name`.
- The Statement kind gains the verbs `similar` and `rescore`. Their advice calls `direct:eval-statement-verbs`, a route defined by the eval deployment's templated Route, which forwards to the eval service's new `POST /verbs`.
- Moved paths keep their history through `git filter-repo`.

**Tech Stack:**
- Python 3 (eval service: FastAPI, pytest; pack tools)
- Node 20 (MCP server, `node --test`)
- Groovy, Jena `riot`
- Docker compose, `envsubst`, `git filter-repo`

**Spec:** `docs/superpowers/specs/2026-12-07-repository-split-design.md`

## Global Constraints

- Repositories, siblings under `~/src/github/craigparra/`: `chthonios-context`, `chthonios-context-agents` and `chthonios-context-bench`. All local, nothing pushed.
- Statement verbs `similar` and `rescore`. The advice action uri is `direct:eval-statement-verbs`.
- The eval service endpoint is `POST /verbs`, dispatched on the header `x-chth-iac-event-verb`. It reads the namespace from `x-chth-iac-event-namespace` and the name from `x-chth-iac-event-name`.
- Route template variables: `EVAL_TOPIC_URI`, `EVAL_QUEUE_URI` and `EVAL_URI`.
  - Standalone: `disruptor:PRIVILEGED.TOPIC.SERVICE.IAC.V1.EVENT?multipleConsumers=true`, `seda:EVAL.EVIDENCE.V1` and `http://eval:8000`.
  - Full stack: `master:eval-evidence:jms:topic:PRIVILEGED.TOPIC.SERVICE.IAC.V1.EVENT?concurrentConsumers=1&maxConcurrentConsumers=1`, `jms:queue:EVAL.EVIDENCE.V1` and `{{chthonios.eval.uri:http://localhost:8000}}`.
- The event-path safeguards stay in every rendering: one topic consumer; writes only (`create,update,patch,delete`); only `context.chthonios.org/v1` Statements whose predicate is `eval:supports` or `eval:refutes`; `x-chth-iam*` headers removed.
- The eval service publishes no host port in the deployment. `deploy/compose.dev.yml` alone publishes `127.0.0.1:8000`.
- Test servers come from `craigparra/chthonios:unstable` (port 8080 in the container). Apply kinds with `tools/apply.py --batch 10`.
- No toolkit script reads a pack file (`*/classes.yaml`, `properties.yaml`, `instances.yaml`, `*/CustomResourceDefinitions.yaml`, `context/status.yaml`). The base URL comes from `--base`, then `CHTHONIOS_BASE`, then `http://localhost:8080/iac`.
- Versions are local git tags (`v1.0.0` in each repository). The eval image is `chthonios/eval:<tag>`.

## Review Focus

1. **Calling `similar` or `rescore` on a server with no eval deployment** (no `direct:eval-statement-verbs` route) must give a clear error, not a hang or a 200 with an empty body. Pinned in Task 6, step 4.
2. **A Statement verb called for a namespace with no evidence** must return an empty `similar` list and a `rescored: 0` result, not a 500. Pinned in Task 2 (`test_verbs_empty_namespace`).
3. **The standalone rendering must not re-create the flood.** One evidence link gives one event at the eval service, and the service's own Assessment and status writes give none. Pinned in Task 6, step 3.
4. **A toolkit script run outside any repository**, with no pack files nearby, must work against the server alone. Pinned in Task 9, step 4 (run from an empty temporary directory).
5. **Moved files keep their history.** `git log --follow` on a moved file in the new repository shows commits from before the split. Pinned in Task 8, step 4, and Task 12, step 3.

---

### Task 1: Spike: an extended verb's advice reaches a route and returns its reply

Throwaway: nothing from this task is committed except its findings.

**Files:**
- Create (scratch, outside the repository): `$SCRATCH/spike/crd.yaml`, `route.yaml`

**Interfaces:**
- Produces: the answers to two questions, recorded in the ledger. Is the reply from an `advice: before` or an `advice: after` action the HTTP response of `POST /namespaces/{ns}/{kind}/{name}/{verb}`? And what is the error when the uri's route doesn't exist? Tasks 3 and 6 use the working form.

- [ ] **Step 1:** Run `docker run -d --name spike -p 8181:8080 craigparra/chthonios:unstable`, and wait until `GET http://localhost:8181/iac/kinds/Namespace` returns 200.
- [ ] **Step 2: Apply a toy setup.**
  - A toy kind `Probe` (`spike.example/v1`) with verbs `[create, get, list, delete, ping]` and advice `before`, verbs `[ping]`, one action `uri: direct:spike-ping`.
  - A Route whose `from: direct:spike-ping` sets the body to the constant `{"pong": "${header[x-chth-iac-event-name]}"}` (simple language).
  - A `Probe` named `p1` in a namespace `spike`.
- [ ] **Step 3: Run** `curl -s -X POST -H 'Content-Type: application/json' -d '{}' 'http://localhost:8181/iac/namespaces/spike/Probe/p1/ping?apiVersion=spike.example/v1'`. Expected: `{"pong":"p1"}`. If it isn't, try `advice: after`, and record which form works.
- [ ] **Step 4:** Delete the Route and call `ping` again. Record the status code and body.
- [ ] **Step 5:** `docker rm -f spike`. If neither form returns the reply, **stop**: the design's verb mechanism doesn't hold, so ask the user.

### Task 2: The eval service's `POST /verbs`

**Files:**
- Modify: `services/eval/eval_service/app.py` (the `create_app` routes)
- Test: `services/eval/tests/test_app.py`

**Interfaces:**
- Produces: `POST /verbs`. The body is ignored, and the headers are those in Global Constraints.
  - Verb `similar` returns the same JSON as `GET /similar?namespace=&statement=` (the name header is the statement).
  - Verb `rescore` returns the same JSON as `POST /rescore?namespace=`.
  - An unknown verb gives 400 `{"error": "unknown verb <v>"}`. A missing namespace header gives 400.

- [ ] **Step 1: Write the tests**, using the existing `create_app` fakes in `test_app.py`:
  - `test_verbs_similar_matches_get`: the JSON equals the `/similar` response for the same namespace and statement.
  - `test_verbs_rescore_matches_post`.
  - `test_verbs_unknown_is_400`.
  - `test_verbs_missing_namespace_is_400`.
  - `test_verbs_empty_namespace`: `similar` gives `[]`-shaped results, and `rescore` gives `rescored == 0`.
- [ ] **Step 2: Run** `cd services/eval && .venv/bin/pytest tests/test_app.py -q`. Expected: the 5 new tests fail (404).
- [ ] **Step 3: Implement** `verbs(request: Request)` in `create_app`. It dispatches to the same functions the `/similar` and `/rescore` handlers call. The `/similar` and `/rescore` endpoints stay, for the service's own use and debugging.
- [ ] **Step 4: Run** the full eval suite (`.venv/bin/pytest -q`). Expected: all pass.
- [ ] **Step 5: Commit** `feat(eval-service): POST /verbs for the Statement similar and rescore verbs`

### Task 3: The Statement kind's verbs

**Files:**
- Modify: `default/CustomResourceDefinitions/Statement.yaml` (verbs, advice), `tools/validate.py` (a check)

**Interfaces:**
- Consumes: Task 1's working advice form.
- Produces: Statement verbs `[create, update, delete, delete-collection, get, list, similar, rescore]`, and an advice entry (the form found in Task 1) for verbs `[similar, rescore]` with one action `uri: direct:eval-statement-verbs`. The existing link-check advice is unchanged.

- [ ] **Step 1: Write the failing check** in `tools/validate.py`: `"Statement kind: similar and rescore verbs advised to direct:eval-statement-verbs"`. Load the Statement CRD, assert that both verbs are in `spec.verbs`, and that some advice's verbs include both, with an action whose `uri == "direct:eval-statement-verbs"`.
- [ ] **Step 2: Run** `.venv/bin/python -I tools/validate.py . | grep Statement`. Expected: `UNEXPECTED`.
- [ ] **Step 3: Edit the CRD.** Its comment says the verbs need the eval deployment (`deploy/`), and that without it they fail.
- [ ] **Step 4: Run** validate. Expected: `PASS` and no `UNEXPECTED`. Also run `groovy tools/test-eval-expressions.groovy`. Expected: unchanged pass.
- [ ] **Step 5: Commit** `feat(statement): similar and rescore verbs, advised to the eval deployment`

### Task 4: The eval Route template and its renderings

**Files:**
- Create: `deploy/eval/routes.yaml.tmpl` (from `eval/routes.yaml`), `deploy/eval/standalone.env`, `deploy/eval/full.env`, `deploy/eval/render.sh`, `deploy/eval/test_render.py`
- Move: `default/ResourceIndexPolicy/eval-chthonios-org-v1-Assessment.yaml` to `deploy/eval/assessment-index-policy.yaml`
- Delete: `eval/routes.yaml`

**Interfaces:**
- Produces: `deploy/eval/render.sh <env-file>` writes the rendered Route to stdout, using `envsubst '$EVAL_TOPIC_URI $EVAL_QUEUE_URI $EVAL_URI'` so that the simple language's `${header[...]}` and `${body}` survive.

- [ ] **Step 1: Write the tests** in `deploy/eval/test_render.py` (unittest). Each renders both env files.
  - `test_no_unrendered_variables`: no `$EVAL_` is left.
  - `test_simple_expressions_survive`: `${header[x-chth-iac-event-verb]}` is still present.
  - `test_standalone_uris`: the `from` uri equals the standalone topic, and the queue is `seda:EVAL.EVIDENCE.V1`.
  - `test_full_uris`: the current values exactly.
  - `test_safeguards`: the writes-only filter, the `supports|refutes` regex and `removeHeaders x-chth-iam*` are in both.
  - `test_verbs_route`: a route `from: direct:eval-statement-verbs` goes to `$EVAL_URI/verbs?httpMethod=POST` with `bridgeEndpoint=true`, and keeps the `x-chth-iac-event-*` headers.
- [ ] **Step 2: Run** `.venv/bin/python -I -m unittest deploy/eval/test_render.py`. Expected: the tests fail (missing files).
- [ ] **Step 3: Write the template and env files.** The template is the current Route with the three uris replaced by variables, plus a third route, `eval-statement-verbs`. In `full.env`, `EVAL_URI` keeps the property placeholder `{{chthonios.eval.uri:http://localhost:8000}}`.
- [ ] **Step 4: Run** the tests. Expected: 6 pass.
- [ ] **Step 5: Commit** `feat(deploy): eval Route as a template, rendered for standalone and full stack`

### Task 5: The deployment and the split load sequence

**Files:**
- Create: `deploy/compose.yml` (chthonios standalone and eval, network `chthonios`, no eval host port), `deploy/compose.dev.yml` (publishes `127.0.0.1:8000`), `deploy/apply-eval.sh`, `deploy/README.md`
- Modify: `services/eval/compose.yml` (delete it; `deploy/` replaces it), `AGENTS.md` (the load sequence), `README.md` (layout)

**Interfaces:**
- Produces: `deploy/apply-eval.sh <base> <env-file>` renders the Route and applies it with the Assessment index policy (`tools/apply.py --base`). Task 6 uses it.
- The chthonios service in compose: `craigparra/chthonios:${CHTHONIOS_TAG:-unstable}`, host port `${CHTHONIOS_PORT:-8080}`, with document max size `20000000`. The eval service: built from `services/eval`, image `chthonios/eval:${EVAL_TAG:-dev}`, `CHTHONIOS_BASE=http://chthonios:8080/iac`.

- [ ] **Step 1: Run** `docker compose -f deploy/compose.yml config`. Expected: it parses. Check that `eval` has no `ports`. With `-f deploy/compose.dev.yml` added, it has `127.0.0.1:8000`.
- [ ] **Step 1b: Write the minikube manifests** in `deploy/k8s/` (a `kustomization.yaml`; Deployments and Services for `chthonios` and `eval`). The eval Service is `ClusterIP` only: no NodePort, LoadBalancer or Ingress. Run `kubectl kustomize deploy/k8s | grep -c "type: ClusterIP"`. Expected: at least 1, and `grep -E "NodePort|LoadBalancer|Ingress"` on the eval objects gives nothing. If `kubectl` isn't installed, record that in the ledger and check the YAML with `.venv/bin/python -I -c "import yaml,sys;[list(yaml.safe_load_all(open(f))) for f in sys.argv[1:]]" deploy/k8s/*.yaml`.
- [ ] **Step 2: Rewrite the AGENTS.md load sequence.**
  - Pack steps 1 to 8 no longer apply `eval/routes.yaml` or the Assessment index policy, and no longer start eval.
  - A new section, "Eval deployment", runs `docker compose -f deploy/compose.yml up -d --build` and then `deploy/apply-eval.sh $BASE deploy/eval/standalone.env`.
- [ ] **Step 3: Commit** `feat(deploy): chthonios and eval in compose; pack load without eval wiring`

### Task 6: End to end on the standalone deployment

**Files:**
- Create: `deploy/e2e.sh` (scripted checks; exits non-zero on failure)

- [ ] **Step 1: Bring it up.** `CHTHONIOS_PORT=8182 docker compose -f deploy/compose.yml -p split-e2e up -d --build`, then run the AGENTS.md pack sequence with `BASE=http://localhost:8182/iac`, then `deploy/apply-eval.sh`.
- [ ] **Step 2: Apply** `eval/examples/alice.yaml`. Expected, within 30 seconds: an Assessment for each of Alice's type Statements in `eval-demo` (`GET .../eval-assessments?apiVersion=eval.chthonios.org/v1`), both gated `escalated`, as `eval/examples/alice.yaml`'s header says.
- [ ] **Step 3: Check for a flood.** In `docker compose logs eval`, the number of `/events` requests equals the number of `eval:supports` and `eval:refutes` Statements in `alice.yaml` (count them with grep), and it stays the same 30 seconds later.
- [ ] **Step 4: Check the verbs.**
  - `POST .../namespaces/eval-demo/Statement/<an alice type Statement>/similar?apiVersion=context.chthonios.org/v1` gives 200 with the `/similar` shape.
  - `.../rescore` gives 200 with `rescored >= 1`.
  - Then delete the Route (`eval/evidence-events`) and call `similar`. Expected: the error recorded in Task 1, step 4, not a 200.
- [ ] **Step 5:** `deploy/e2e.sh` runs steps 2 to 4. Run it. Expected: exit 0. Tear down with `docker compose -p split-e2e down -v`.
- [ ] **Step 6: Commit** `test(deploy): end-to-end eval through Statement verbs on the standalone image`

### Task 7: The pack's own graph-view renderer

**Files:**
- Create: `tools/graph_view/render.py` (a copy of `.claude/skills/graph-view/scripts/render.py`, with a first-line comment naming the copied commit), and `tools/graph_view/assets/` (copied, if render.py reads it)
- Modify: `tools/views.py:25` (`RENDER = Path("tools/graph_view/render.py")`)

- [ ] **Step 1: Run** `.venv/bin/python -I tools/views.py --base http://localhost:8080/iac sdlc` (without `--publish`). Expected: `sdlc/index.html` is written.
- [ ] **Step 2: Copy** the renderer, change `RENDER`, then temporarily move `.claude/skills/graph-view` aside and rerun step 1. Expected: it's written. Then move it back.
- [ ] **Step 3: Commit** `refactor(views): the pack renders its graph views with its own renderer`

### Task 8: Create `chthonios-context-agents` with history

**Files:**
- Create: `~/src/github/craigparra/chthonios-context-agents/` (`skills/`, `mcp/`, `.mcp.json`, `AGENTS.md`, `CLAUDE.md` = `@AGENTS.md`, `README.md`, `.gitignore`)

**Interfaces:**
- Produces: the path layout `skills/corpus-to-statements/`, `skills/graph-view/`, `skills/neo4j-export/` and `mcp/`, plus `.claude/skills` as a symlink to `../skills`, so Claude Code finds the skills while developing in the repository.

- [ ] **Step 1:** Run `.venv/bin/pip install git-filter-repo`, then `git clone --no-local . /tmp/agents-src`. Then, in the clone, run `git filter-repo --path .claude/skills --path mcp --path .mcp.json --path-rename .claude/skills/:skills/`.
- [ ] **Step 2:** Move the clone to `~/src/github/craigparra/chthonios-context-agents` and remove its `origin` remote. Add `AGENTS.md`, covering:
  - using a server, not building one
  - the base URL rule from Global Constraints
  - the MCP profiles in `~/.config/chthonios-mcp`
  - the skills table taken from this repository's AGENTS.md

  Also add `CLAUDE.md`, `README.md` and the symlink.
- [ ] **Step 3: Run** `cd mcp && npm install && npm test`. Expected: all pass.
- [ ] **Step 4:** `git log --follow --oneline skills/corpus-to-statements/SKILL.md | wc -l`. Expected: more than 1.
- [ ] **Step 5: Commit** `chore: agent toolkit split from chthonios-context, with history`

### Task 9: `terms.py`, service only

**Files:**
- Modify: `chthonios-context-agents/skills/corpus-to-statements/scripts/terms.py`
- Create: `skills/corpus-to-statements/scripts/chthonios_api.py` (shared client), `tests/test_terms.py`, `tests/fake_server.py`

**Interfaces:**
- Produces, in `chthonios_api.py`:
  - `base_url(arg: str | None) -> str`
  - `get_json(base: str, path: str, params: dict) -> dict`
  - `list_all(base: str, path: str, params: dict) -> list[dict]` (pages with `offset`/`limit=1000`)
  - `cache_dir() -> Path` (`$XDG_CACHE_HOME/chthonios-context-agents/<base hash>`)
  - `load_catalogue(base: str, refresh: bool=False) -> dict` returns `{"terms": [...], "crds": [...]}`. It's built from `GET /kinds/CustomResourceDefinition` and, for each vocabulary namespace, the kinds `Class`, `Property`, `ObjectProperty`, `DatatypeProperty` and `Concept`, and is cached as JSON.
- `terms.py search|get|props` keeps its current output format.

- [ ] **Step 1: Write the tests.** `fake_server.py` is an `http.server` serving canned list responses: one CRD, one class, two properties. `test_terms.py`:
  - `test_search_finds_property`
  - `test_get_prints_reference`
  - `test_props_lists_domain_properties`
  - `test_no_pack_files_read`: run with `cwd` an empty temporary directory, and with `open` patched to fail on any path ending in `classes.yaml`, `properties.yaml` or `CustomResourceDefinitions.yaml`.
- [ ] **Step 2: Run** `python3 -m unittest discover -s tests`. Expected: the tests fail.
- [ ] **Step 3: Implement** `chthonios_api.py`. `load_terms` in `terms.py` now uses `load_catalogue(base)`, and the repository-root check is removed.
- [ ] **Step 4: Run** the tests. Expected: pass. Then, from `mktemp -d`, run `python3 <agents>/skills/corpus-to-statements/scripts/terms.py --base http://localhost:8080/iac search title`. Expected: `dcterms:title` is listed.
- [ ] **Step 5: Commit** `feat(terms): read terms from the service, not the pack's files`

### Task 10: `check.py`, service only

**Files:**
- Modify: `skills/corpus-to-statements/scripts/check.py` (`term_files`, `build_validators`, `main`)
- Test: `tests/test_check.py`

**Interfaces:**
- Consumes: `load_catalogue` (Task 9).
- `build_validators(catalogue: dict) -> dict` takes the CRD schemas and the value schemas (`GET /kinds/ResourceSchema`) from the catalogue. Add the value schemas to `load_catalogue` if they're missing.

- [ ] **Step 1: Write the tests** against the fake server:
  - `test_valid_statement_passes`
  - `test_unknown_property_fails` (a closed group rejects a misspelt key)
  - `test_dangling_reference_reported`
  - `test_no_pack_files_read`, as in Task 9
- [ ] **Step 2: Run** the tests. Expected: they fail.
- [ ] **Step 3: Implement.** Remove `term_files` and the root check.
- [ ] **Step 4: Run** the tests, then run `check.py` from an empty directory against `http://localhost:8080/iac`, on a copy of `chthonios-context-bench`'s `writers` corpus resources (after Task 12), or on `eval/examples/alice.yaml` before that. Expected: the same findings as the old `check.py` gives on the same file.
- [ ] **Step 5: Commit** `feat(check): validate against the service's schemas, not the pack's files`

### Task 11: MCP tools and the skill's procedure use the verbs

**Files:**
- Modify: `mcp/src/tools/statements.js` (two tools), `mcp/test/` (tests), `skills/corpus-to-statements/eval.md` (the `/similar` and `/rescore` calls), `SKILL.md` (the requirements: run from anywhere, `--base`), `skills/neo4j-export/scripts/test_mapping.py` (fixtures instead of pack files)

**Interfaces:**
- Produces MCP tools:
  - `similar_evidence({namespace, statement})` calls `POST /namespaces/{ns}/Statement/{statement}/similar?apiVersion=context.chthonios.org/v1` and returns its JSON.
  - `rescore({namespace, statement?})` calls the `rescore` verb on the given Statement, or on any Statement in the namespace when none is given.

- [ ] **Step 1: Write the node tests**, against the existing fake client in `mcp/test`: `similar_evidence posts the similar verb`, `rescore posts the rescore verb`, `rescore with no statement picks one in the namespace`.
- [ ] **Step 2: Run** `npm test`. Expected: the 3 tests fail.
- [ ] **Step 3: Implement the tools.** In `eval.md`, replace every `curl ... localhost:8000/similar` and `/rescore` with the MCP tool, and with the equivalent `curl -X POST $BASE/namespaces/<ns>/Statement/<name>/similar?apiVersion=context.chthonios.org/v1`. `grep -n "localhost:8000" skills/` gives no output.
- [ ] **Step 4: Point `test_mapping.py` at a fixture** under `skills/neo4j-export/scripts/fixtures/`, copied from what it read before. Run `npm test` and `python3 -m unittest discover -s skills/neo4j-export/scripts`. Expected: all pass.
- [ ] **Step 5: Commit** `feat: similar and rescore through Statement verbs; no direct calls to eval`

### Task 12: Create `chthonios-context-bench` with history

**Files:**
- Create: `~/src/github/craigparra/chthonios-context-bench/` (`corpora/`, `README.md`, `AGENTS.md`)

- [ ] **Step 1:** In `chthonios-context`, commit the untracked `corpora/hunter-s-thompson/HST.html` and `HST.yaml` (`chore(corpus): hunter-s-thompson HST rendering`).
- [ ] **Step 2: Extract** `corpora` with `git filter-repo --path corpora` into a clone, as in Task 8, and move it to `~/src/github/craigparra/chthonios-context-bench`.
- [ ] **Step 3:** `git log --follow --oneline corpora/writers/plan.yaml | wc -l`. Expected: more than 1.
- [ ] **Step 4: Write `README.md`.** It gives the harness contract (the design's five steps) as the intended design, and says the harness itself and the format of expected results come later. Each corpus's non-source files are provisional expected results, and its `assessments-*.json` files are the baseline.
- [ ] **Step 5: Commit** `chore: benchmark corpora split from chthonios-context, with history`

### Task 13: Remove the moved paths, then tag

**Files:**
- Delete from `chthonios-context`: `.claude/skills/`, `mcp/`, `.mcp.json`, `corpora/`
- Modify: `AGENTS.md` (remove the skills table, the MCP line and the corpus notes; add the three repositories' roles), `README.md` (layout), `context/index.md` only if it mentions the skills

- [ ] **Step 1: Delete the paths.** `grep -rn "\.claude/skills\|mcp/\|corpora/" --include=*.md --include=*.py --include=*.yaml . | grep -v docs/superpowers` gives no output, except intentional pointers to the sibling repositories.
- [ ] **Step 2: Run** `.venv/bin/python -I tools/validate.py .` (no `UNEXPECTED`), `deploy/eval` tests, the eval service suite, and `tools/views.py sdlc` (it renders). Expected: all pass.
- [ ] **Step 3: Tag** `v1.0.0` in all three repositories.
- [ ] **Step 4: Commit** `chore: chthonios-context is the pack and the eval deployment; agents and bench moved out`

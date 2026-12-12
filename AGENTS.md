# chthonios-context: agent guide

This repository stages the chthonios **context base**: the reference vocabularies (RDF, RDFS, OWL, Dublin Core, SKOS, FOAF, PROV, OWL-Time, vCard, ORG, DCAT, RFC, BCP 14, BIBO), as chthonios kinds, typed term resources and `context.chthonios.org/v1` `Statement`s, plus the documents that describe each namespace. Applying it to a chthonios service gives the service the vocabularies new knowledge is built on.

It's one of three repositories:

| Repository | Holds |
|---|---|
| `chthonios-context` (this one) | The server side: the context pack (vocabularies, kinds, served documents, load sequence) and the eval deployment (`services/eval/`, `deploy/`) |
| `chthonios-context-agents` | The client side: the skills and the `chthonios` MCP server that use a server with the pack loaded. They reach the vocabularies only through the service |
| `chthonios-context-bench` | Benchmark corpora with expected results, and (later) the harness that measures the agents on a clean server and workspace |

Corpus work doesn't happen here: an agent turning a corpus into Statements works in the corpus's own workspace, with the toolkit installed.

- [`README.md`](README.md): the maintainers' notes. Layout, the generation pipeline, and the generator rules.
- [`context/index.md`](context/index.md): the reader-facing overview, served at `/iac/documents/context/index.md`. Read it for the data model: kinds, references, `Statement` vs `rdf:Statement`, and the `apiVersion` collisions.

## Working rules

- **Run everything from the repository root.** Python is `.venv/bin/python -I` (`python3 -m venv .venv && .venv/bin/pip install jsonschema referencing pyyaml 'neo4j>=5,<6'`).
- **The service** is `http://localhost:8080/iac` by default (`.http/http-client.env.json`). Below, `BASE` is that URL. `.http/http-client.private.env.json` holds secrets: never print or commit it.
- **Generated files aren't edited by hand.** These are `CustomResourceDefinitions.yaml`, `ref-schemas.yaml`, `classes.yaml`, `properties.yaml`, `instances.yaml`, `statements.yaml`, `resources.yaml` and `.bruno/`. Change `index.ttl`, `iris.yaml`, `tools/prefixes.yaml`, `bibo/subset.yaml` or the tools, then regenerate (README, "Pipeline"). Hand-written exceptions: `rdfs/schemas.yaml`, `context/status.yaml`, `eval/gates.yaml`, `deploy/eval/`, `default/` (including `default/ResourceSchema/context.yaml`, the pack's own `-context` value schemas that its kinds reference). `default/ResourceSchema/index.yaml` is a verbatim copy of the server's seeded value schemas, for offline validation only; it's never applied and never edited except to recopy the seeds.
- **Always give `apiVersion`**, in references and on every list, get or delete by kind (`?apiVersion=`). Kind names collide across groups (`Statement`, `Resource`, `Class`). Names are matched case-insensitively.
- **Large applies time out.** About 1,000 documents or more outlast the service's 60-second reply and return 504, possibly partway. Use `tools/apply.py`: it batches, compares with the server and re-applies what's missing.
- **Served documents.** Each `<ns>/index.md` (with `index.ttl`) is read from the service at `/iac/documents/<ns>/<file>`, not from the file system:
  - It's OKF, and must not contain planning or build information (load dates, "applied/validated", tool changes, commands to regenerate, open questions, next steps). Those go in `README.md`.
  - Relative links match server paths (`../foaf/index.md`, `index.ttl`, `../../namespaces/...`), and every vocabulary page links back to `../context/index.md`.
  - After editing one, re-upload it (README "Maintainer load", step 8) and check its links resolve on the server.
  - `context/DISCOVER.md`, the server's list of corpora, is written by the client toolkit (`index_corpus`). Never add it to the pack: an upgrade would overwrite every corpus entry. It's the one link in `context/index.md` that may not resolve on a fresh server.
- **Ask before changing the service** beyond what the task asked for. Uploads and applies are visible to everyone who uses it.

## Loading into a fresh, empty service

Use the installer, `@chthonios/context` (`installer/`; pre-release, published under the `next` tag):

```zsh
BASE=http://localhost:8080/iac
npx @chthonios/context@next install --server $BASE --eval none      # or --eval standalone | full; --yes for no prompts
npx @chthonios/context@next                                         # the wizard: asks the server, then the eval question
```

The server must be empty (the installer says so and exits 4 if it was loaded another way) and must allow documents of a few MB: `chthonios.service.iac.document.stores.default.max.size` (about 20,000,000; the code default, 50,000, refuses `prov/index.ttl`). The installer checks this. The server seeds its own core (API groups, the iac value schemas, log policies, the `Event` index policy); the pack adds its own `-context` schemas (`default/ResourceSchema/context.yaml`), the `Statement` kind, namespaces, kinds, typed resources, Statements and documents, in that order. It records what it installed in `installed-manifest.json` in the `context` namespace, so `status`, `verify`, `upgrade` and `uninstall --force` work from the server alone. See [`installer/README.md`](installer/README.md) for commands, flags and exit codes.

For a new local deployment, print a compose file and start it, then install:

```zsh
npx @chthonios/context@next compose --eval > compose.yml            # chthonios, and eval beside it on a private network
docker compose up -d
npx @chthonios/context@next install --server $BASE --eval standalone
```

Maintainers loading by hand use README "Maintainer load". The installer refuses a server loaded that way until `adopt` has recorded what's on it; then `upgrade` manages it. `adopt` then `upgrade` also applies the working tree to a development server that already has this version ([`installer/README.md`](installer/README.md), "Adopting a server"). A hand-loaded server's check: each namespace's Statement count on the server matches its `statements.yaml`.

### The eval deployment

The pack loads, validates and serves documents without eval: a server without it has no scoring, and the Statement verbs `similar` and `rescore` fail at once. The eval service runs beside chthonios on a private network and is never published outside it ([`deploy/README.md`](deploy/README.md)). Its image is `chthonios/context-eval:<package version>`. On an installed server, wire it, or change the wiring, with:

```zsh
npx @chthonios/context@next eval standalone --server $BASE         # or: eval full (the broker-backed stack), eval none
```

This applies the Route (rendered for the deployment) and the Assessment index policy. `deploy/apply-eval.sh $BASE deploy/eval/standalone.env` (or `full.env`) is the maintainer tool for a hand-loaded server. Tests: `.venv/bin/python -I deploy/eval/test_render.py`, `groovy tools/test-eval-expressions.groovy`, and `deploy/e2e.sh` end to end.

Optional:
- `context/resources/index.yaml` is sample data (two people and a Statement between them). Apply it after the install (or step 7 of README "Maintainer load") if you want an example in `context`.
- `eval/examples/alice.yaml`, then `alice-human.yaml`, demonstrate eval in the namespace `eval-demo` (with the eval deployment): two competing types of Alice are escalated, and the ontologist's answers, as human evidence, settle them.
- `default/Aliases`, `Role`, `RoleBinding` and `ResourceLogPolicyBinding` aren't part of the load. Nor is `default/ResourceSchema/index.yaml`, a copy of the server's seeded schemas that only `tools/validate.py` reads.

The installer resumes an interrupted install; every maintainer-load step is idempotent too. To validate the YAML without a service: `.venv/bin/python -I tools/validate.py .`

## Tools

| Tool | Does |
|---|---|
| `tools/ttl-to-yaml.groovy`, `tools/generate-crds.groovy` | The generators: Turtle to resources, kinds, typed resources and Statements. They need Groovy, and Jena's `riot` on the `PATH`. See README "Pipeline" |
| `tools/subset.py` | Regenerates `bibo/index.ttl` from `bibo/source/` and `bibo/subset.yaml` |
| `installer/` | The npm package `@chthonios/context` (`npx @chthonios/context@next`): installs, upgrades, verifies and uninstalls the pack on a server, and wires eval. `installer/scripts/release.sh <version>` builds and tests a release. See `installer/README.md` |
| `vocabularies.yaml` | The single list of vocabularies, in load order. The installer and the pipeline read it |
| `tools/validate.py` | Validates every generated file against the CRD schemas, offline |
| `tools/apply.py` | Applies YAML in batches and re-applies what's missing; exits 1 if anything is still missing |
| `deploy/` | The eval deployment: compose, minikube, the Route template, `apply-eval.sh` and `e2e.sh`. See `deploy/README.md` |
| `services/eval/` | The eval service: scores evidence for Statements and writes Assessments and gates (`eval` namespace). See `services/eval/README.md` |
| `tools/test-eval-expressions.groovy` | Tests the Groovy that eval puts on the server (Statement advice, Assessment index policy, the rendered Routes) offline |
| `tools/http-to-bruno.groovy` | Regenerates `.bruno/` from `.http/http-client.http` |
| `.http/http-client.http` | The incremental apply history, for the JetBrains HTTP client. It records how this server got where it is, including its repair steps. Use the installer for a fresh server (README "Maintainer load" by hand) |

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
- **Served documents.** Each `<ns>/index.md` (with `index.ttl` and `index.html`) is read from the service at `/iac/documents/<ns>/<file>`, not from the file system:
  - It's OKF, and must not contain planning or build information (load dates, "applied/validated", tool changes, commands to regenerate, open questions, next steps). Those go in `README.md`.
  - Relative links match server paths (`../foaf/index.md`, `index.ttl`, `../../namespaces/...`), and every vocabulary page links back to `../context/index.md`.
  - After editing one, re-upload it (see step 8 below) and check its links resolve on the server.
- **Ask before changing the service** beyond what the task asked for. Uploads and applies are visible to everyone who uses it.

## Loading into a fresh, empty service

The service must allow documents of a few MB: `chthonios.service.iac.document.stores.default.max.size` (the `default` profile sets 20,000,000; the code default, 50,000, refuses `prov/index.ttl` and every graph view). Load order matters: namespaces, then value schemas, then kinds, then typed resources, then Statements. Every vocabulary's kinds have a closed group for every vocabulary, so all of them are applied together.

Not run end to end against an empty server: it's the order `.http/http-client.http` arrived at incrementally, without its repair steps (the deletes and re-applies of earlier generations). Check the counts in step 10.

```zsh
BASE=http://localhost:8080/iac
apply() { .venv/bin/python -I tools/apply.py --base $BASE "$@"; }
VOCABS=(rdfs rdf dcam dc dcterms dcmitype xsd owl skos skosxl foaf vann prov time vcard org dcat rfc bcp14 bibo eval oslc oslc-rm oslc-qm oslc-cm oslc-config sdlc)

# 1. Core: API groups, event index and log policies, and the pack's own -context value schemas (the server seeds the iac ones)
apply default/ApiGroup/index.yaml default/ResourceSchema/context.yaml default/ResourceIndexPolicy/Event.yaml default/ResourceLogPolicy/index.yaml
# 2. The Statement kind (eval's link check, and its similar and rescore verbs, as advice) and its index policies (subject, predicate, object, context)
apply default/CustomResourceDefinitions/Statement.yaml default/ResourceIndexPolicy/context-chthonios-org-v1-Statement.yaml default/ResourceIndexPolicy/rdf-chthonios-org-v1-Statement.yaml
# 3. Namespaces: context, and one per vocabulary (plus schema, for schema: CURIEs)
apply default/Namespace/context.yaml default/Namespace/index.yaml
# 4. Value schemas: the shared ones first, then each vocabulary's reference schemas (some files are empty)
apply rdfs/schemas.yaml $^VOCABS/ref-schemas.yaml
# 5. Kinds, 10 per request (each kind is large: 150 at a time can exceed a server's request size and break the connection)
apply --batch 10 $^VOCABS/CustomResourceDefinitions.yaml
# 6. Typed term resources
T=(); for ns in $VOCABS; do T+=($ns/instances.yaml $ns/classes.yaml $ns/properties.yaml); done; apply $T
# 7. The context status vocabulary (needs owl and skos), then Statements (PROV's statements about statements follow its triples)
apply context/status.yaml eval/gates.yaml
apply $^VOCABS/statements.yaml
# 8. Documents: index.md and index.ttl per namespace (rfc also has rfc-bcp14-example.ttl)
for ns in context $VOCABS schema; do
  curl -s -o /dev/null -w "$ns index.md %{http_code}\n" -F "document=@$ns/index.md;type=text/markdown" $BASE/documents/$ns
  [ -f $ns/index.ttl ] && curl -s -o /dev/null -w "$ns index.ttl %{http_code}\n" -F "document=@$ns/index.ttl;type=text/turtle" $BASE/documents/$ns
done
curl -s -o /dev/null -w "rfc example %{http_code}\n" -F "document=@rfc/rfc-bcp14-example.ttl;type=text/turtle" $BASE/documents/rfc
# 9. Graph views: renders <ns>/index.html from what's now on the server, uploads it and applies its Statements
.venv/bin/python -I tools/views.py --publish
# 10. Check: each namespace's Statement count matches its statements.yaml (plus 8 to 15 for its graph view)
for ns in $VOCABS; do echo "$ns $(grep -c '^kind: Statement' $ns/statements.yaml) $(curl -s "$BASE/namespaces/$ns/Statement?apiVersion=context.chthonios.org/v1&limit=1" | python3 -c 'import json,sys;print(json.load(sys.stdin)["metadata"]["count"])')"; done
```

### The eval deployment

The pack loads, validates and serves documents without eval: a server without it has no scoring, and the Statement verbs `similar` and `rescore` fail at once. The eval service runs beside chthonios on a private network and is never published outside it ([`deploy/README.md`](deploy/README.md)). For a new local deployment, start both, load the pack above, then wire eval:

```zsh
docker compose -f deploy/compose.yml up -d --build          # chthonios (standalone) and eval; CHTHONIOS_PORT, CHTHONIOS_TAG
deploy/apply-eval.sh $BASE deploy/eval/standalone.env       # the Route (rendered for this deployment) and the Assessment index policy
```

On the full, broker-backed stack, render with `deploy/eval/full.env` instead. Tests: `.venv/bin/python -I deploy/eval/test_render.py`, `groovy tools/test-eval-expressions.groovy`, and `deploy/e2e.sh` end to end.

Optional:
- `context/resources/index.yaml` is sample data (two people and a Statement between them). Apply it after step 7 if you want an example in `context`.
- `eval/examples/alice.yaml`, then `alice-human.yaml`, demonstrate eval in the namespace `eval-demo` (with the eval deployment): two competing types of Alice are escalated, and the ontologist's answers, as human evidence, settle them.
- `default/Aliases`, `Role`, `RoleBinding` and `ResourceLogPolicyBinding` aren't part of the load.

Each step is idempotent: rerun the whole sequence, or any step, after a failure. To validate the YAML without a service: `.venv/bin/python -I tools/validate.py .`

## Tools

| Tool | Does |
|---|---|
| `tools/ttl-to-yaml.groovy`, `tools/generate-crds.groovy` | The generators: Turtle to resources, kinds, typed resources and Statements. They need Groovy, and Jena's `riot` on the `PATH`. See README "Pipeline" |
| `tools/subset.py` | Regenerates `bibo/index.ttl` from `bibo/source/` and `bibo/subset.yaml` |
| `tools/validate.py` | Validates every generated file against the CRD schemas, offline |
| `tools/apply.py` | Applies YAML in batches and re-applies what's missing; exits 1 if anything is still missing |
| `tools/views.py` | Renders, and with `--publish` uploads and applies, each namespace's graph view (`<ns>/index.html`, `<ns>/view.yaml`, gitignored), with the pack's copy of the graph-view renderer (`tools/graph_view/`) |
| `deploy/` | The eval deployment: compose, minikube, the Route template, `apply-eval.sh` and `e2e.sh`. See `deploy/README.md` |
| `services/eval/` | The eval service: scores evidence for Statements and writes Assessments and gates (`eval` namespace). See `services/eval/README.md` |
| `tools/test-eval-expressions.groovy` | Tests the Groovy that eval puts on the server (Statement advice, Assessment index policy, the rendered Routes) offline |
| `tools/http-to-bruno.groovy` | Regenerates `.bruno/` from `.http/http-client.http` |
| `.http/http-client.http` | The incremental apply history, for the JetBrains HTTP client. It records how this server got where it is, including its repair steps. Use the sequence above for a fresh server |

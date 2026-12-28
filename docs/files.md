# Repository files

Every file in this repository is either written by hand or generated. Change the hand-written ones and
[regenerate](change-a-vocabulary.md) the rest.

## A vocabulary directory

Each vocabulary in [`vocabularies.yaml`](../vocabularies.yaml) has a directory named after its prefix.

| File | Contents | Generated | Loaded |
|------|----------|-----------|--------|
| `index.md` | The page that describes the vocabulary | No | Yes |
| `index.ttl` | The vocabulary in Turtle | Only for BIBO, OSLC, BACM and VDML | Yes |
| `iris.yaml` | Names for IRIs outside the vocabulary's own namespace | No | No |
| `subset.yaml`, `source/` | What to keep, and the full original (BIBO, OSLC and BACM). The BACM folders share `bacm/source/` | No | No |
| `shape.yaml` | What the schema of the vocabulary's kinds holds beyond the Turtle: required fields, tighter values and rules between fields (`eval`'s `SpotCheck`, `flow`, `flow-bind`, and each language's, such as `flow-bind-py`) | No | No |
| `verbs.yaml` | Extra verbs of the vocabulary's kinds, where their advice sends them, and the schema of each verb's body (`flow`, `flow-bind`) | No | No |
| `definitions.yaml` | The definitions, constraints and links to BACM (`bacm-vdml`) | No | No |
| `resources.yaml` | One untyped `Resource` per subject, the generators' input | Yes | No |
| `CustomResourceDefinitions.yaml` | The kinds | Yes | Yes |
| `ref-schemas.yaml` | The value schemas for references to those kinds, and for the bodies of the verbs in `verbs.yaml` | Yes | Yes |
| `classes.yaml`, `properties.yaml`, `instances.yaml` | The terms | Yes | Yes |
| `statements.yaml` | One `Statement` per triple | Yes | Yes |
| `examples/` | Sample records, where a vocabulary has them | No | No |

`rfc/` also loads `rfc-bcp14-example.ttl`. `rdfs/schemas.yaml` is written by hand and holds the value schemas that every
vocabulary shares, such as `Curie`, `Iri` and `Literal`.

## Pages that the server serves

The server serves each `index.md` at `/iac/documents/<namespace>/index.md`. These pages follow some rules of their own.

- They use OKF front matter: `okf_version`, `type`, `title`, `description`, `tags` and `status`.
- They describe the vocabulary as loaded. Plans, build notes and commands for maintainers belong in `docs/`.
- Relative links match the server's paths, for example `../foaf/index.md` and `../../namespaces/foaf/Class`.
- Each vocabulary page links to `../context/index.md`.

`context/DISCOVER.md` lists the corpora on a server. The `index_corpus` tool in `chthonios-context-agents` writes it, so
the link to it in [`context/index.md`](../context/index.md) does not resolve here. Adding the file to the pack would
make an upgrade overwrite the list.

## Other directories

| Path | Contents |
|------|----------|
| `context/` | The overview page, the curation statuses (`status.yaml`), the revision predicates (`revisions.yaml`) and sample data |
| `default/CustomResourceDefinitions/` | The `Statement` kind |
| `default/Namespace/` | The `context` namespace and one per vocabulary |
| `default/ResourceIndexPolicy/` | What is indexed on each `Statement` kind |
| `default/ResourceSchema/context.yaml` | The pack's own value schemas, which allow longer names than the server's |
| `default/ResourceSchema/index.yaml` | A copy of the server's value schemas, used only by `tools/validate.py` |
| `default/Aliases/`, `Role/`, `RoleBinding/` | Server resources kept for reference, not loaded |
| `deploy/` | Chthonios and eval on [Compose or minikube](../deploy/README.md) |
| `docs/` | These pages. `docs/superpowers/` holds dated designs and plans, which are not kept up to date |
| `eval/gates.yaml` | The gates that eval sets |
| `eval/examples/` | `alice.yaml` gives one person two competing types, which eval escalates. `alice-human.yaml` settles them with a person's answer |
| `installer/` | The [`@chthonios/context`](../installer/README.md) package. `installer/bundle/` is generated and ignored by Git |
| `profiles/` | [Graph profiles](../profiles/README.md), used offline |
| `services/eval/` | The [eval service](../services/eval/README.md) |
| `tools/` | The generators, validators and loader |
| `.http/`, `.bruno/` | Requests for the JetBrains HTTP client, and the same requests generated for Bruno |

`.http/http-client.private.env.json` holds secrets. Git ignores it.

## Tools

Run them from the repository root.

| Tool | Does |
|------|------|
| `tools/subset.py <dir>` | Writes `index.ttl` from `source/` and `subset.yaml` |
| `tools/vdml.py <xmi>` | Writes `bacm-vdml/index.ttl` from OMG's VDML file, which isn't in the repository, and `definitions.yaml` |
| `tools/trace-value.py <file> <name>` | Prints what a service or flow is worth, and the strategy it serves |
| `tools/ttl-to-yaml.groovy` | Writes `resources.yaml` and `statements.yaml` |
| `tools/generate-crds.groovy` | Writes the kinds, reference schemas and terms |
| `tools/prefixes.yaml` | Gives the one prefix used for each namespace IRI |
| `tools/validate.py .` | Checks the generated files and examples against the kinds' schemas |
| `tools/validate-profiles.py` | Checks the files in `profiles/` |
| `tools/apply.py <file>...` | Sends files to a server in batches. Exits 1 if anything is still missing |
| `tools/http-to-bruno.groovy` | Writes `.bruno/` from `.http/http-client.http` |
| `tools/test-eval-expressions.groovy` | Tests the Groovy that eval puts on the server |

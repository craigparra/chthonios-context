# chthonios-context: agent guide

This repository builds the context pack: 52 vocabularies as Chthonios kinds, terms and `Statement`s, with a page that
describes each. It also holds the installer and the eval service.

| Repository | Holds |
|------------|-------|
| `chthonios-context` (this one) | The pack, its installer and the eval deployment |
| `chthonios-context-agents` | The skills and the `chthonios` MCP server. They reach the vocabularies only through a server |
| `chthonios-context-bench` | Benchmark corpora with expected results |

Do not do corpus work here. An agent that turns a corpus into Statements works in the corpus's own workspace.

## Where to look

| For | Read |
|-----|------|
| How the parts fit together | [`docs/design.md`](docs/design.md) |
| Which files are generated, what each tool does | [`docs/files.md`](docs/files.md) |
| Regenerating and validating | [`docs/change-a-vocabulary.md`](docs/change-a-vocabulary.md) |
| How Turtle becomes kinds and Statements | [`docs/generator-rules.md`](docs/generator-rules.md) |
| The data model and `apiVersion` collisions | [`context/index.md`](context/index.md) |
| Installing, adopting, upgrading, exit codes | [`installer/README.md`](installer/README.md) |
| Running Chthonios and eval | [`deploy/README.md`](deploy/README.md) |
| Scoring | [`services/eval/README.md`](services/eval/README.md) |
| Loading or uploading without the installer | [`docs/load-by-hand.md`](docs/load-by-hand.md) |
| Releasing | [`docs/release.md`](docs/release.md) |

## Rules

- **Run everything from the repository root.** Python is `.venv/bin/python -I`.
  [Create the environment](docs/change-a-vocabulary.md#before-you-begin) if it is missing.
- **The service** is `http://localhost:8080/iac` unless the user says otherwise.
- **Never print or commit** `.http/http-client.private.env.json`. It holds secrets.
- **Ask before you change a service** beyond the task. Uploads and applies are visible to everyone who uses it.
- **Never edit generated files.** They are `CustomResourceDefinitions.yaml`, `ref-schemas.yaml`, `classes.yaml`,
  `properties.yaml`, `instances.yaml`, `statements.yaml`, `resources.yaml`, `.bruno/`, `installer/bundle/`, and
  `index.ttl` in `bibo/`, `oslc*/` and `bacm*/`. Change their sources and regenerate.
- **A vocabulary with a `shape.yaml` has three things that must agree:** its Turtle, its shape file, and whatever
  reads its resources. Change them together, then regenerate. The shape file is what makes the server refuse a
  malformed resource when it is written, and early refusal by schema is preferred wherever it is possible. For
  `flow`, the reader is the flow service in `chthonios-context-flow-server`: every rule in `flow/shape.yaml` is one
  that service also reports as a fault, and where the two differ the service is right. `tools/test_shape.py` holds
  documents that must pass and that must be refused.
- **A binding vocabulary holds no source.** `flow-bind` is the core, and `flow-bind-<language>` is one language's, such as
  `flow-bind-py`. A language's profile has a field only once the vocabulary has a direction for it, and a `Binding`'s
  `package` is held to its language's rule in `flow-bind/shape.yaml`. A `Direction`'s comment is prose, and a `Binding` and a `Profile` hold only references and names: a
  binding's `interfaces` name flows, fields, cases and nodes, and hold no wire format's detail beyond them. A
  language's `shape.yaml` lists its directions by slot, and the generator in `chthonios-context-flow-server` has a row
  for each determined one. Change the Turtle, the shape and the rows together. `tools/test_directions.py` checks the
  first two.
- **`flow-bind/verbs.yaml` gives a `Binding` its `check` verb,** which the flow service answers too. Change it together with
  that service's `/verbs`.
- **`flow/verbs.yaml` gives the `Flow` kind its verbs** and the schema of each verb's body. Change it together with the
  flow service's `/verbs`, then regenerate. `tools/test_verbs.py` holds bodies that must pass and that must be refused.
- **Never name a kind as another kind's alias.** The server refuses the kind when it is applied.
  `tools/test_kind_names.py` checks it.
- **`default/ResourceSchema/index.yaml`** is a copy of the server's own schemas, for offline validation. Never apply it.
  Edit it only to copy the server's schemas again.
- **Always give `apiVersion`**, in references and on every list, get and delete by kind. Kind names repeat across API
  groups. Names ignore case.
- **Do not apply about 1,000 documents or more in one request.** The server returns 504 after 60 seconds, possibly
  partway. Use `tools/apply.py`.
- **Route changes to the event topic need care.** Use `deploy/apply-eval.sh` or the installer, which delete and create
  the eval Routes.

## Served pages

The server serves each `<ns>/index.md` and `index.ttl` at `/iac/documents/<ns>/`. Follow
[the rules for these pages](docs/files.md#pages-that-the-server-serves).

- Keep plans, load dates, tool changes, regenerate commands and open questions out of them.
- Link by server path, and link every vocabulary page back to `../context/index.md`.
- After an edit, [send the page again](docs/load-by-hand.md#send-only-the-documents) if the user wants it on a server,
  and check that its links resolve there.
- Never add `context/DISCOVER.md` to the pack. The client toolkit writes it on the server, and an upgrade would overwrite
  it.

The guides in `memory/examples/README.md` and `commitment/examples/README.md` are also test input. The integration test
runs their `GET` lines and reads each `# Expected` line above them, so keep that format.

## Check your work

```zsh
.venv/bin/python -I tools/validate.py .              # look for UNEXPECTED
.venv/bin/python -I tools/validate-profiles.py
.venv/bin/python -I -m unittest discover -s tools -p 'test_*.py'
.venv/bin/python -I deploy/eval/test_render.py
groovy tools/test-eval-expressions.groovy
(cd installer && npm test)
(cd services/eval && .venv/bin/pytest -q)
```

`npm run test:integration` in `installer/` needs Docker and takes about 10 minutes. `deploy/e2e.sh` tests eval end to end
on a fresh deployment.

## Writing documentation

Use short sentences in the present tense. State what something does, and give a reason only if the reader needs it to
use the thing correctly. Keep warnings about data loss and security. Check every command, path and setting against the
code. `docs/superpowers/` is a record of past work, so leave it as it is.

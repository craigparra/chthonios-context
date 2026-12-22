# Change a vocabulary

Edit the Turtle, regenerate, validate, then try the result on a development server. Adding a vocabulary takes a few
more steps at the start.

## Before you begin

You need:

- Python 3
- Groovy
- Apache Jena, with its `riot` command on your `PATH`
- Node.js 20 or later, for the installer and its tests

Create the Python environment once, from the repository root.

```zsh
python3 -m venv .venv
.venv/bin/pip install jsonschema referencing pyyaml
```

Run every command on this page from the repository root, in zsh. The file lists are zsh arrays.

## Edit

| To change | Edit |
|-----------|------|
| A vocabulary's terms | `<ns>/index.ttl` |
| Which BIBO, OSLC or BACM terms are kept | `<ns>/subset.yaml` |
| A VDML definition, or how VDML joins BACM | `bacm-vdml/definitions.yaml`, then run `tools/vdml.py` with [OMG's VDML file](https://www.omg.org/spec/VDML/20180201/vdml.xmi) |
| A prefix | `tools/prefixes.yaml` |
| The name of an IRI outside the vocabulary | `<ns>/iris.yaml` |
| What the server refuses in a resource of its kinds | `<ns>/shape.yaml` |
| The extra verbs of its kinds, and what the server refuses in their bodies | `<ns>/verbs.yaml` |
| The page that describes it | `<ns>/index.md` |
| A value schema that vocabularies share | `rdfs/schemas.yaml` |

Do not edit the generated files. [Repository files](files.md#a-vocabulary-directory) lists them.

## Add a vocabulary

1. Create `<ns>/index.ttl`.
2. Add `<ns>` to `vocabularies.yaml`, after the vocabularies it builds on.
3. Add its prefix and namespace IRI to `tools/prefixes.yaml`.
4. Add its namespace to `default/Namespace/index.yaml`.
5. Write `<ns>/index.md`. Follow [the rules for served pages](files.md#pages-that-the-server-serves).
6. Add a row to the table in `context/index.md`.

Adding a vocabulary changes every kind, because each kind has a group for each vocabulary.

> **Before you release it**, remember that the installer takes over a namespace with the vocabulary's name. The
> [upgrade notes](../installer/README.md#before-you-upgrade) tell people what to check.

## Regenerate

Every vocabulary is read in every run, so that inherited properties and ranges are complete.

```zsh
VOCABS=($(.venv/bin/python -I -c "import yaml;print(*yaml.safe_load(open('vocabularies.yaml'))['vocabularies'])"))
ALL=(); for ns in $VOCABS; do ALL+=($ns/resources.yaml); done
TYPED=(); for ns in $VOCABS; do TYPED+=($ns/classes.yaml $ns/properties.yaml $ns/instances.yaml); done

# 1. The subsets: index.ttl from source/ and subset.yaml
for ns in bibo oslc oslc-rm oslc-qm oslc-cm oslc-config bacm bacm-{smm,sgy,cap,prd,prc,cus,org}; do .venv/bin/python -I tools/subset.py $ns; done
# 2. resources.yaml
for ns in $VOCABS; do groovy tools/ttl-to-yaml.groovy $ns $ns $ns/*.ttl; done
# 3. Kinds, reference schemas and terms
for ns in $VOCABS; do groovy tools/generate-crds.groovy $ns $ns $ALL; done
# 4. Statements, with references to the terms from step 3
for ns in $VOCABS; do groovy tools/ttl-to-yaml.groovy $ns $ns $ns/*.ttl $TYPED; done
```

Read the diff before you go on. [Generator rules](generator-rules.md) explains what the tools do with each construct.

If you changed `.http/http-client.http`, regenerate the Bruno requests too.

```zsh
groovy tools/http-to-bruno.groovy .http/http-client.http .bruno
```

## Validate

These checks need no server.

```zsh
.venv/bin/python -I tools/validate.py .
.venv/bin/python -I tools/validate-profiles.py
.venv/bin/python -I -m unittest discover -s tools -p 'test_*.py'
(cd installer && npm ci && npm test)
```

In the output of `validate.py`, look for `UNEXPECTED`. It marks a file that its kind's schema rejects.

If the number of kinds or Statements changed, update the counts in `<ns>/index.md` and `context/index.md`.

## Try it on a development server

If the server already has this version of the pack, `upgrade` refuses to run. `adopt` first resets the recorded
version, and `upgrade` then applies everything.

```zsh
(cd installer && npm run bundle)
node installer/bin/chthonios-context.js adopt --server http://localhost:8080/iac
node installer/bin/chthonios-context.js upgrade --server http://localhost:8080/iac
```

If the server has eval Routes, add `--eval standalone` or `--eval full` to `adopt`.

To send only the pages, see [Load by hand](load-by-hand.md#send-only-the-documents).

## If something goes wrong

| You see | Do |
|---------|----|
| `riot` is not found | Install Apache Jena and put its `bin` directory on your `PATH` |
| The generator stops at a blank node | Give the node an IRI. A blank node used more than once cannot be embedded |
| A term's value is missing from its resource | Read the generator's note. The property does not apply to the kind, so the value is kept only as a Statement |
| One argument holds every file name | Use the arrays above. zsh does not split a string variable |

# chthonios-context

This repository builds the context pack for [Chthonios](https://github.com/craigparra/chthonios). The pack loads 47
vocabularies into a Chthonios server, including RDF, OWL, Dublin Core, SKOS, FOAF, PROV and several written here for
software delivery, evidence and memory.

Each class becomes a kind that the server validates. Each term becomes a resource. Each fact becomes a `Statement` with
a subject, a predicate and an object. You then describe your own subject with the same kinds and link it with your own
Statements.

## Start

You need Docker and Node.js 20 or later. Start a server, with the service that scores evidence beside it.

```bash
npx @chthonios/context@next compose --eval > compose.yml
docker compose up -d
```

Wait until it is ready, then load the pack. The load takes about 5 minutes.

```bash
BASE=http://localhost:8080/iac
until curl -fs -o /dev/null "$BASE/namespaces/default/ApiGroup/iac.chthonios.org?apiVersion=iac.chthonios.org/v1"; do sleep 2; done
npx @chthonios/context@next install --server "$BASE" --eval standalone
```

**This setup is for development only.** The server has public passwords and no roles, so anyone who can reach port 8080
can change it.

[First run](docs/first-run.md) continues from here. To load the pack into a server you already have, see
[the installer](installer/README.md).

The packages are pre-release. Use the `next` tag, because `latest` is an older version.

## What the pack contains

| Group | Vocabularies |
|-------|--------------|
| Data model | [`rdf`](rdf/index.md), [`rdfs`](rdfs/index.md), [`owl`](owl/index.md), [`xsd`](xsd/index.md) |
| Description | [`dc`](dc/index.md), [`dcterms`](dcterms/index.md), [`dcmitype`](dcmitype/index.md), [`dcam`](dcam/index.md), [`vann`](vann/index.md) |
| Concepts and labels | [`skos`](skos/index.md), [`skosxl`](skosxl/index.md) |
| People and organisations | [`foaf`](foaf/index.md), [`org`](org/index.md), [`vcard`](vcard/index.md) |
| Provenance, time and data | [`prov`](prov/index.md), [`time`](time/index.md), [`dcat`](dcat/index.md) |
| Documents and standards | [`bibo`](bibo/index.md), [`rfc`](rfc/index.md), [`bcp14`](bcp14/index.md) |
| Software delivery | [`oslc`](oslc/index.md), [`oslc-rm`](oslc-rm/index.md), [`oslc-qm`](oslc-qm/index.md), [`oslc-cm`](oslc-cm/index.md), [`oslc-config`](oslc-config/index.md), [`sdlc`](sdlc/index.md), [`eai`](eai/index.md) |
| Business architecture | [`bacm`](bacm/index.md), [`bacm-smm`](bacm-smm/index.md), [`bacm-sgy`](bacm-sgy/index.md), [`bacm-cap`](bacm-cap/index.md), [`bacm-prd`](bacm-prd/index.md), [`bacm-prc`](bacm-prc/index.md), [`bacm-cus`](bacm-cus/index.md), [`bacm-org`](bacm-org/index.md), [`bacm-vdml`](bacm-vdml/index.md) |
| Professional terms | [`togaf`](togaf/index.md), [`babok`](babok/index.md), [`pmbok`](pmbok/index.md) |
| Evidence and agents | [`eval`](eval/index.md), [`kit`](kit/index.md), [`agent`](agent/index.md), [`memory`](memory/index.md), [`commitment`](commitment/index.md), [`claim`](claim/index.md), [`lesson`](lesson/index.md) |

The [context reference](context/index.md) describes the data model and counts the kinds and Statements in each
vocabulary. An installed server serves the same page at `/iac/documents/context/index.md`.

## Documentation

| To | Read |
|----|------|
| Learn by loading the pack and adding a fact | [Tutorial: first run](docs/first-run.md) |
| Install, upgrade or remove the pack | [Installer](installer/README.md) |
| Run Chthonios and eval together | [Deployment](deploy/README.md) |
| Find Statements and follow links between them | [Query Statements](docs/query-statements.md) |
| Understand how the parts fit together | [Design](docs/design.md) |
| Understand the data model | [Context reference](context/index.md) |
| Change or add a vocabulary | [Change a vocabulary](docs/change-a-vocabulary.md) |
| Look up how Turtle becomes kinds and Statements | [Generator rules](docs/generator-rules.md) |
| Look up a file or directory | [Repository files](docs/files.md) |
| Load a server without the installer | [Load by hand](docs/load-by-hand.md) |
| Publish a version | [Release](docs/release.md) |
| Look up how evidence is scored | [Eval service](services/eval/README.md) |
| Check a graph against a profile, offline | [Graph profiles](profiles/README.md) |

Four vocabularies have a guided example: [memory](memory/examples/README.md),
[commitment](commitment/examples/README.md), [claim](claim/examples/README.md) and [lesson](lesson/examples/README.md).

## Related repositories

| Repository | Holds |
|------------|-------|
| `chthonios` | The server |
| `chthonios-context-agents` | The skills and MCP server that agents use to read and write a loaded server |
| `chthonios-context-bench` | Source material with expected results, for measuring those agents |

## License

[MIT](LICENSE). The BACM terms and definitions are OMG's, under [their own terms](bacm/index.md#source-and-copyright). The VDML terms are [based on OMG's specification](bacm-vdml/index.md#source-and-copyright).

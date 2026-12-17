# @chthonios/context

Installs the chthonios context pack on a chthonios server: the reference vocabularies (RDF, RDFS, OWL, Dublin Core, SKOS, FOAF, PROV, OWL-Time, vCard, ORG, DCAT, RFC, BCP 14, BIBO and more) as kinds, typed term resources and `Statement`s, plus the documents that describe each namespace.

Pre-release: published under the `next` tag only.

```sh
npx @chthonios/context@next            # the wizard
npx @chthonios/context@next install --server http://localhost:8080/iac
```

Nothing runs during `npm install`, and the CLI keeps no local state: the server records what was installed.

## Local releases

Local releases require Docker, Node.js 20+ and the repository Python environment. The offline tests use `.venv/bin/python` with `jsonschema` and `PyYAML`. Prepare it once from the repository root. The release script validates the profiles before changing the package version.

```sh
python3 -m venv .venv
.venv/bin/pip install jsonschema pyyaml
.venv/bin/python -I tools/validate-profiles.py
```

The npm package and the eval Docker image share a release version. From the repository root, build both locally. The release script builds the bundle, runs the installer tests (the integration tests against a disposable server) and builds the matching eval image.

```sh
version=0.1.4
installer/scripts/release.sh "$version"
(cd installer && npm pack)
```

Publish the eval image first so an installer fetched from npm can pull its matching image immediately. Publish the tested tarball under the prerelease tag.

```sh
docker push "chthonios/context-eval:$version"
npm publish "./installer/chthonios-context-$version.tgz" --access public --tag next
```

## Requirements

- Node 20 or later.
- Statement traversal with `expand=outgoing` or `expand=incoming` requires a server with list expansion support. Both install and upgrade apply the Statement index policy in every eval profile.
- A chthonios server whose document size limit allows documents of a few MB: `chthonios.service.iac.document.stores.default.max.size` (about 20,000,000). The CLI checks this and says so if it's too low. `compose` below prints a server with it set.

## Commands

| Command | Does |
|---|---|
| (none) | The wizard: server URL, what it found, what it can offer, the eval question, the plan, confirmation, progress, then `verify`. Uninstall is never offered |
| `install` | Installs on an empty server; resumes an interrupted install |
| `upgrade` | Applies this version over an older one and deletes what the new version dropped, and any generated graph view (`index.html` and the resources describing it) found in the pack's namespaces |
| `uninstall [--force]` | Without `--force`, lists what it would delete and exits 2. With it, empties the pack's namespaces and deletes its cluster-scoped entries |
| `adopt` | Records what's on a server the pack was loaded onto another way (or whose record is out of date), so that `upgrade`, `verify` and `uninstall` can manage it. See [Adopting a server](#adopting-a-server) |
| `verify` | Checks the server has every entry the installed manifest lists |
| `status` | CLI and server versions, and what an upgrade would add and remove |
| `plan install\|upgrade\|uninstall\|adopt` | What the command would do; changes nothing |
| `eval none\|standalone\|full` | Changes the eval wiring of an installed server |
| `compose [--eval]` | Prints a docker compose file to stdout: chthonios, and with `--eval` the eval service beside it on a private network (no eval port published). Save it and run `docker compose up -d`; the installer never runs Docker |

## Flags

| Flag | |
|---|---|
| `--server <url>` | The chthonios service. Default `http://localhost:8080/iac` |
| `--eval none\|standalone\|full` | Eval wiring for `install` and `upgrade`, and for `adopt`, the wiring the server already has. Default: none, or the choice already recorded on the server |
| `--force` | Allows `uninstall` |
| `--yes` | Non-interactive. Needs a command |
| `--header 'Name: value'` | Sent with every request. Repeatable. Split at the first colon |
| `--json` | Prints only the command's summary, as JSON, on stdout; the rest goes to stderr |
| `--server-image <image>` | The chthonios image `compose` uses. Default: the one the bundle was tested with |
| `--port <port>` | Published port for `compose`. Default 8080 |
| `--version`, `--help` | |

Every command except `compose`, `--version` and `--help` first prints the CLI version, the bundle hash, the server URL and the image the bundle was tested with, and checks the server is a reachable chthonios that accepts large documents.

Exit codes: 0 ok; 1 a step failed or `verify` found something missing; 2 refused without `--force`, `adopt` needs `--eval`, or a usage error; 3 already installed or at this version; 4 the server was loaded another way; 5 the pack is partly removed or an install was interrupted; 6 the server has a newer version; 7 nothing is installed; 130 cancelled in the wizard.

## What the installer will and won't touch

The installer finds out what is on a server from two things: the canary (the `rdfs-chthonios-org-v1-Class` kind) and the installed manifest (`installed-manifest.json` in the `context` namespace).

| Canary | Manifest | State |
|---|---|---|
| no | no | empty: install |
| yes | no | foreign: the pack was loaded another way (exit 4): `adopt`, then `upgrade` |
| yes | `installed` | installed: upgrade, verify, uninstall |
| no | `installed` | broken: `uninstall --force`, then install |
| any | `installing` | interrupted: `install` resumes |

`uninstall` touches only the manifest's namespaces and cluster-scoped entries. A pack namespace is the pack's, so anything in it goes too, including what eval or users wrote there. User records elsewhere that referenced pack resources are left dangling; cleaning those up is for the server's admin.

## Adopting a server

```sh
npx @chthonios/context@next plan adopt --server $BASE    # what it finds; changes nothing
npx @chthonios/context@next adopt --server $BASE
npx @chthonios/context@next upgrade --server $BASE
```

`adopt` looks for each of this pack's entries on the server and writes `installed-manifest.json` listing the ones it finds. It writes nothing else. If the server already has a manifest, what that lists and the server still has stays listed, so `upgrade` can still delete what the pack has dropped.

- It matches by name, so it can't tell whether the content is current. It records version `0.0.0`, and `upgrade` then applies the whole pack and records the real version.
- Anything else in the pack's namespaces is counted in the output but not recorded, so `upgrade` leaves it alone (generated graph views aside). That includes users' resources, and any from an older pack that this one no longer has. `uninstall --force` still empties those namespaces.
- If the server has eval Routes, say which wiring they are with `--eval standalone` or `--eval full`.

### A local development server

`upgrade` refuses the version a server already has. To apply the working tree to a development server without a new version number, from the repository root:

```sh
(cd installer && npm run bundle)
node installer/bin/chthonios-context.js adopt
node installer/bin/chthonios-context.js upgrade
```

## Eval

Eval scores evidence for Statements. Its image is `chthonios/context-eval:<package version>`. Choosing `standalone` or `full` applies the Routes for that deployment. On the full stack, the eval service's URL is the site property `chthonios.eval.uri`.

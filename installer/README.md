# @chthonios/context

Installs the chthonios context pack on a chthonios server: the reference vocabularies (RDF, RDFS, OWL, Dublin Core, SKOS, FOAF, PROV, OWL-Time, vCard, ORG, DCAT, RFC, BCP 14, BIBO and more) as kinds, typed term resources and `Statement`s, plus the documents that describe each namespace.

Pre-release: published under the `next` tag only.

```sh
npx @chthonios/context@next            # the wizard
npx @chthonios/context@next install --server http://localhost:8080/iac
```

Nothing runs during `npm install`, and the CLI keeps no local state: the server records what was installed.

## Publishing patches from main

In the npm package settings for `@chthonios/context`, add a GitHub Actions trusted publisher. Enter `craigparra` as the owner, `chthonios-context` as the repository and `npm-patch.yml` as the workflow filename. Leave the environment blank and enable direct `npm publish`. GitHub supplies a short-lived credential for the publish job. [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/)

Each push to `main` queues a release. The workflow adds its run number to the patch number in `installer/package.json`. With the current base of `0.1.0`, run 1 builds `0.1.1` and run 2 builds `0.1.2`. A failed build can leave a gap. A rerun uses the same version. The bump happens in the runner's checkout.

The build uses `installer/scripts/release.sh` to render the graph views and run the unit and real-server integration tests. The publish job sends the tested tarball to npm under `next`. Use `npm view @chthonios/context dist-tags` to check registry visibility after processing. Eval users also need the Docker image `chthonios/context-eval:<version>` published separately.

## Requirements

- Node 20 or later.
- A chthonios server whose document size limit allows documents of a few MB: `chthonios.service.iac.document.stores.default.max.size` (about 20,000,000). The CLI checks this and says so if it's too low. `compose` below prints a server with it set.

## Commands

| Command | Does |
|---|---|
| (none) | The wizard: server URL, what it found, what it can offer, the eval question, the plan, confirmation, progress, then `verify`. Uninstall is never offered |
| `install` | Installs on an empty server; resumes an interrupted install |
| `upgrade` | Applies this version over an older one and deletes what the new version dropped |
| `uninstall [--force]` | Without `--force`, lists what it would delete and exits 2. With it, empties the pack's namespaces and deletes its cluster-scoped entries |
| `verify` | Checks the server has every entry the installed manifest lists |
| `status` | CLI and server versions, and what an upgrade would add and remove |
| `plan install\|upgrade\|uninstall` | What the command would do; changes nothing |
| `eval none\|standalone\|full` | Changes the eval wiring of an installed server |
| `compose [--eval]` | Prints a docker compose file to stdout: chthonios, and with `--eval` the eval service beside it on a private network (no eval port published). Save it and run `docker compose up -d`; the installer never runs Docker |

## Flags

| Flag | |
|---|---|
| `--server <url>` | The chthonios service. Default `http://localhost:8080/iac` |
| `--eval none\|standalone\|full` | Eval wiring for `install` and `upgrade`. Default: none, or the choice already recorded on the server |
| `--force` | Allows `uninstall` |
| `--yes` | Non-interactive. Needs a command |
| `--header 'Name: value'` | Sent with every request. Repeatable. Split at the first colon |
| `--json` | Prints only the command's summary, as JSON, on stdout; the rest goes to stderr |
| `--server-image <image>` | The chthonios image `compose` uses. Default: the one the bundle was tested with |
| `--port <port>` | Published port for `compose`. Default 8080 |
| `--version`, `--help` | |

Every command except `compose`, `--version` and `--help` first prints the CLI version, the bundle hash, the server URL and the image the bundle was tested with, and checks the server is a reachable chthonios that accepts large documents.

Exit codes: 0 ok; 1 a step failed or `verify` found something missing; 2 refused without `--force`, or a usage error; 3 already installed or at this version; 4 the server was loaded another way; 5 the pack is partly removed or an install was interrupted; 6 the server has a newer version; 7 nothing is installed; 130 cancelled in the wizard.

## What the installer will and won't touch

The installer finds out what is on a server from two things: the canary (the `rdfs-chthonios-org-v1-Class` kind) and the installed manifest (`installed-manifest.json` in the `context` namespace).

| Canary | Manifest | State |
|---|---|---|
| no | no | empty: install |
| yes | no | foreign: the pack was loaded another way; the installer won't manage it (exit 4) |
| yes | `installed` | installed: upgrade, verify, uninstall |
| no | `installed` | broken: `uninstall --force`, then install |
| any | `installing` | interrupted: `install` resumes |

`uninstall` touches only the manifest's namespaces and cluster-scoped entries. A pack namespace is the pack's, so anything in it goes too, including what eval or users wrote there. User records elsewhere that referenced pack resources are left dangling; cleaning those up is for the server's admin.

## Eval

Eval scores evidence for Statements. Its image is `chthonios/context-eval:<package version>`. Choosing `standalone` or `full` applies the Routes for that deployment. On the full stack, the eval service's URL is the site property `chthonios.eval.uri`.

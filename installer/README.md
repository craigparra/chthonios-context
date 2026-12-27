# @chthonios/context

Installs the Chthonios context pack on a [Chthonios](https://github.com/craigparra/chthonios) server. The pack holds 52
vocabularies, including RDF, OWL, Dublin Core, SKOS, FOAF and PROV, as kinds, terms and `Statement`s, with a page that
describes each one.

You need Node.js 20 or later. The package is pre-release, so use the `next` tag.

## Install

```bash
npx @chthonios/context@next install --server http://localhost:8080/iac
```

The server must not have the pack yet, and it must accept documents of a few megabytes. The installer checks both
before it changes anything. Current servers accept 20,000,000 bytes. On an older one, set
`chthonios.service.iac.document.stores.default.max.size` to 20000000.

An install takes about 5 minutes. When it finishes, the installer verifies it. To check again later, run `verify`.

If an install stops partway, run the same command again. It resumes.

To answer questions instead of passing flags, run the wizard.

```bash
npx @chthonios/context@next
```

### If you have no server

Print a Compose file, start it, then install. The loop waits until the server is ready.

```bash
npx @chthonios/context@next compose --eval > compose.yml
docker compose up -d
BASE=http://localhost:8080/iac
until curl -fs -o /dev/null "$BASE/namespaces/default/ApiGroup/iac.chthonios.org?apiVersion=iac.chthonios.org/v1"; do sleep 2; done
npx @chthonios/context@next install --server "$BASE" --eval standalone
```

This runs Chthonios and the service that scores evidence. Leave out both `--eval` flags to run Chthonios alone.

Chthonios uses about 1.5 GB of memory. Its heap is limited to 1 GB, which holds the pack and a small corpus. For more
data, raise `-Xmx1g` in `compose.yml`.

> **Development only.** The server has public passwords and no roles, and Compose publishes its port on every network
> interface.

## Before you upgrade

The pack takes over a namespace for each vocabulary. Check two things on a server that has your own data.

- **Namespaces.** If you made a namespace with a vocabulary's name, such as `memory`, `commitment`, `claim` or `lesson`,
  move its contents first. An upgrade can overwrite them, and `uninstall --force` deletes them.
- **Fields.** A kind accepts any field under a prefix it does not know, such as `spec.memory`. When the pack adds that
  vocabulary, only its own fields are valid. Move yours to another prefix.

If you run eval, upgrade the pack before you replace the eval image. With an older pack, Chthonios refuses the scores that a
newer eval writes.

Then preview the upgrade and run it.

```bash
npx @chthonios/context@next plan upgrade --server http://localhost:8080/iac
npx @chthonios/context@next upgrade --server http://localhost:8080/iac
```

An upgrade deletes the entries that the new version dropped. It also deletes the `index.html` graph views that early
versions made. It keeps the server's eval setting unless you pass `--eval`.

## Change eval

Eval scores the evidence for Statements. Its image is `chthonios/context-eval`, at the same version as this package.

```bash
npx @chthonios/context@next eval standalone --server http://localhost:8080/iac
```

| Setting | Use it when |
|---------|-------------|
| `none` | There is no eval service. This is the default |
| `standalone` | Eval runs beside a single server, as `compose --eval` sets it up |
| `full` | Chthonios uses a message broker. Set its `chthonios.eval.uri` property to eval's URL |

This changes only the server's Routes and index policy. It does not start or stop the eval service.

## Adopt a server

If the pack was loaded without the installer, commands exit with code 4. Adopt the server, then upgrade it.

```bash
npx @chthonios/context@next plan adopt --server http://localhost:8080/iac
npx @chthonios/context@next adopt --server http://localhost:8080/iac
npx @chthonios/context@next upgrade --server http://localhost:8080/iac
```

`adopt` looks for each of the pack's entries by name and records the ones it finds. It changes nothing else. It cannot
tell whether their content is current, so it records version `0.0.0` and `upgrade` applies everything.

It counts other resources in the pack's namespaces but does not record them. `upgrade` leaves those alone.

If the server has eval Routes, pass `--eval standalone` or `--eval full`.

## Uninstall

> **This deletes everything in the pack's namespaces**, including what eval or other people added there.

Without `--force`, the command lists what it would delete and exits with code 2.

```bash
npx @chthonios/context@next uninstall --server http://localhost:8080/iac
npx @chthonios/context@next uninstall --server http://localhost:8080/iac --force
```

Resources in your own namespaces stay. Any that refer to the pack are left pointing at nothing.

## Commands

| Command | Does |
|---------|------|
| (none) | Runs the wizard. It never offers to uninstall |
| `install` | Installs on an empty server, or resumes an interrupted install |
| `upgrade` | Applies this version over an older one and deletes what it dropped |
| `uninstall` | Lists what it would delete. With `--force`, deletes it |
| `adopt` | Records a pack that was loaded another way |
| `verify` | Checks that the server has every recorded entry |
| `status` | Shows both versions, and what an upgrade would add and remove |
| `plan <command>` | Shows what `install`, `upgrade`, `uninstall` or `adopt` would do |
| `eval <setting>` | Sets eval to `none`, `standalone` or `full` |
| `compose` | Prints a Compose file. It does not run Docker |

## Flags

| Flag | Does |
|------|------|
| `--server <url>` | Sets the server. The default is `http://localhost:8080/iac` |
| `--eval <setting>` | Sets eval for `install` and `upgrade`, or says what `adopt` will find. For `compose`, give it alone to add the eval service |
| `--force` | Lets `uninstall` delete |
| `--yes` | Asks no questions. Needs a command |
| `--header 'Name: value'` | Adds a header to every request. Repeat it for more |
| `--json` | Prints only a JSON summary to stdout, and the rest to stderr |
| `--server-image <image>` | Sets the Chthonios image for `compose` |
| `--port <port>` | Sets the published port for `compose`. The default is 8080 |
| `--version`, `--help` | Print the version or the help |

## Exit codes

| Code | Meaning | Do |
|------|---------|----|
| 0 | It worked | |
| 1 | A step failed, or `verify` found something missing | Read the message, then run the command again |
| 2 | The command is wrong, `uninstall` needs `--force`, or `adopt` needs `--eval` | Correct the command |
| 3 | The pack is already installed, or already at this version | Nothing, or `upgrade` |
| 4 | The pack was loaded another way | [Adopt the server](#adopt-a-server) |
| 5 | An install was interrupted, or the pack is partly removed | Follow the message: `install`, or `uninstall --force` |
| 6 | The server has a newer version | Use a newer installer. It cannot downgrade |
| 7 | Nothing is installed | `install` |
| 130 | You cancelled the wizard | |

## How it knows what is installed

The installer keeps nothing on your machine. It looks on the server for one kind, `rdfs-chthonios-org-v1-Class`, and for
its own record, `installed-manifest.json` in the `context` namespace.

| Kind | Record | State |
|------|--------|-------|
| No | No | Empty |
| Yes | No | Loaded another way |
| Yes | Installed | Installed |
| No | Installed | Partly removed |
| Either | Installing | Interrupted |

## Build from source

From the repository root, `npm run bundle` in `installer/` gathers the pack into `installer/bundle/`. Then run
`node installer/bin/chthonios-context.js` in place of `npx @chthonios/context@next`.

```bash
cd installer
npm ci
npm run bundle
npm test
```

The tests also need the repository's
[Python environment](https://github.com/craigparra/chthonios-context/blob/main/docs/change-a-vocabulary.md#before-you-begin).
Maintainers publish with the
[release guide](https://github.com/craigparra/chthonios-context/blob/main/docs/release.md).

## License

[MIT](https://github.com/craigparra/chthonios-context/blob/main/LICENSE)

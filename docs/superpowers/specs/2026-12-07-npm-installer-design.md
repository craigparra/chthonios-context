# The context pack as an npm installer: design

Date: 2026-12-07. Status: proposed.

## Intent

Today the context pack is loaded by pasting the zsh sequence in `AGENTS.md` into a shell, from a clone of this repository, with a Python virtualenv. That's a maintainer's workflow. The pack's real users are chthonios admins, and developers running chthonios locally, who should never clone a `chthonios-context*` repository. Those repositories exist to build the tools; the published packages are how people use them.

The downstream experience should be an ordinary sysadmin one:

1. Run chthonios (Docker or compose).
2. `npx @chthonios/context@next`: a wizard that installs the pack on that server, or upgrades or uninstalls it.
3. Install the agent plugin the same way (`@chthonios/context-agent` or similar; a separate package and design).

Install, upgrade and uninstall must be deterministic: the same bundle version against the same server state always does the same thing, from any machine.

## Goals

- One npm package, `@chthonios/context`, that is both the bundle (the pack's files) and the installer (its `bin`). Usable as `npx @chthonios/context@<version>` with no prior step, or installed globally (`npm install -g`), with the same CLI.
- A wizard when run without arguments: it asks for the server, reads what's installed there, and offers the right action (install, upgrade, reinstall, uninstall). Every wizard answer also has a flag, so the same operations run unattended (`--yes`).
- Deterministic install, upgrade and uninstall, driven by a load plan and a manifest built at release time.
- The golden path first: install and upgrade on a server the installer manages. Uninstall is a blunt `--force` hard delete of the pack's own resources.
- Never adopt a server loaded some other way: if the pack's canary is there with no manifest, refuse, and leave that server to its admin.
- Optional wiring of the eval deployment (its Routes and Assessment index policy), as a wizard step.
- No Python, Groovy or Jena needed downstream: only Node.

## Non-goals

- Starting or managing containers. The admin runs chthonios (and eval) with Docker or compose; the installer only talks to a running server.
- Porting the maintainer build tools. The Groovy/Jena generators and `validate.py`, `subset.py`, `graph_view/render.py` stay as they are in this repository.
- Porting the eval service. It's Python in a container; its language is invisible to admins.
- The agent plugin package (`@chthonios/context-agent`): its own design, in `chthonios-context-agents`.
- Corpus loading or any other user data.
- Adopting or repairing servers loaded by hand (the `AGENTS.md` sequence, `.http`): the installer refuses them.
- Protecting user data on uninstall: no dependency scan. Uninstall deletes the pack's resources and nothing else; dangling user records are the admin's to clean up in the database.

## Anti-goals

These would make it a failure even if it worked:

- An uninstall or upgrade that deletes anything not in the pack's manifest.
- Behaviour that depends on the machine it runs from (a local state file, the npx cache's contents): the server is the only state.
- A load order that lives in installer code, so a new vocabulary needs a CLI change.
- Touching a server during `npm install` (no postinstall hooks that apply anything).

## Constraints

- **Versioning.** Pre-release semver `0.major.minor` (e.g. `0.3.1`), published under the npm `next` dist-tag. No `1.x` and no `latest` until the user decides. The repositories' local `v1.0.0` tags are not pushed.
- **Runtime.** Node 20 or later (built-in `fetch`, no native dependencies). Developers here have Node 24.
- **The server's limits**, as `AGENTS.md` records them:
  - Applies of about 1,000 documents or more outlast the 60-second reply and return 504, possibly partway: apply in batches, then list and re-apply what's missing (what `tools/apply.py` does). Kinds are large: 10 per request.
  - Documents of a few MB need `chthonios.service.iac.document.stores.default.max.size` raised (the default profile and `deploy/compose.yml` set 20,000,000; the code default is 50,000).
  - Kind names collide across groups: always give `apiVersion`. Names match case-insensitively.
  - Routes are deleted and created, never updated (`deploy/apply-eval.sh` explains why).
- **No auth today.** The install path uses no credentials. The CLI should still accept a header or token option so it doesn't need a breaking change when the server gains auth.
- **The pack is about 13,000 resources** (11,000 of them Statements) and about 40 MB uncompressed; it compresses well. It fits in an npm tarball.

## Approaches

Considered:

1. **A load plan built at release time, run by a small engine (chosen).** A Node build script in this repository produces `bundle/`: the files to apply and upload, the pre-rendered graph views, `plan.json` (the ordered steps) and `manifest.json` (every resource and document the plan creates). The CLI is a generic engine: it executes the plan, diffs manifests to upgrade, and runs the plan in reverse to uninstall. Load order is data checked at build time; a new vocabulary is a regeneration, not a code change. Costs more upfront (the build script, the step runner).
2. **A direct port.** The CLI hardcodes the `AGENTS.md` sequence in JavaScript and records a manifest as it applies. Fastest to first working install, but the load order lives in code, the manifest exists only after a successful install, and upgrade diffs and the uninstall dependency scan are harder to make deterministic. Rejected for those reasons.
3. **A server-side package.** Ship the bundle as one resource the server applies itself. chthonios has no such mechanism; it would mean server changes. Dropped.

Also decided in conversation:

- **Scope of the Python migration: the install path only.** Node replaces `tools/apply.py`, `tools/views.py --publish`, the `curl` upload loops and `deploy/apply-eval.sh` for downstream users. Maintainer tools and the eval service stay in Python.
- **Golden path only (revised from an earlier "refuse and report" uninstall).** Install and upgrade are the product. A server with the canary and no manifest is refused. Uninstall needs `--force` and hard-deletes exactly the manifest's entries; there is no dependency scan.
- **npx as the entry point**, with global install as an option, rather than a separate install-then-run step.

## Design

### Where it lives

A new directory in this repository, `installer/`, holding the npm package (`package.json` with `"name": "@chthonios/context"` and a `bin`), its source, its tests, and the bundle build script. The bundle is built into `installer/bundle/` (gitignored) and included in the published tarball. Building in this repository means each published bundle comes from the commit that generated it.

### The bundle

`installer/bundle/` contains:

- The files the plan applies and uploads, copied from the repository at their repository paths (`<ns>/statements.yaml`, `default/...`, `<ns>/index.md`, `<ns>/index.ttl`, `rfc/rfc-bcp14-example.ttl`, `context/status.yaml`, `eval/gates.yaml`, `deploy/eval/assessment-index-policy.yaml`).
- The graph views, pre-rendered: `<ns>/index.html` and `<ns>/view.yaml` per namespace.
- The eval Routes, pre-rendered for each deployment profile: `eval/routes-standalone.yaml`, `eval/routes-full.yaml` (from `deploy/eval/routes.yaml.tmpl` with `standalone.env` and `full.env`).
- `plan.json` and `manifest.json` (below), plus `bundle.json`: the pack version, the git commit, and a content hash of the bundle.

### The plan (`plan.json`)

An ordered list of steps that is the `AGENTS.md` sequence, made explicit, with the `$^VOCABS` loops expanded at build time. Step types:

- `apply`: a list of files and a batch size (default 150; 10 for kinds), with list-and-re-apply verification afterwards.
- `upload`: a document file, its content type, and its target (`/documents/<ns>`).
- `routes`: delete then create the named Routes (eval only).

Each step has an id, a phase name (the `AGENTS.md` step it came from: statement kind, namespaces, value schemas, kinds, typed resources, status and statements, documents, graph views), and an optional condition (`eval != none`). The vocabulary list comes from one source at build time (today it's duplicated in `AGENTS.md`, `README.md` and `.http`); the build script fails if a vocabulary directory with an `index.ttl` isn't in it.

### The manifest (`manifest.json`)

Every resource the plan creates, as `(apiVersion, kind, namespace or null for cluster-scoped, name)`, and every document it uploads, as `(namespace, filename)`. Each entry records the step that creates it, so uninstall can delete in reverse plan order. Everything in it is the pack's, including the `context.chthonios.org/v1` `Statement` kind and its index policies, and is deleted on uninstall.

### Not in the pack: the server's own core resources

A fresh chthonios server seeds its own core resources (`ResourceInitialiser` in chthonios's `api-iac`): on an empty database it creates the `chthonios` Cryptograph, then loads, in order, the API groups, the iac value schemas, the `iac-system` namespace, the aliases, the log policies (`seven-days`, `one-month`, `six-months`, `one-year`, `seven-years`) and the `Event` index policy. The pack neither applies nor deletes any of these. `AGENTS.md` step 1 (`default/ApiGroup`, `default/ResourceSchema`, `default/ResourceIndexPolicy/Event.yaml`, `default/ResourceLogPolicy`) is dropped from the plan. The pack's log policy file also defines `ten`, `one-hundred`, `one-thousand` and `ten-thousand`, which the server doesn't seed and nothing in the pack uses; they go too. The pack's plan starts with its own schemas, then the `Statement` kind.

### The pack's own schemas, beside the server's

The server's seeded rules stay tight. The pack's terms need looser ones: names with `_` and up to 128 characters (`MUST_NOT`, `version-1_2`), and references whose `apiVersion` and `namespace` may be null. Rather than change the seeds, the pack ships three schemas of its own, side by side with them, and its kinds reference those:

| Schema | Differs from the seed |
|---|---|
| `iac-chthonios-org-v1-dns-label-rfc-1123-context` | `_` allowed; `maxLength` 128 |
| `iac-chthonios-org-v1-Metadata-context` | `name` uses the `-context` label |
| `iac-chthonios-org-v1-ResourceReference-context` | `name` uses the `-context` label; `apiVersion` and `namespace` nullable (`{type: "null"}`) |

They're hand-written in `default/ResourceSchema/context.yaml`, applied by the plan's first step, and deleted on uninstall like the rest of the pack. The generator, `rdfs/schemas.yaml` and the `Statement` kind reference `Metadata-context` and `ResourceReference-context`. `default/ResourceSchema/index.yaml` is an exact copy of the server's seed, kept only for offline validation and never applied.

### The canary

One resource that only the pack creates, and that every way of loading it (this installer, the `AGENTS.md` sequence, `.http`) creates: the CustomResourceDefinition `rdfs-chthonios-org-v1-Class` (*designer's call*; named in `bundle.json`). It tells the CLI whether the pack is on a server, independent of the manifest:

| Canary | Manifest | Meaning | install | upgrade | uninstall |
|---|---|---|---|---|---|
| absent | absent | empty server | runs | refuses: nothing installed | refuses: nothing installed |
| present | present | managed by the installer | refuses if same or newer version (offer upgrade) | runs if older; refuses a downgrade | runs with `--force` |
| present | absent | loaded another way | **refuses**: the admin manages this server | refuses | refuses |
| absent | present | broken (partial uninstall, or hand deletion) | refuses, and says to finish with `uninstall --force` | refuses | runs with `--force` |

### The CLI

`chthonios-context` (the package's `bin`), run as `npx @chthonios/context@next [command] [flags]`.

Commands:

- *(none)*: the wizard.
- `status`: which pack version the server has (from its manifest), which version this CLI carries, and what an upgrade would change.
- `install`, `upgrade`, `uninstall`: as below.
- `plan`: print what a command would do, without doing it (a dry run).
- `verify`: check that every manifest entry is on the server (the `AGENTS.md` step 10 check, made exact).
- `eval none|standalone|full`: change the eval wiring on an installed server.
- `compose [--eval]`: print a compose file for chthonios (and eval).

Flags: `--server <url>` (default `http://localhost:8080/iac`), `--eval standalone|full|none`, `--force`, `--yes`, `--header 'Name: value'` (repeatable, for future auth), `--json` (machine-readable output).

Before doing anything, every command prints the CLI's version and the server's installed version.

### The wizard

1. Server URL (default `http://localhost:8080/iac`). Checks it's reachable and that the document size limit is high enough. If the limit is too low, stops and explains the setting.
2. Reads the canary and the installed manifest, and says what it found (the four cases in "The canary").
3. Offers only what that case allows: install on an empty server, upgrade from an older version. A server loaded another way gets an explanation and no action. Uninstall is not offered by the wizard; it's a command (`uninstall --force`).
4. For install or upgrade: "Is the eval service running beside this server?" (no / standalone compose / full stack).
5. Shows the plan summary (counts per phase, removals for an upgrade) and asks for confirmation.
6. Runs it, with progress per phase, and finishes with `verify`.

### Install

Runs the plan in order. Each `apply` step batches, then lists each kind in each namespace it touched and re-applies what's missing once (as `tools/apply.py` does). A step that still has missing resources stops the install with a report. Every step is idempotent, so rerunning `install` resumes. When all steps succeed, the CLI writes the installed manifest to the server (below), and runs `verify`.

### Upgrade

Diffs the server's installed manifest against the bundle's:

- Entries only in the old manifest are removals.
- The new plan runs in full (applies are idempotent; unchanged resources are rewritten), then the removals are deleted in reverse plan order, without a dependency check (*designer's call*, consistent with uninstall).
- The installed manifest is replaced last.

The plan summary before confirmation lists the removals. Downgrade (a server newer than the CLI) is refused.

### Uninstall

Not part of the wizard, and never offered as a default. `uninstall` without `--force` prints what it would delete (counts per phase and kind) and exits non-zero. With `--force`:

1. Read the installed manifest (see the canary table for when it refuses).
2. For each pack namespace, `context` last (its installed manifest is kept until its own namespace delete), and all of them before any CRD goes: empty it in pages (`DELETE /namespaces/<ns>/<kind>?apiVersion=...&limit=...` per kind found there, repeated until empty, each page well inside the 60-second reply), then `DELETE /namespaces/<ns>`, which removes what's left and the `Namespace` resource (*designer's call*: the namespace delete handles one page of the database query limit, 1,000 by default, and would otherwise leave the rest orphaned).
3. Delete the cluster-scoped entries (the CRDs, the reference value schemas) in reverse plan order. Deleting a CRD leaves instances of its kind in other namespaces; those are user data, and stay. The server then can't list or delete a namespace that holds such instances (it answers 400), which is why every pack namespace is emptied before the CRDs go. A user namespace holding pack-kind instances is in the same position after uninstall: the admin cleans it up in the database, or reinstalls the pack first.
4. Delete the installed manifest last, so an interrupted uninstall can be rerun.

A pack namespace is the pack's: anything in it goes with it, including what eval or users wrote there (Assessments in `eval`, sample data in `context`). Nothing in any other namespace is touched. User Statements and other records that referenced pack resources are left dangling, for the admin to clean up in the database.

### The installed manifest on the server

The bundle's `manifest.json`, plus the pack version, the bundle hash, the eval option chosen and the install time, uploaded as a document in the `context` namespace (for example `/documents/context/installed-manifest.json`). A document rather than a resource because it lists about 13,000 entries. This is the only install state; the machine running the CLI keeps none.

### The eval deployment, downstream

`deploy/compose.yml` builds the eval image from `services/eval`, which a downstream admin can't do. This plan covers both halves of eval downstream: the image, and the wiring.

**The image.** Published to Docker Hub as `chthonios/context-eval:<pack version>` (the `chthonios` Docker Hub account is reserved), with the same `0.major.minor` version as the npm package, so a pack version names exactly one eval image. Built and pushed by hand alongside each npm release, after the eval tests. `deploy/compose.yml` and the k8s manifests switch from the local `chthonios/eval:dev` name to `chthonios/context-eval`. (The server image moves to `chthonios/chthonios` later; until then it stays `craigparra/chthonios`.)

**The compose file.** `chthonios-context compose [--eval]` prints a compose file to stdout: chthonios with the document size limit set, and with `--eval` the eval service beside it on a private network (eval unpublished, as in `deploy/compose.yml`). It pins the eval image to the CLI's own version, and the chthonios image to the tag in `bundle.json` (overridable with `--server-image`). The admin saves it and runs `docker compose up -d`; the installer still never runs Docker.

**The wiring.** Part of install and upgrade, chosen in the wizard ("Is the eval service running beside this server? no / standalone / full stack") or with `--eval none|standalone|full`:

- The Routes are pre-rendered for both profiles in the bundle. They're manifest entries in the `eval` namespace, with the Assessment index policy, in a plan step conditioned on `eval != none`.
- Routes are deleted and created on every install and upgrade, never updated (see `deploy/apply-eval.sh`).
- The choice is recorded in the installed manifest, so an upgrade repeats it without asking.
- `chthonios-context eval none|standalone|full` changes the wiring on an installed server later (eval started after the pack, or moved to the full stack), and updates the installed manifest.
- On the full stack, the eval service's URL is the site property `chthonios.eval.uri`; the wizard says so.

### Server compatibility

`bundle.json` records the chthonios image tag the bundle was built and tested against; the CLI prints it beside the server URL. It doesn't block on a mismatch: chthonios has no version endpoint the CLI could check (*designer's call*).

### Release build

`npm run bundle` in `installer/`:

1. Reads the vocabulary list and the generated files from the repository.
2. Renders the graph views. Today `tools/views.py` renders them from a running server's Statements, so the release build loads the pack into a throwaway chthonios container (as `deploy/e2e.sh` already does) and renders with `tools/graph_view/render.py`. Python is acceptable here: it's the maintainer side.
3. Renders the eval Routes for each profile.
4. Writes `plan.json`, `manifest.json` and `bundle.json`, and fails if any manifest entry's file is missing or any vocabulary isn't in the plan.

Publishing is `npm publish --tag next` from `installer/`, after the bundle build and the tests, run by hand on a maintainer's machine for now; CI later (*designer's call*). `bundle.json`'s content hash lets a rebuild be checked against a published bundle.

### Server behaviour, as checked

Checked on 2026-12-07 against a throwaway `craigparra/chthonios:unstable` container:

- A fresh server seeds the core resources above.
- Deleting a CRD (`DELETE /namespaces/default/CustomResourceDefinition/<name>?apiVersion=iac.chthonios.org/v1`) deletes only the CRD. Its instances stay in the database: they're unreadable while the kind is gone, and readable again when it's re-created.
- `DELETE /namespaces/<ns>` deletes the resources and documents in the namespace, then the `Namespace` resource. Images before chthonios commit `f3c5e64` ("Fix delete namespace") answered 404 and left the `Namespace` resource; the installer requires an image with that fix, and `bundle.json` pins one. It deletes only one page of contents (the database query limit, 1,000 by default), so the installer empties namespaces in pages first (see "Uninstall").
- A document is an `iac.chthonios.org/v1` `Document` resource: `DELETE /namespaces/<ns>/Document/<filename>?apiVersion=iac.chthonios.org/v1` removes it, and re-uploading the same filename replaces it in place. The installed manifest relies on both.
- An apply that holds a CRD and instances of its kind fails with 400: the kind must exist before the request. The plan already applies kinds before instances.
- A namespace's contents are listed at `GET /namespaces/<ns>/-/resources?limit=&offset=` (`GET /namespaces/<ns>` answers 405); its `metadata.count` is always 0, so only `spec.items` is used.
- Once a CRD is deleted, listing or deleting a namespace that still holds instances of its kind answers 400.

### What changes in this repository

- `AGENTS.md`'s "Loading into a fresh, empty service" becomes `npx @chthonios/context@next install --server $BASE`, with the zsh sequence kept for maintainers until the installer is proven, then removed.
- `deploy/apply-eval.sh` becomes `npx @chthonios/context@next eval standalone`.
- `deploy/compose.yml` and `deploy/k8s/` use `chthonios/context-eval`.
- `tools/apply.py` and `tools/views.py --publish` stay for maintainer use until the installer covers them.

## Left to the builder

- The prompt library (e.g. `@clack/prompts`), the YAML parser, and the test framework.
- The exact `plan.json` and `manifest.json` schemas, and whether the bundle stores YAML as is or pre-split into batches.
- Progress output and the `--json` format.
- Whether re-running `install` on a half-finished install (canary present, no manifest yet, because the manifest is written last) needs a resume marker. A crash mid-install currently lands in "loaded another way" and is refused; the builder should write an in-progress marker first (for example the manifest with `state: installing`) so a rerun resumes.
- The CLI's exit codes (non-zero on any refusal or missing resource).

---
okf_version: "0.3"
type: Reference
title: The kit namespace (what agents load from the server)
description: The chthonios vocabulary for the skills, hook handlers and persona profiles that agents load from the server, their immutable versions, and which version of each is released.
tags: [kit, skills, hooks, personas, versions, releases, provenance, vocabulary, namespace, chthonios]
status: draft
---

Part of the [chthonios context reference](../context/index.md). The vocabulary is [`index.ttl`](index.ttl), with the namespace `https://chthonios.org/ns/kit#` (version `1.0.0`).

The kit is what agents load from the server to do their work: skills with their scripts, hook handlers and persona profiles. `kit` defines how they are described, versioned and released. The pack defines the kit and ships none of its content. The content is published to the server, into the reserved namespace `context-kit`.

The tools `publish_skill`, `release_skill`, `find_skills` and `load_skill`, in the `chthonios-context` MCP server of the package `@chthonios/context-agents`, publish, release, find and load the kit. This page describes the model and the rules they follow.

A loaded skill is instructions that agents follow, and its scripts run with the user's access. [Permissions](#permissions) says who can write it.

# The model

| Kind | What it is | Its `spec` |
|---|---|---|
| `Item` (⊑ `prov:Plan`) | The parent of `Skill`, `HookHandler` and `PersonaProfile`. Something an agent can load from the server | The same as its subclasses, below |
| `Skill` (⊑ `kit:Item`) | Instructions for one kind of task, with any scripts and reference files they use | `dcterms.title`, `dcterms.description` (a first summary) |
| `HookHandler` (⊑ `kit:Item`) | A script that runs when an event happens in an agent's session | `dcterms.title`, `dcterms.description` |
| `PersonaProfile` (⊑ `kit:Item`) | Instructions for an agent acting as a persona | `dcterms.title`, `dcterms.description`, `kit.persona` (an `sdlc:Persona`) |
| `Version` (⊑ `prov:Plan`) | One immutable version of an item | `dcterms.description` (the description at that version), `dcterms.isVersionOf` (its item), `prov.wasRevisionOf` (the version it changed), `kit.sequence`, `kit.contentHash`, `kit.manifest`, `kit.main`, `kit.change`, `kit.requires` (an item), `kit.runtime`, `kit.event`, `kit.matcher` |
| `Release` (⊑ `prov:Entity`) | Which version of an item agents load by default, named after the item | `kit.releases` (a `Version`), `kit.previous` (a `Version`), `kit.reason` |

An item is only an identity. Its content is in its versions, and agents find an item by the description of its released version. The item's own description is only a first summary.

An item's name is unique in `context-kit` across skills, hook handlers and persona profiles, ignoring case, because versions and releases are named after the item alone. Publishing refuses a name that an item of another kind has.

An item's name is lower-case letters and digits in words joined by single hyphens (`^[a-z0-9]+(-[a-z0-9]+)*$`), at most 60 characters. The tools drop a leading `chth-ctx-` from a name, so `chth-ctx-ingest` is the item `ingest`, and a stored item never has that prefix: readers refuse it. Document names are compared ignoring case too, so two paths that differ only in case give the same document name and publishing refuses them.

`kit.event` and `kit.matcher` are for the versions of a hook handler: the event it handles (`SessionStart`, `UserPromptSubmit`, `PreToolUse`, `PostToolUse` or `Stop`) and, on a tool event, a regular expression for the names of the tools it applies to. Without a matcher, it applies to every tool. They are on the version, so changing them takes a release. `kit.runtime` names the commands the version's scripts need on the user's path, other than `node`, such as `python3`.

# Versions and releases

A version never changes. A change is a new version. `dcterms.isVersionOf` links a version to its item, and `prov.wasRevisionOf` to the version it changed. `kit.sequence` is one more than the sequence of the version it revises, and starts at 1. A version that merges others is one more than the highest sequence among the versions it revises. Branches are allowed: two revisions of the same version get the same number, so the name identifies a version, not the sequence.

Agents load the version that the item's `Release` points to. `Release` is a kind of its own, with the item's name, so that releasing can be permitted separately from publishing. It records the version released (`kit.releases`), the one released before it (`kit.previous`) and why (`kit.reason`). An item is retired by setting `owl.deprecated` to true on its `Release`. Finding and loading by the item's name skip it. A retired version still loads when its own name is given.

## The content hash

`kit.contentHash` is the SHA-256, in lower-case hex, of what defines the version. To compute it, build one JSON object with these keys, and leave out any key the version doesn't have:

| Key | Value |
|---|---|
| `description` | The text of the version's own `dcterms.description`, without its language. This is not the item's description |
| `event` | The event, for a hook handler |
| `files` | A list with one object for each file, with the keys `path` and `sha256` (the SHA-256 of the file's bytes), sorted by path, by code point (so `SKILL.md` comes before `scripts/diff.js`) |
| `main` | The path of the main file |
| `matcher` | The matcher, for a hook handler |
| `requires` | A list of `<Kind>/<name>` for each required item, where the kind is `Skill`, `HookHandler` or `PersonaProfile` and the name is an item name, sorted by code point. It is always a list, even for one item |
| `runtime` | A list of the runtime commands, sorted by code point. It is always a list, even for one command |

`description`, `event`, `main` and `matcher` each hold exactly one value, and publishing refuses more. `requires` and `runtime` have no duplicates, and an empty list is left out like an absent key. Text is hashed as it is, without trimming. A file's `path` is relative, uses `/`, and has no `.` or `..` segment. Write the object as compact JSON: UTF-8, with no spaces, and keys sorted by code point at every level. Hash those bytes.

Strings use the standard short JSON escapes (`\"`, `\\`, `\n`, `\r`, `\t`, `\b`, `\f`). Other control characters below U+0020 are written as `\u00xx` in lower-case hex. `/` isn't escaped, and everything else, U+007F and above included, is written as it is. `JSON.stringify` in Node gives this form, and so does Python's `json.dumps(..., ensure_ascii=False, separators=(',', ':'), sort_keys=True)`.

Readers also check the following, and refuse a version that breaks one:

- A path has no empty segment, no backslash and no NUL, and no file lies inside another file's path (compared ignoring case).
- Text is well-formed Unicode.
- The description and the change note aren't empty.
- `main` is one of the files.
- A hook handler has one of the five events. Only `PreToolUse` and `PostToolUse` take a `matcher`, which must be a valid regular expression. Other kinds have neither.
- `runtime` entries use only `A-Z a-z 0-9 . _ + -`.

Some things are left out on purpose:

- **Document names.** A document's name contains the version's name, which ends in the first 12 characters of the hash. Hashing it would make the hash depend on itself. The path and the file's SHA-256 already say what is in each file.
- **The sequence, the change note and the revised version.** They describe where a version sits in its history, not what it contains.

A version is named `<item>-<first 12 characters of its content hash>`. Publishing identical content gives the same hash and so the same name, which is the version that already exists. Two agents who revise the same version at the same time get two different names, so neither overwrites the other.

# Where the kit lives

Everything is in one reserved namespace, `context-kit`. It has no parent link, so a write grant on `context` doesn't reach it. It isn't a corpus: `DISCOVER.md` doesn't list it, and `index_corpus` refuses it.

A version's files are documents in that namespace. A document's name is the version's name, then the file's path with `/` written as `--`. The version's `kit.manifest` is JSON that lists each file: its path, the document that holds it and its SHA-256. The manifest is the authority on paths, so a reader doesn't have to turn a document name back into a path. Publishing refuses two paths that give the same document name, such as `a/b.md` and `a--b.md`. For the version `reconcile-acb7b910852d` of the skill `reconcile`:

```json
{"files": [
  {"path": "SKILL.md", "document": "reconcile-acb7b910852d--SKILL.md", "sha256": "54e2c1173da9bb3baffd49f567d30d24d17b9873be6f7f0befea6afb1bab46ec"},
  {"path": "scripts/diff.js", "document": "reconcile-acb7b910852d--scripts--diff.js", "sha256": "64b8bd9fdcb146c7f128baff119a78958edac5e44f11607958a0a1abab764a76"}
]}
```

Publishing goes in this order: upload the documents, read them back, then write the `Version`. A failed publish can leave stray documents, but never a version that points at missing files. A retry reuses a stray document whose SHA-256 matches.

The manifest holds no file mode, so a loaded script is run through its interpreter, not as an executable.

[`examples/example.yaml`](examples/example.yaml) is a worked example of a skill with two versions and a release, a hook handler version and a persona profile. It isn't loaded with the pack.

# Permissions

chthonios leaves a kind open until a role binding covers it. Without a binding, anyone who can reach the server can write to it. Two grants matter. As with corpora, nothing creates them for you:

| Who | In `context-kit` |
|---|---|
| Anyone who improves the kit | `create` on `Document`, `Version` and the item kinds. No `update` or `delete` |
| Whoever releases | Also `create` and `update` on `Release` |

Because a version never changes, publishing needs no `update` or `delete`. Only a release is updated, and that is the second grant. The server matches kind names exactly, so a role must name `Release`, not `releases`, with its verbs in lower case: a mistake leaves the kind open without a warning.

# Where it fits

Items and versions are `prov:Plan`s, as [`eval:Method`](../eval/index.md) and `eval:Heuristic` are: each is a description of how something is done. A `Release` is a `prov:Entity`. A persona profile refers to an [`sdlc:Persona`](../sdlc/index.md) with `kit.persona`. Provenance terms are in [PROV](../prov/index.md).

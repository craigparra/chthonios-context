# Kit Vocabulary Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The context pack defines the kinds that hold agent skills, hook handlers, persona profiles, their versions and their releases.

**Architecture:** A new vocabulary, `kit`, written by hand as Turtle and run through the existing pipeline, which generates its kinds, typed terms and Statements. Every other vocabulary's kinds are regenerated too, because each kind has a closed group for every loaded vocabulary.

**Tech Stack:** Turtle, Groovy generators, Jena `riot`, Python 3.12 (`.venv`), Node 20 for the installer tests.

**Spec:** `chthonios-context-agents/docs/superpowers/specs/2026-12-13-agent-kit-design.md`, sections "Vocabulary" and "On the server".

## Global Constraints

- Work in the `chthonios-context` repository, from its root, on a branch `kit-vocabulary`.
- **Start from a clean tree.** It holds about 100 uncommitted changes of the owner's. If `git status --short` lists any tracked change, stop and ask the owner to commit first.
- Never edit a generated file by hand: `CustomResourceDefinitions.yaml`, `ref-schemas.yaml`, `classes.yaml`, `properties.yaml`, `instances.yaml`, `statements.yaml`, `resources.yaml`.
- The namespace IRI is `https://chthonios.org/ns/kit#`, the API group `kit.chthonios.org/v1`, the version `1.0.0`.
- `index.md` files are served to readers. They hold no planning or build information.
- Don't apply or upload anything to a server without the owner's agreement.

## Review Focus

1. A `Release` that points at an item instead of a version. It must be rejected, or agents would load nothing. (Task 1)
2. A misspelt property, such as `kit.manifst`. It must be rejected, not stored silently. (Task 1)
3. `event` or `matcher` written on the `HookHandler` instead of its `Version`. It must be rejected, because it would change a released handler without a release. (Task 1)
4. An existing vocabulary's kinds changing by more than the new `kit` group when regenerated. The change must be caught before it's committed. (Task 1)
5. A server that already has the pack. The upgrade must add `kit` and leave the server's own `context-kit` content alone. (Task 2)

---

### Task 1: The vocabulary

**Files:**
- Create: `kit/index.ttl`, `kit/examples/example.yaml`
- Modify: `vocabularies.yaml`, `tools/prefixes.yaml`, `default/Namespace/index.yaml`, `tools/validate.py`, `installer/test/plan.test.js:11-16`
- Generated: `kit/*.yaml`, and every vocabulary's `CustomResourceDefinitions.yaml` and `ref-schemas.yaml`

**Interfaces:**
- Produces, in `kit.chthonios.org/v1`: the kinds `Item`, `Skill`, `HookHandler`, `PersonaProfile`, `Version` and `Release`. Their `spec.kit` properties:

| Kind | Properties |
|---|---|
| `PersonaProfile` | `persona` |
| `Version` | `sequence`, `contentHash`, `manifest`, `main`, `change`, `requires`, `runtime`, `event`, `matcher` |
| `Release` | `releases`, `previous`, `reason` |

- [ ] **Step 1: Check the starting point**

Run README "Pipeline" steps 1 to 4 with no other change, then `git status --short`.
Expected: no generated file changes, and `validate.py` prints no `UNEXPECTED`. If a file does change, stop and report it: later differences couldn't be told apart.

- [ ] **Step 2: Write the failing tests**

In `installer/test/plan.test.js`, rename the first test to `readVocabularies returns the 32 vocabularies in order`, expect a length of 32, and expect the last four to be `['togaf', 'babok', 'pmbok', 'kit']`.

Create `kit/examples/example.yaml`, with everything in the namespace `context-kit`:
- A `Skill` named `reconcile` with a `dcterms.title` and `dcterms.description`.
- A `Version` named `reconcile-4f1c09ab77de` with `dcterms.isVersionOf` the skill, `kit.sequence: 1`, `kit.main: SKILL.md`, `kit.contentHash`, `kit.change`, `kit.requires` the skill `ingest`, and `kit.manifest` holding the JSON from the spec with real 64-character hashes.
- A second `Version` named `reconcile-9d20e5c4b1aa` with `prov.wasRevisionOf` the first and `kit.sequence: 2`.
- A `Release` named `reconcile` with `kit.releases` the second version, `kit.previous` the first, and `kit.reason`.
- A `HookHandler` named `note-tool-failures`, and its `Version` with `kit.event: PostToolUse` and `kit.matcher: Bash`.
- A `PersonaProfile` named `reviewer` with `kit.persona` an `sdlc` `Persona` named `reviewer`.

In `tools/validate.py`, add `"kit/examples/example.yaml"` to the list passed to `check_file`, and these checks after the `BIBO, EVAL` block:

```python
KIT = "kit.chthonios.org/v1"
def kref(kind, name): return {"namespace": "context-kit", "apiVersion": KIT, "kind": kind, "name": name}
check("a kit Release of a Version", mk(KIT, "Release", "r", "context-kit", {"kit": {"releases": kref("Version", "v")}}))
check("negative: a kit Release of a Skill", mk(KIT, "Release", "r", "context-kit", {"kit": {"releases": kref("Skill", "s")}}), False)
check("a kit Version that requires a Skill (a subclass of Item)", mk(KIT, "Version", "v", "context-kit", {"kit": {"requires": kref("Skill", "s")}}))
check("negative: a misspelt kit property", mk(KIT, "Version", "v", "context-kit", {"kit": {"manifst": "{}"}}), False)
check("negative: an event on a HookHandler", mk(KIT, "HookHandler", "h", "context-kit", {"kit": {"event": "Stop"}}), False)
```

- [ ] **Step 3: Run them**

Run: `(cd installer && npm test)`. Expected: the vocabulary count test fails, with 31 instead of 32.
Run: `.venv/bin/python -I tools/validate.py .`. Expected: `KeyError: ('kit.chthonios.org/v1', 'Release')`.

- [ ] **Step 4: Write `kit/index.ttl`**

```turtle
PREFIX dcterms: <http://purl.org/dc/terms/>
PREFIX kit:     <https://chthonios.org/ns/kit#>
PREFIX owl:     <http://www.w3.org/2002/07/owl#>
PREFIX prov:    <http://www.w3.org/ns/prov#>
PREFIX rdfs:    <http://www.w3.org/2000/01/rdf-schema#>
PREFIX sdlc:    <https://chthonios.org/ns/sdlc#>
PREFIX vann:    <http://purl.org/vocab/vann/>
PREFIX xsd:     <http://www.w3.org/2001/XMLSchema#>

<https://chthonios.org/ns/kit>
    a owl:Ontology ;
    dcterms:title "Agent kit vocabulary" ;
    dcterms:description "What agents load from the server to work: skills with their scripts, hook handlers and persona profiles, their immutable versions, and which version of each is released." ;
    vann:preferredNamespacePrefix "kit" ;
    vann:preferredNamespaceUri "https://chthonios.org/ns/kit#" ;
    owl:versionInfo "1.0.0" .

# Items

kit:Item a owl:Class ;
    rdfs:subClassOf prov:Plan ;
    rdfs:label "kit item" ;
    rdfs:comment "Something an agent can load from the server. It is only the identity: its content is in its versions." .

kit:Skill a owl:Class ;
    rdfs:subClassOf kit:Item ;
    rdfs:label "skill" ;
    rdfs:comment "Instructions for one kind of task, with any scripts and reference files they use." .

kit:HookHandler a owl:Class ;
    rdfs:subClassOf kit:Item ;
    rdfs:label "hook handler" ;
    rdfs:comment "A script that runs when an event happens in an agent's session." .

kit:PersonaProfile a owl:Class ;
    rdfs:subClassOf kit:Item ;
    rdfs:label "persona profile" ;
    rdfs:comment "Instructions for an agent acting as a persona." .

kit:persona a owl:ObjectProperty ;
    rdfs:label "persona" ;
    rdfs:comment "The persona the profile tells an agent how to act as." ;
    rdfs:domain kit:PersonaProfile ; rdfs:range sdlc:Persona .

# Versions

kit:Version a owl:Class ;
    rdfs:subClassOf prov:Plan ;
    rdfs:label "kit version" ;
    rdfs:comment "One version of an item (dcterms:isVersionOf), with the version it changed (prov:wasRevisionOf). Immutable: a change is a new version." .

kit:sequence a owl:DatatypeProperty ;
    rdfs:label "sequence" ;
    rdfs:comment "One more than the sequence of the version it revises, starting at 1. Two revisions of the same version share a number, so the name identifies a version, not this." ;
    rdfs:domain kit:Version ; rdfs:range xsd:integer .

kit:contentHash a owl:DatatypeProperty ;
    rdfs:label "content hash" ;
    rdfs:comment "SHA-256, in lower-case hex, of the version's manifest." ;
    rdfs:domain kit:Version ; rdfs:range xsd:string .

kit:manifest a owl:DatatypeProperty ;
    rdfs:label "manifest" ;
    rdfs:comment "The version's files as JSON: each one's path, the document that holds it and its SHA-256." ;
    rdfs:domain kit:Version ; rdfs:range xsd:string .

kit:main a owl:DatatypeProperty ;
    rdfs:label "main file" ;
    rdfs:comment "The path of the file to start from: the instructions of a skill or persona profile, or the script of a hook handler." ;
    rdfs:domain kit:Version ; rdfs:range xsd:string .

kit:change a owl:DatatypeProperty ;
    rdfs:label "change" ;
    rdfs:comment "What this version changed, and why." ;
    rdfs:domain kit:Version ; rdfs:range xsd:string .

kit:requires a owl:ObjectProperty ;
    rdfs:label "requires" ;
    rdfs:comment "Another item this version needs to do its work." ;
    rdfs:domain kit:Version ; rdfs:range kit:Item .

kit:runtime a owl:DatatypeProperty ;
    rdfs:label "runtime" ;
    rdfs:comment "A command the version's scripts need on the user's path, other than node, such as python3." ;
    rdfs:domain kit:Version ; rdfs:range xsd:string .

kit:event a owl:DatatypeProperty ;
    rdfs:label "event" ;
    rdfs:comment "For a hook handler, the event it handles: SessionStart, UserPromptSubmit, PreToolUse, PostToolUse or Stop." ;
    rdfs:domain kit:Version ; rdfs:range xsd:string .

kit:matcher a owl:DatatypeProperty ;
    rdfs:label "matcher" ;
    rdfs:comment "For a hook handler on a tool event, a regular expression for the names of the tools it applies to. Without one, it applies to every tool." ;
    rdfs:domain kit:Version ; rdfs:range xsd:string .

# Releases

kit:Release a owl:Class ;
    rdfs:subClassOf prov:Entity ;
    rdfs:label "kit release" ;
    rdfs:comment "Which version of an item agents load by default. It has the item's name, and is a kind of its own so that releasing can be permitted separately from publishing." .

kit:releases a owl:ObjectProperty ;
    rdfs:label "releases" ;
    rdfs:comment "The released version." ;
    rdfs:domain kit:Release ; rdfs:range kit:Version .

kit:previous a owl:ObjectProperty ;
    rdfs:label "previous" ;
    rdfs:comment "The version that was released before this one." ;
    rdfs:domain kit:Release ; rdfs:range kit:Version .

kit:reason a owl:DatatypeProperty ;
    rdfs:label "reason" ;
    rdfs:comment "Why this version was released." ;
    rdfs:domain kit:Release ; rdfs:range xsd:string .
```

- [ ] **Step 5: Register it**

- `vocabularies.yaml`: add `kit` at the end of the list. It must follow `sdlc`, which it refers to.
- `tools/prefixes.yaml`: `kit: https://chthonios.org/ns/kit#`.
- `default/Namespace/index.yaml`: a `Namespace` named `kit`, after `pmbok`.

- [ ] **Step 6: Generate.** Run pipeline steps 1 to 4 again.

- [ ] **Step 7: Check the result**

- `.venv/bin/python -I tools/validate.py . | grep UNEXPECTED` prints nothing.
- `(cd installer && npm test)` passes.
- The only changes to other vocabularies are the new `kit` group and the list of source files. This prints nothing:

```zsh
git diff -U0 -- '*/CustomResourceDefinitions.yaml' | grep '^-' | grep -v '^---' | grep -v 'generated-from'
```

- In `git diff -- '*/ref-schemas.yaml'`, every added line is a reference to a `kit` kind. This is how properties with a range such as `prov:Plan` accept the new kinds.

- [ ] **Step 8: Commit** `feat(kit): vocabulary for skills, handlers, personas, versions and releases`. The diff is large, because every kind is regenerated.

---

### Task 2: The served documents

**Files:**
- Create: `kit/index.md`
- Modify: `context/index.md` (the vocabulary table, and the table under "Corpus namespaces")
- Test: `installer/test/plan.test.js`

**Interfaces:**
- Consumes: the kinds and properties from Task 1.

- [ ] **Step 1: Write the failing test** in `installer/test/plan.test.js`

```js
test('the pack defines the kit but ships none of its content', () => {
  const documents = step('documents').documents.map((d) => d.file);
  assert.ok(documents.includes('kit/index.md'));
  assert.ok(documents.includes('kit/index.ttl'));
  const files = plan.steps.flatMap((s) => [...(s.files ?? []), ...(s.documents ?? []).map((d) => d.file)]);
  assert.ok(!files.some((f) => f.includes('context-kit') || f.startsWith('kit/examples/')));
});
```

- [ ] **Step 2: Run it.** Expected: FAIL, because `kit/index.md` doesn't exist. If `buildPlan` lists documents without checking that they exist, the test that every file exists fails instead.

- [ ] **Step 3: Write `kit/index.md`**

Use the front matter and opening of `eval/index.md` (`type: Reference`, `status: draft`, a link to `../context/index.md`, the namespace and version). Sections:
1. **The model:** a table of the six kinds, what each is, and its `spec`.
2. **Versions and releases:** versions never change. `isVersionOf`, `wasRevisionOf` and `sequence` relate them, and branches are allowed. Agents load the version that the item's `Release` points to.
3. **Where the kit lives:** the namespace `context-kit`. The manifest, with the example from the spec, and how a path becomes a document name.
4. **Permissions:** the two grants from the spec's Trust section, and that a kind is open until a role binding covers it.
5. **Where it fits:** items and versions are `prov:Plan`s, beside `eval:Method` and `eval:Heuristic`. A profile refers to an `sdlc:Persona`.

- [ ] **Step 4: Update `context/index.md`**

- Add a `kit` row after `pmbok`, in the same form as the others, with the role "Skills, hook handlers and persona profiles that agents load from the server, with their versions and releases". Take the kind count from `grep -c '^kind: CustomResourceDefinition' kit/CustomResourceDefinitions.yaml`, and the Statement count from `grep -c '^kind: Statement' kit/statements.yaml`.
- Add a row to the namespace table: `context-kit`, "The kit agents load: skills, hook handlers and persona profiles. This name is reserved. It isn't a corpus, so `DISCOVER.md` doesn't list it", parent "None".

- [ ] **Step 5: Run `(cd installer && npm test)`.** Expected: PASS.

- [ ] **Step 6: Commit** `docs(kit): describe the kit vocabulary and its reserved namespace`

- [ ] **Step 7: Load it, with the owner's agreement**

Ask first: it changes a server that others may use. On a server the installer manages, run the integration tests (`npm run test:integration`, about 20 minutes, needs Docker), and release the pack as `installer/README.md` describes. On the local server, if it was loaded by hand, follow README "Maintainer load", steps 3 to 8. Then check that `GET /iac/kinds/CustomResourceDefinition?w=name like kit-chthonios-org-v1%` counts 6.

---

## Not in this plan

- The tools that publish, release, find and load the kit, and adding `kit` to the agents' default reference namespaces. Those are in `chthonios-context-agents`, in the next plan.

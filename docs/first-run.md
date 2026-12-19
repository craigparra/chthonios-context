# Tutorial: first run

You will start a Chthonios server, load the context pack, describe a person and the organisation they run, and link them
with a fact that you can query. Then you will give the fact some evidence and see it scored.

You need Docker, Node.js 20 or later, `curl` and `jq`. The images take about 1.3 GB of disk space.

> **Development only.** This server has public passwords and no roles. Do not expose it.

## 1. Start the server

In an empty directory, print a Compose file and start it.

```bash
npx @chthonios/context@next compose --eval > compose.yml
docker compose up -d
```

This runs Chthonios on port 8080, and the eval service beside it on a private network. Wait until this command prints
`ready`.

```bash
BASE=http://localhost:8080/iac
until curl -fs -o /dev/null "$BASE/namespaces/default/ApiGroup/iac.chthonios.org?apiVersion=iac.chthonios.org/v1"; do sleep 2; done; echo ready
```

## 2. Load the pack

```bash
npx @chthonios/context@next install --server "$BASE" --eval standalone
```

The installer prints each step as it finishes. The whole load takes 20 minutes or more, most of it on the
Statements. If it stops, run the same command again.

## 3. Look up a term

The pack loaded FOAF, a vocabulary for people. Ask for the term `Person`.

```bash
curl -sS "$BASE/namespaces/foaf/Class/Person?apiVersion=owl.chthonios.org/v1" | jq .spec.rdfs
```

The reply has its label, its description and the classes it belongs to. `foaf:Person` is also a kind, so you can now
create one.

## 4. Describe two things

This creates a namespace, an organisation and a person.

```bash
curl -sS -X POST "$BASE/resources" -H 'Content-Type: application/yaml' --data-binary @- <<'YAML' | jq -r '.spec.items[].metadata.name'
apiVersion: iac.chthonios.org/v1
kind: Namespace
metadata:
  name: acme
---
apiVersion: org.chthonios.org/v1
kind: FormalOrganization
metadata:
  namespace: acme
  name: acme
spec:
  foaf:
    name: Acme Ltd
---
apiVersion: foaf.chthonios.org/v1
kind: Person
metadata:
  namespace: acme
  name: alice
spec:
  foaf:
    name: Alice Example
YAML
```

The server replies with what it stored, and `jq` prints the names.

```text
acme
acme
alice
```

## 5. Make a mistake

The server checks each field against the vocabulary. Misspell `name`.

```bash
curl -sS -X POST "$BASE/resources" -H 'Content-Type: application/yaml' --data-binary @- <<'YAML'
apiVersion: foaf.chthonios.org/v1
kind: Person
metadata:
  namespace: acme
  name: bob
spec:
  foaf:
    nmae: Bob Example
YAML
```

The server stores nothing and says why.

```text
$.spec.foaf: property 'nmae' is not defined in the schema and the schema does not allow additional properties
```

## 6. State a fact

A `Statement` links a subject to an object. The predicate here is the term `org:headOf`.

```bash
curl -sS -X POST "$BASE/resources" -H 'Content-Type: application/yaml' --data-binary @- <<'YAML' | jq -r '.spec.items[].metadata.name'
apiVersion: context.chthonios.org/v1
kind: Statement
metadata:
  namespace: acme
  name: alice-org-headOf-acme
spec:
  subject:   { apiVersion: foaf.chthonios.org/v1, namespace: acme, kind: Person, name: alice }
  predicate: { apiVersion: owl.chthonios.org/v1, namespace: org, kind: ObjectProperty, name: headOf }
  object:    { apiVersion: org.chthonios.org/v1, namespace: acme, kind: FormalOrganization, name: acme }
YAML
```

Ask who heads an organisation, in any namespace.

```bash
curl -sSG "$BASE/kinds/Statement" \
  --data-urlencode "apiVersion=context.chthonios.org/v1" \
  --data-urlencode "w=predicate = owl.chthonios.org/v1/org/ObjectProperty/headOf" |
  jq -r '.spec.items[].spec | "\(.subject.name) heads \(.object.name)"'
```

```text
alice heads acme
```

## 7. Give it evidence

Record where the fact came from, and link that evidence to the Statement.

```bash
curl -sS -X POST "$BASE/resources" -H 'Content-Type: application/yaml' --data-binary @- <<'YAML' | jq -r '.spec.items[].metadata.name'
apiVersion: eval.chthonios.org/v1
kind: Evidence
metadata:
  namespace: acme
  name: alice-ev-1
spec:
  rdfs:
    comment: { value: The annual report names Alice as chief executive, language: en }
  eval:
    basedOn: { apiVersion: eval.chthonios.org/v1, namespace: eval, kind: Basis, name: corpus-verbatim }
    quote: Alice Example, Chief Executive
    sourceKey: annual-report-2026
---
apiVersion: context.chthonios.org/v1
kind: Statement
metadata:
  namespace: acme
  name: alice-ev-1-supports
spec:
  subject:   { apiVersion: eval.chthonios.org/v1, namespace: acme, kind: Evidence, name: alice-ev-1 }
  predicate: { apiVersion: owl.chthonios.org/v1, namespace: eval, kind: ObjectProperty, name: supports }
  object:    { apiVersion: context.chthonios.org/v1, namespace: acme, kind: Statement, name: alice-org-headOf-acme }
YAML
```

Eval waits two seconds for more evidence, then writes an assessment.

```bash
sleep 5
curl -sS "$BASE/namespaces/acme/Assessment/alice-org-headOf-acme-assessment?apiVersion=eval.chthonios.org/v1" |
  jq -c '.spec.eval | {score, gate: .gate.name}'
```

```json
{"score":0.9,"gate":"auto-accepted"}
```

A word-for-word quote is worth 0.9, and nothing refutes it.

## 8. Clean up

This deletes the containers and everything you stored.

```bash
docker compose down -v
```

## Next

- [Query Statements](query-statements.md), and follow the links between them.
- [Read the data model](../context/index.md).
- [Choose a vocabulary](../README.md#what-the-pack-contains) for your own subject.
- [Understand the design](design.md).

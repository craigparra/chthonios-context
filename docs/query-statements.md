# Query Statements

Find facts on a server that has the pack, and follow the links between them. The examples that use the `acme` namespace
assume the data from [the tutorial](first-run.md). `BASE` is the server's URL.

```bash
BASE=http://localhost:8080/iac
CTX=context.chthonios.org/v1
```

Always send `apiVersion`. Two kinds are called `Statement`, and the server refuses a request that does not say which.

## Choose a path

| To search | Use |
|-----------|-----|
| One namespace | `/namespaces/<namespace>/Statement` |
| Every namespace | `/kinds/Statement` |

## Filter

`w` takes a condition on `subject`, `predicate`, `object` or `context`. Repeat it to combine conditions.

Write a reference as `<apiVersion>/<namespace>/<kind>/<name>`. This finds everything stated about `foaf:Person`.

```bash
curl -sSG "$BASE/kinds/Statement" \
  --data-urlencode "apiVersion=$CTX" \
  --data-urlencode "w=subject = owl.chthonios.org/v1/foaf/Class/Person" |
  jq -r '.spec.items[].metadata.name'
```

This finds every class that is a subclass of `prov:Entity`.

```bash
curl -sSG "$BASE/kinds/Statement" \
  --data-urlencode "apiVersion=$CTX" \
  --data-urlencode "w=predicate = rdf.chthonios.org/v1/rdfs/Property/subClassOf" \
  --data-urlencode "w=object = owl.chthonios.org/v1/prov/Class/Entity" |
  jq -r '.spec.items[].metadata.name'
```

To find the right reference, open the Statement you are interested in and copy the `apiVersion`, `namespace`, `kind` and
`name` from it. The index keeps 512 characters of each value, so longer ones may not match.

## Page

`limit` and `offset` page through a long list. `metadata.count` is the total.

```bash
curl -sSG "$BASE/namespaces/foaf/Statement" \
  --data-urlencode "apiVersion=$CTX" -d limit=25 -d offset=25 |
  jq '.metadata.count'
```

## Follow a chain

`expand` starts from the Statements that match and adds the ones they lead to.

| Value | Follows |
|-------|---------|
| `expand=outgoing` | From a Statement's object to the Statements about it |
| `expand=incoming` | From a Statement's subject to the Statements that point at it |

This starts at the SKOS ontology and takes two steps.

```bash
curl -sSG "$BASE/kinds/Statement" \
  --data-urlencode "apiVersion=$CTX" \
  --data-urlencode "w=subject = owl.chthonios.org/v1/skos/Ontology/core" \
  -d expand=outgoing -d depth=2 -d limit=200 |
  jq -r '.spec.items[] | "\(.metadata.namespace)/\(.metadata.name)"'
```

The first Statements say that the resource is an `owl:Ontology`, and the next describe `owl:Ontology`. A literal, such
as a title, ends its branch.

- `depth` is 0 to 3, and 1 if you leave it out.
- Each Statement appears once. Paging applies to the combined list.
- Under `/namespaces/<namespace>/Statement`, every step stays in that namespace.
- Links join on the whole reference. One that leaves out its `apiVersion` does not join to one that has it.

## Find what needs review

A Statement's review status is another Statement about it, with the predicate `context:status`. This lists the
candidates in a namespace called `acme`.

```bash
curl -sSG "$BASE/namespaces/acme/Statement" \
  --data-urlencode "apiVersion=$CTX" \
  --data-urlencode "w=predicate = owl.chthonios.org/v1/context/ObjectProperty/status" \
  --data-urlencode "w=object = skos.chthonios.org/v1/context/Concept/candidate" |
  jq -r '.spec.items[].spec.subject.name'
```

[Curation status](../context/index.md#curation-status) describes the statuses.

## Find well-supported Statements

On a server with eval, each scored Statement has an `Assessment` with a `score` and a `gate`.

```bash
curl -sSG "$BASE/namespaces/acme/eval-assessments" \
  --data-urlencode "apiVersion=eval.chthonios.org/v1" \
  --data-urlencode "w=score > 0.5" |
  jq -r '.spec.items[] | "\(.spec.eval.score) \(.metadata.name)"'
```

[Eval](../eval/index.md) describes the scores and the gates.

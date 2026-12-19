# Load by hand

Use this page to load the pack without the installer, or to send a few changed files to a development server.
Otherwise use [the installer](../installer/README.md), which does the same work, checks it and records it.

## Before you begin

- Create the [Python environment](change-a-vocabulary.md#before-you-begin).
- Run every command from the repository root, in zsh.
- Use an empty server. It creates its own API groups, value schemas and log policies when it first starts.
- The server must accept documents of a few megabytes. Current servers accept 20,000,000 bytes. If an older one refuses
  `prov/index.ttl`, set its `chthonios.service.iac.document.stores.default.max.size` to 20000000.

Set these first. Every section below uses them.

```zsh
BASE=http://localhost:8080/iac
VOCABS=($(.venv/bin/python -I -c "import yaml;print(*yaml.safe_load(open('vocabularies.yaml'))['vocabularies'])"))
apply() { .venv/bin/python -I tools/apply.py --base $BASE "$@"; }
upload() { curl -sS -o /dev/null -w "$1/$2 %{http_code}\n" -F "document=@$1/$2;type=$3" $BASE/documents/$1; }
```

`apply.py` sends 150 resources at a time, lists what the server has and sends again what is missing. It exits 1 if
anything is still missing.

## Load the whole pack

1. Load the pack's value schemas.

   ```zsh
   apply default/ResourceSchema/context.yaml
   ```

2. Load the `Statement` kind and its index policies.

   ```zsh
   apply default/CustomResourceDefinitions/Statement.yaml default/ResourceIndexPolicy/*-Statement.yaml
   ```

3. Create the namespaces.

   ```zsh
   apply default/Namespace/context.yaml default/Namespace/index.yaml
   ```

4. Load the shared value schemas, then the reference schemas.

   ```zsh
   apply rdfs/schemas.yaml $^VOCABS/ref-schemas.yaml
   ```

5. Load the kinds, ten at a time. They are large, and a bigger batch can exceed the server's request size.

   ```zsh
   apply --batch 10 $^VOCABS/CustomResourceDefinitions.yaml
   ```

6. Load the terms.

   ```zsh
   TERMS=(); for ns in $VOCABS; do TERMS+=($ns/instances.yaml $ns/classes.yaml $ns/properties.yaml); done
   apply $TERMS
   ```

7. Load the statuses, revision predicates and gates, then the Statements.

   ```zsh
   apply context/status.yaml context/revisions.yaml eval/gates.yaml
   apply $^VOCABS/statements.yaml
   ```

8. [Send the documents](#send-only-the-documents).

9. If the server has an eval service beside it, [connect eval](../deploy/README.md#connect-eval-without-the-installer).

## Check the load

Compare the number of Statements in each file with the number on the server.

```zsh
for ns in $VOCABS; do
  file=$(grep -c '^kind: Statement' $ns/statements.yaml)
  server=$(curl -sS "$BASE/namespaces/$ns/Statement?apiVersion=context.chthonios.org/v1&limit=1" | jq .metadata.count)
  echo "$ns $file $server"
done
```

The two numbers on each line match.

## Send only the documents

```zsh
for ns in context $VOCABS schema; do
  upload $ns index.md text/markdown
  [ -f $ns/index.ttl ] && upload $ns index.ttl text/turtle
done
upload rfc rfc-bcp14-example.ttl text/turtle
```

Each line ends in a 200 status. For one page, run `upload foaf index.md text/markdown`.

## Let the installer manage the server

The installer refuses a server that it did not load. [Adopt it](../installer/README.md#adopt-a-server) to record what is
there, then upgrade.

## Remove old graph views

Early versions of the pack loaded an `index.html` page in each namespace, with a `Document` and Statements that
described it. `upgrade` removes them. To remove them by hand, run this.

> **This deletes** every Statement whose name starts with `index-html-` in the pack's namespaces.

```zsh
for ns in context $VOCABS; do
  names=$(curl -sS "$BASE/namespaces/$ns/Statement?apiVersion=context.chthonios.org/v1&limit=100&w=name%20like%20index-html-%25" | jq -r '.spec.items[].metadata.name')
  for name in ${(f)names}; do
    curl -sS -o /dev/null -X DELETE "$BASE/namespaces/$ns/Statement/$name?apiVersion=context.chthonios.org/v1"
  done
  curl -sS -o /dev/null -X DELETE "$BASE/namespaces/$ns/Document/index-html?apiVersion=bibo.chthonios.org/v1"
  curl -sS -o /dev/null -X DELETE "$BASE/namespaces/$ns/Document/index.html?apiVersion=iac.chthonios.org/v1"
done
```

## If something goes wrong

| You see | Do |
|---------|----|
| `504` | The server took over 60 seconds and may have done part of the work. Run the same `apply` again, with a smaller `--batch` |
| The connection breaks while loading kinds | Use `--batch 10` |
| An upload is refused because of its size | Raise the document size limit, then restart the server |

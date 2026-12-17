# chthonios-context

A git-based staging area for the chthonios context (knowledge) base. It holds the reference vocabularies, as chthonios resources (kinds, typed resources and `Statement`s), and the documents describing them. Applying it to a chthonios service gives the service the RDF-style vocabularies that new namespaces build on.

This README is for maintainers. It isn't uploaded. The reader-facing overview is [`context/index.md`](context/index.md), served at `/iac/documents/context/index.md`.

## Layout

| Path | Contents |
|---|---|
| `<ns>/index.md` | The namespace's reader-facing description (OKF). Uploaded to `/documents/<ns>`. It must not contain build or planning notes; those belong here. |
| `<ns>/index.ttl` | The Turtle source, as ingested. Uploaded to `/documents/<ns>`. `rfc/` also uploads `rfc-bcp14-example.ttl`. |
| `<ns>/resources.yaml` | Untyped `Resource` per subject: the generators' input. Not applied. |
| `<ns>/CustomResourceDefinitions.yaml`, `ref-schemas.yaml` | Kinds and reference schemas. Generated. |
| `<ns>/classes.yaml`, `properties.yaml`, `instances.yaml` | Typed resources. Generated. |
| `<ns>/statements.yaml` | One `context.chthonios.org/v1` `Statement` per triple. Generated. |
| `<ns>/iris.yaml` | CURIE names for IRIs outside the namespace (PROV ontology headers, RFC IRIs, BIBO status values). |
| `bibo/source/`, `bibo/subset.yaml` | The full BIBO source and the curated subset list (`tools/subset.py`). |
| `rdfs/schemas.yaml` | Shared value schemas (`Curie`, `Iri`, `Literal`, `Node`, `List`, ...). Hand-written. |
| `default/ResourceSchema/context.yaml` | The pack's own value schemas, side by side with the server's: `dns-label-rfc-1123-context` (`_` allowed, up to 128 characters, for `MUST_NOT` and `version-1_2`), and `Metadata-context` and `ResourceReference-context` (names with that label; a reference's `apiVersion` and `namespace` may be null). Every pack kind, the `Statement` kind and `rdfs/schemas.yaml` reference these instead of the seeded `Metadata` and `ResourceReference`. Hand-written; applied first. |
| `default/ResourceSchema/index.yaml` | A verbatim copy of the server's seeded value schemas (chthonios `api-iac`, `org/chthonios/iac/resource-schema/`), so `tools/validate.py` can resolve them offline. Never applied: the server creates them itself. Recopy it when the server's seeds change. |
| `default/` | Service-level resources: the `Statement` CRD, namespaces, the `Statement` index policies, and the pack's own schemas. The server seeds API groups, log policies and the `Event` index policy itself, so the pack has none. |
| `context/` | The `context` namespace's documents and sample resources. `context/status.yaml` is hand-written: the `context:status` property and the `StatementStatus` scheme (candidate, draft, accepted, published) used to mark a Statement's curation status. The hand-written `context/revisions.yaml` defines historical endpoint predicates. |
| [`lesson/examples/`](lesson/examples/README.md) | Offline Ledger exchange. The installer excludes the example resources, independent records and local profiles. |
| `vocabularies.yaml` | The single list of vocabularies, in load order. The pipeline and the installer read it. |
| `installer/` | The npm package `@chthonios/context`: the installer (`src/`, `bin/`), its tests, and `scripts/release.sh`, which builds the bundle, runs the tests and builds the eval image. `installer/bundle/` is generated and gitignored. See `installer/README.md`. |
| `tools/` | The pipeline. |
| `services/eval/` | The eval service (Python): scores evidence for Statements. Its own image. |
| `deploy/` | The eval deployment (`chthonios/context-eval` image): chthonios and eval in compose (`compose.yml`, `compose.dev.yml`) and minikube (`k8s/`), the Route template and its renderings (`eval/`), and `apply-eval.sh`. See `deploy/README.md`. |
| `.http/` | The apply sequence (`http-client.http`, JetBrains HTTP client) and its environments. Include paths are relative to `.http/`. `.bruno/` is generated from it. |

## Pipeline

```sh
# Every loaded vocabulary, in load order, comes from vocabularies.yaml. Add a new one there, and its prefix to tools/prefixes.yaml.
VOCABS=($(.venv/bin/python -I -c "import yaml;print(*yaml.safe_load(open('vocabularies.yaml'))['vocabularies'])"))
ALL=(); for ns in $VOCABS; do ALL+=($ns/resources.yaml); done

# 0. Curated subsets (bibo, and OSLC with domains from its shapes): regenerate index.ttl from source/ and subset.yaml
for ns in bibo oslc oslc-rm oslc-qm oslc-cm oslc-config; do .venv/bin/python -I tools/subset.py $ns; done
# 1. Untyped pass: resources.yaml (needs Jena's riot on the PATH)
for ns in $VOCABS; do groovy tools/ttl-to-yaml.groovy $ns $ns $ns/*.ttl; done
# 2. Kinds and typed resources, every vocabulary loaded each time
for ns in $VOCABS; do groovy tools/generate-crds.groovy $ns $ns $ALL; done
# 3. Statements with typed references
TYPED=(); for ns in $VOCABS; do TYPED+=($ns/classes.yaml $ns/properties.yaml $ns/instances.yaml); done
for ns in $VOCABS; do groovy tools/ttl-to-yaml.groovy $ns $ns $ns/*.ttl $TYPED; done
# 4. Validate against the CRD schemas
python3 -m venv .venv && .venv/bin/pip install jsonschema referencing pyyaml 'neo4j>=5,<6'
.venv/bin/python -I tools/validate.py .
# 5. Regenerate the Bruno projection after any change to .http/http-client.http
groovy tools/http-to-bruno.groovy .http/http-client.http .bruno
```

In zsh, keep file lists in arrays. A string variable isn't split into separate arguments.

## Applying

**Before upgrading to a pack that adds `memory`, `commitment`, `claim` or `lesson`**, inspect each newly reserved namespace. Move local resources and documents to a namespace you control and update references. The installer can overwrite matching resources and documents. It also removes legacy graph views by name (`index.html`, the BIBO Document `index-html` and context Statements named `index-html-*`), even if they were never in the manifest. Once the pack owns a namespace, `uninstall --force` empties and deletes the entire namespace.

Check existing instances of generated kinds across all namespaces for custom `spec.memory`, `spec.commitment`, `spec.claim` or `spec.lesson` fields. Each formerly open group now accepts only properties declared for the kind. Move conflicting fields to a different prefix before upgrading so later writes still validate.

For each vocabulary, `.http/http-client.http` applies, in order:

1. The namespace (`default/Namespace/index.yaml`).
2. Value schemas, then kinds (every vocabulary's kinds are re-applied when one is added, because each kind has a closed group per loaded vocabulary).
3. Typed resources.
4. Statements.
5. `index.md` and `index.ttl`, uploaded to `/documents/<ns>`.

An apply of about 1,000 statements or more outlasts the service's 60-second reply timeout and returns 504, and may stop partway. `tools/apply.py <file>...` applies in batches of 150, lists what's on the server, re-applies anything missing, and exits 1 if anything is still missing.

To republish only the documents:

```zsh
VOCABS=($(.venv/bin/python -I -c "import yaml;print(*yaml.safe_load(open('vocabularies.yaml'))['vocabularies'])"))
for ns in context ${VOCABS[@]} schema; do
  curl -s -F "document=@$ns/index.md;type=text/markdown" http://localhost:8080/iac/documents/$ns > /dev/null
  [ -f $ns/index.ttl ] && curl -s -F "document=@$ns/index.ttl;type=text/turtle" http://localhost:8080/iac/documents/$ns > /dev/null
done
```

## Maintainer load

The installer (`installer/`, `npx @chthonios/context@next install`) is how a server gets the pack. This is the same sequence by hand, for maintainers: it shows what the installer's plan does. To have the installer manage a server loaded this way, run its `adopt` command (`installer/README.md`, "Adopting a server"). It isn't run end to end against an empty server; it's the order `.http/http-client.http` arrived at incrementally, without its repair steps. Run from the repository root, against a server that has seeded its own core (a fresh chthonios does) and allows documents of a few MB.

```zsh
BASE=http://localhost:8080/iac
apply() { .venv/bin/python -I tools/apply.py --base $BASE "$@"; }
VOCABS=($(.venv/bin/python -I -c "import yaml;print(*yaml.safe_load(open('vocabularies.yaml'))['vocabularies'])"))

# 1. The pack's own -context value schemas (the server seeds the API groups, the iac schemas, log policies and the Event index policy itself)
apply default/ResourceSchema/context.yaml
# 2. The Statement kind (eval's link check, and its similar and rescore verbs, as advice) and its index policies (subject, predicate, object, context)
apply default/CustomResourceDefinitions/Statement.yaml default/ResourceIndexPolicy/context-chthonios-org-v1-Statement.yaml default/ResourceIndexPolicy/rdf-chthonios-org-v1-Statement.yaml
# 3. Namespaces: context, and one per vocabulary (plus schema, for schema: CURIEs)
apply default/Namespace/context.yaml default/Namespace/index.yaml
# 4. Value schemas: the shared ones first, then each vocabulary's reference schemas (some files are empty)
apply rdfs/schemas.yaml $^VOCABS/ref-schemas.yaml
# 5. Kinds, 10 per request (each kind is large: 150 at a time can exceed a server's request size and break the connection)
apply --batch 10 $^VOCABS/CustomResourceDefinitions.yaml
# 6. Typed term resources
T=(); for ns in $VOCABS; do T+=($ns/instances.yaml $ns/classes.yaml $ns/properties.yaml); done; apply $T
# 7. The core context terms, then Statements (PROV's statements about statements follow its triples)
apply context/status.yaml context/revisions.yaml eval/gates.yaml
apply $^VOCABS/statements.yaml
# 8. Documents: index.md and index.ttl per namespace (rfc also has rfc-bcp14-example.ttl)
for ns in context $VOCABS schema; do
  curl -s -o /dev/null -w "$ns index.md %{http_code}\n" -F "document=@$ns/index.md;type=text/markdown" $BASE/documents/$ns
  [ -f $ns/index.ttl ] && curl -s -o /dev/null -w "$ns index.ttl %{http_code}\n" -F "document=@$ns/index.ttl;type=text/turtle" $BASE/documents/$ns
done
curl -s -o /dev/null -w "rfc example %{http_code}\n" -F "document=@rfc/rfc-bcp14-example.ttl;type=text/turtle" $BASE/documents/rfc
# 9. Delete any graph view an earlier load left (index.html, its bibo Document index-html and the Statements about it). 404 means there's none
for ns in context $VOCABS; do
  for s in $(curl -s "$BASE/namespaces/$ns/Statement?apiVersion=context.chthonios.org/v1&limit=100&w=name%20like%20index-html-%25" | python3 -c 'import json,sys;print(*[i["metadata"]["name"] for i in json.load(sys.stdin)["spec"]["items"]],sep="\n")'); do
    curl -s -o /dev/null -X DELETE "$BASE/namespaces/$ns/Statement/$s?apiVersion=context.chthonios.org/v1"
  done
  curl -s -o /dev/null -X DELETE "$BASE/namespaces/$ns/Document/index-html?apiVersion=bibo.chthonios.org/v1"
  curl -s -o /dev/null -w "$ns index.html deleted %{http_code}\n" -X DELETE "$BASE/namespaces/$ns/Document/index.html?apiVersion=iac.chthonios.org/v1"
done
# 10. Check: each namespace's Statement count matches its statements.yaml
for ns in $VOCABS; do echo "$ns $(grep -c '^kind: Statement' $ns/statements.yaml) $(curl -s "$BASE/namespaces/$ns/Statement?apiVersion=context.chthonios.org/v1&limit=1" | python3 -c 'import json,sys;print(json.load(sys.stdin)["metadata"]["count"])')"; done
```

`deploy/apply-eval.sh <base> <env-file>` then wires eval on that server (`deploy/README.md`).

## Generator rules

The rules the tools apply, which the reader-facing documents describe only by their effect:

- **Namespaces and groups.** One chthonios namespace and one API group (`<prefix>.chthonios.org/v1`) per vocabulary prefix. Canonical prefixes are in `tools/prefixes.yaml`, one per namespace IRI, and replace a file's own (`dct:` becomes `dcterms:`). `iris.yaml` files apply repository-wide, except relative keys (PROV's `'#'`), which apply only to their own vocabulary. Relative IRIs resolve against `http://relative.invalid/`.
- **Kinds.** One kind per class. A kind copies the properties of every super-class rather than using `$ref`. Every kind has a closed group for every loaded vocabulary (empty when nothing applies) and allows an open group for any other prefix.
- **Domains.** A property with no `rdfs:domain` gets `rdfs:Resource`, so it's listed on every kind. A property with no domain or range of its own takes the nearest from a super-property. `schema:domainIncludes`/`rangeIncludes` are read where `rdfs:` ones are absent.
- **Ranges.** `rdfs:Literal` and its subclasses, any `rdfs:Datatype` instance and any `xsd:` term map to `Literals`; a loaded class to `<X>Refs`; `rdfs:Resource` or no range to `Values`; an unloaded class to `ResourceRefs`. An `owl:ObjectProperty` with no range takes references only, an `owl:DatatypeProperty` literals only. Several ranges give a per-property union schema.
- **OWL 2 Full reading.** For domains and ranges, `owl:Thing` = `rdfs:Resource`, `owl:Class` = `rdfs:Class`, `owl:DataRange` = `rdfs:Datatype`, and `owl:ObjectProperty`/`DatatypeProperty` = `rdf:Property`.
- **Kind of a term.** A term with several types takes the kind of the most specific one; `owl:NamedIndividual`, `owl:Thing` and `rdfs:Resource` lose to any other typed kind. An untyped term takes the types implied by its properties' domains (rdfs2) and by the ranges of properties pointing at it (rdfs3). A value whose property doesn't apply to the chosen kind is left out of the typed resource with a note, and kept in its Statement.
- **Names.** `.` becomes `_` (`version-1_2`). The ontology is named after the namespace IRI's last segment, keeping the segment before a version segment (`dc:elements-1_1`, `foaf:foaf-0_1`). `rdf:_n` becomes `seq_n` or `alt_n`. chthonios matches names case-insensitively, so when two terms differ only in case the first in ASCII order keeps its name and the others get `-2`, `-3`, ..., with the real CURIE in the annotation `rdf.chthonios.org/curie`.
- **Statements.** Duplicate triples are dropped. Statements about another vocabulary's terms stay in the loading vocabulary, named with the subject's prefix, and are skipped when that vocabulary isn't loaded. OWL axiom annotations become statements whose subject is the annotated Statement.
- **Blank nodes** are embedded: a node as a map of prefix groups, an RDF list as `{'@list': [...]}`. A blank node used more than once stops the conversion.
- **Index policies** cut each indexed string to 512 characters (`varchar(512)` columns).

## Query a Statement chain

On a server with list expansion support, this request starts at the Statements about the SKOS ontology. It follows each reference object to Statements with that subject, up to two steps across namespaces.

```http
GET /iac/kinds/Statement?apiVersion=context.chthonios.org/v1&where=subject%3Dowl.chthonios.org/v1/skos/Ontology/core&expand=outgoing&depth=2
```

For example, the ontology's type Statement reaches Statements about `owl:Ontology`. Its title Statement is also returned, and its literal object ends that branch. Use `expand=incoming` to go the other way, from a Statement's subject to Statements that reference it as their object. Both directions compare stored index keys, so use consistently qualified references and keep keys within 512 characters for unambiguous joins.

`where` selects the seeds. The response includes those seeds and every reached Statement once, with paging applied to the combined result. Depth defaults to 1 and accepts 0 through 3. Use `/iac/namespaces/<namespace>/Statement` with the same query parameters to keep every hop in one namespace.

## Exclusions

Not ingested, on purpose: schema.org (redefines types the loaded vocabularies cover, too generic, 15 MB of kinds for a subset; the `schema` namespace remains for `schema:` CURIEs), SHACL (constraints belong in chthonios statement advice), VoID, UDC and IATA ONE Record. SPARQL Service Description isn't loaded.

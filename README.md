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
| `default/` | Service-level resources: the `Statement` CRD, namespaces, index policies, roles. |
| `context/` | The `context` namespace's documents and sample resources. `context/status.yaml` is hand-written: the `context:status` property and the `StatementStatus` scheme (candidate, draft, accepted, published) used to mark a Statement's curation status. |
| `tools/` | The pipeline. |
| `.http/` | The apply sequence (`http-client.http`, JetBrains HTTP client) and its environments. Include paths are relative to `.http/`. `.bruno/` is generated from it. |

## Pipeline

```sh
# Every loaded vocabulary, in load order. Add a new one to both lists, and its prefix to tools/prefixes.yaml.
ALL=(rdfs/resources.yaml rdf/resources.yaml dcam/resources.yaml dc/resources.yaml dcterms/resources.yaml dcmitype/resources.yaml xsd/resources.yaml owl/resources.yaml skos/resources.yaml skosxl/resources.yaml foaf/resources.yaml vann/resources.yaml prov/resources.yaml time/resources.yaml vcard/resources.yaml org/resources.yaml dcat/resources.yaml rfc/resources.yaml bcp14/resources.yaml bibo/resources.yaml)
VOCABS=(rdfs rdf dcam dc dcterms dcmitype xsd owl skos skosxl foaf vann prov time vcard org dcat rfc bcp14 bibo)

# 0. Curated subsets (bibo): regenerate index.ttl from source/ and subset.yaml
.venv/bin/python -I tools/subset.py bibo
# 1. Untyped pass: resources.yaml (needs Jena's riot on the PATH)
for ns in $VOCABS; do groovy tools/ttl-to-yaml.groovy $ns $ns $ns/*.ttl; done
# 2. Kinds and typed resources, every vocabulary loaded each time
for ns in $VOCABS; do groovy tools/generate-crds.groovy $ns $ns $ALL; done
# 3. Statements with typed references
TYPED=(); for ns in $VOCABS; do TYPED+=($ns/classes.yaml $ns/properties.yaml $ns/instances.yaml); done
for ns in $VOCABS; do groovy tools/ttl-to-yaml.groovy $ns $ns $ns/*.ttl $TYPED; done
# 4. Validate against the CRD schemas
python3 -m venv .venv && .venv/bin/pip install jsonschema referencing pyyaml
.venv/bin/python -I tools/validate.py .
# 5. Regenerate the Bruno projection after any change to .http/http-client.http
groovy tools/http-to-bruno.groovy .http/http-client.http .bruno
```

In zsh, keep file lists in arrays. A string variable isn't split into separate arguments.

## Applying

For each vocabulary, `.http/http-client.http` applies, in order:

1. The namespace (`default/Namespace/index.yaml`).
2. Value schemas, then kinds (every vocabulary's kinds are re-applied when one is added, because each kind has a closed group per loaded vocabulary).
3. Typed resources.
4. Statements.
5. `index.md` and `index.ttl`, uploaded to `/documents/<ns>`.

An apply of about 1,000 statements or more outlasts the service's 60-second reply timeout and returns 504, and may stop partway. `tools/apply.py <file>...` applies in batches of 150, lists what's on the server, re-applies anything missing, and exits 1 if anything is still missing.

To republish only the documents:

```sh
for ns in context rdfs rdf dcam dc dcterms dcmitype xsd owl skos skosxl foaf vann prov time vcard org dcat rfc bcp14 bibo schema; do
  curl -s -F "document=@$ns/index.md;type=text/markdown" http://localhost:8080/iac/documents/$ns > /dev/null
  [ -f $ns/index.ttl ] && curl -s -F "document=@$ns/index.ttl;type=text/turtle" http://localhost:8080/iac/documents/$ns > /dev/null
done
```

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

## Exclusions

Not ingested, on purpose: schema.org (redefines types the loaded vocabularies cover, too generic, 15 MB of kinds for a subset; the `schema` namespace remains for `schema:` CURIEs), SHACL (constraints belong in chthonios statement advice), VoID, UDC and IATA ONE Record. SPARQL Service Description isn't loaded.

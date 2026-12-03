---
okf_version: "0.3"
type: Reference
title: The dcat namespace (DCAT, the Data Catalog Vocabulary)
description: How chthonios holds DCAT 3 for catalogs, datasets, distributions and data services, and the type inference that made the DCMI Terms header an Ontology.
tags: [dcat, catalog, dataset, distribution, data-service, vocabulary, namespace, chthonios]
status: draft
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-12-04T00:00:00Z
verified:
  - by: claude-code/claude-opus-5-5
    at: 2026-12-04T00:00:00Z
sources:
  - id: vocab-dcat
    resource: https://www.w3.org/TR/vocab-dcat-3/
    title: Data Catalog Vocabulary (DCAT) - Version 3
---

DCAT describes data catalogues:
- **`Catalog`** lists **resources**.
- A resource is a **`Dataset`** (published as one or more **`Distribution`s**), a **`DataService`**, or a **`DatasetSeries`**.
- **`CatalogRecord`** describes a catalogue entry itself.
- **`Relationship`** and **`Role`** qualify links between them.

Most descriptive metadata reuses DCMI Terms (`dcterms:title`, `publisher`, `issued`), FOAF, PROV, SKOS, ORG, vCard and Time, all of which are now loaded.

The source, `dcat/index.ttl`, is `org/w3c/dcat.ttl`, unchanged: 1,695 triples, 24 blank nodes (embedded), with labels and definitions in several languages. It was loaded on 2026-12-04 with ORG, Time and vCard (PLAN item 9). Everything validated (`tools/validate.py`, 141 checks) and was applied to the local chthonios service through the Bruno collection.

| File | Contents |
|---|---|
| `CustomResourceDefinitions.yaml` | 9 kinds in `dcat.chthonios.org/v1`: `Resource`, `Catalog`, `CatalogRecord`, `Dataset`, `DatasetSeries`, `Distribution`, `DataService`, `Relationship`, `Role` |
| `classes.yaml` | The 9 classes, kind `owl` `Class` |
| `properties.yaml` | 43 properties: 34 `ObjectProperty`, 9 `DatatypeProperty` |
| `instances.yaml` | The ontology `dcat:dcat` |
| `statements.yaml` | 1,627 statements, including 6 about `foaf:homepage` and `foaf:primaryTopic` |

DCAT's `Resource` kind is `dcat.chthonios.org/v1` `Resource`, separate from the `rdfs` `Resource`. DCAT has classes `Catalog`, `Dataset`, `Distribution` and `Resource`, and properties `catalog`, `dataset`, `distribution` and `resource`. The properties are named `catalog-2`, `dataset-2`, `distribution-2` and `resource-2` (see `foaf/index.md`). The keys in a `spec` are unchanged: `dcat: { distribution: ... }`.

The header's `dcat:previousVersion` has domain `dcat:Resource`, so the `Ontology` kind can't hold it. It's kept in its Statement (the rule in `prov/index.md`).

# Effect on other namespaces: types inferred from ranges

DCAT's header `owl:imports` the DCMI Terms header (`dcterms:terms`), which declares no `rdf:type`. The range of `owl:imports` is `owl:Ontology`, and under RDFS rule rdfs3 the object of a property is an instance of its range. So `tools/generate-crds.groovy` now gives a term with no `rdf:type` the ranges of the properties that point at it, as well as the domains of its own properties (rdfs2, added for PROV). `dcterms:terms` is now an `owl` `Ontology`, not an `rdfs` `Resource`. The http-client section deletes the old resource and re-applies DCMI Terms. No other term changed kind.

DCAT's ranges (for example `dcat:mediaType`, range `dcterms:MediaType`) also added reference schemas to `dcterms`, `foaf`, `prov` and `skos`.

# Using DCAT

```yaml
apiVersion: dcat.chthonios.org/v1
kind: Dataset
metadata:
  name: sales-2026
  namespace: context
spec:
  dcterms:
    title: { value: Sales 2026, language: en }
    publisher: { namespace: context, apiVersion: foaf.chthonios.org/v1, kind: Organization, name: acme }
  dcat:
    distribution: { namespace: context, apiVersion: dcat.chthonios.org/v1, kind: Distribution, name: sales-2026-csv }
    keyword: [ { value: sales, language: en } ]
```

`tools/validate.py` checks this example, and a `Distribution` with `downloadURL` and `mediaType`. It also rejects `distribution` pointing at a `Dataset`.

# Citations

[1] [Data Catalog Vocabulary (DCAT) - Version 3](https://www.w3.org/TR/vocab-dcat-3/)

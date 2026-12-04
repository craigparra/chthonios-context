---
okf_version: "0.3"
type: Reference
title: The dcat namespace (Data Catalog Vocabulary)
description: DCAT 3 in chthonios - catalogues, datasets, distributions, data services and dataset series - the kinds deployed in the dcat namespace, and how DCAT combines Dublin Core, FOAF, PROV, SKOS, vCard and Time to describe published data.
tags: [dcat, catalog, dataset, distribution, data-service, vocabulary, namespace, chthonios]
status: draft
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-12-04T00:00:00Z
sources:
  - id: dcat3
    resource: https://www.w3.org/TR/vocab-dcat-3/
    title: Data Catalog Vocabulary (DCAT) - Version 3
---

Part of the [chthonios context reference](../context/index.md). The ingested Turtle is [`index.ttl`](index.ttl). Its current statements can be browsed as a graph in [`index.html`](index.html).

DCAT describes data catalogues:
- A **`Catalog`** lists **resources**.
- A resource is a **`Dataset`** (published as one or more **`Distribution`s**), a **`DataService`**, or a **`DatasetSeries`**.
- A **`CatalogRecord`** describes a catalogue entry itself.
- **`Relationship`** and **`Role`** qualify links between them.

# Where it fits

DCAT is for describing data: what datasets exist, who publishes them, where to download them, what services serve them and how they're themed. Most descriptive metadata comes from other loaded vocabularies:
- [DCMI Terms](../dcterms/index.md): `title`, `publisher`, `issued`, `license`.
- [FOAF](../foaf/index.md) and [ORG](../org/index.md): publishers and creators.
- [vCard](../vcard/index.md): contact points.
- [SKOS](../skos/index.md): themes and theme taxonomies.
- [PROV](../prov/index.md): provenance.
- [Time](../time/index.md): temporal coverage.

# What's deployed

| Resources | Kind | Count | Query |
|---|---|---|---|
| Kinds in `dcat.chthonios.org/v1` | `CustomResourceDefinition` | 9: `Resource`, `Catalog`, `CatalogRecord`, `Dataset`, `DatasetSeries`, `Distribution`, `DataService`, `Relationship`, `Role` | [list](../../kinds/CustomResourceDefinition?w=name%20like%20dcat-chthonios-org-v1%25&offset=0&limit=25) |
| Classes | `Class` (`owl.chthonios.org/v1`) | 9 | [list](../../namespaces/dcat/Class?apiVersion=owl.chthonios.org/v1&offset=0&limit=25) |
| Properties | 34 `ObjectProperty`, 9 `DatatypeProperty` | 43 | [ObjectProperty](../../namespaces/dcat/ObjectProperty?apiVersion=owl.chthonios.org/v1&offset=0&limit=25), [DatatypeProperty](../../namespaces/dcat/DatatypeProperty?apiVersion=owl.chthonios.org/v1&offset=0&limit=25) |
| The ontology `dcat` | `Ontology` (`owl.chthonios.org/v1`) | 1 | [get](../../namespaces/dcat/Ontology/dcat?apiVersion=owl.chthonios.org/v1) |
| Statements | `Statement` (`context.chthonios.org/v1`), including some about `foaf:homepage` and `foaf:primaryTopic` | 1,627 | [list](../../namespaces/dcat/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) |
| The graph view `index-html`, and the Statements describing it (not counted above) | `Document` (`bibo.chthonios.org/v1`), `Statement` | 1 + 9 | [index.html](index.html), [get](../../namespaces/dcat/Document/index-html?apiVersion=bibo.chthonios.org/v1), [statements](../../kinds/Statement?apiVersion=context.chthonios.org/v1&w=subject%20=%20bibo.chthonios.org/v1/dcat/Document/index-html) |

Each query link lists with `apiVersion` (required: kind names repeat across vocabularies) and pages with `offset` and `limit`. Raise `offset` by `limit` for the next page.

Labels and definitions are in several languages.

Notes:
- **Shared names.** DCAT's `Resource` kind is `dcat.chthonios.org/v1` `Resource`, separate from the `rdfs` and built-in `Resource` kinds. `Dataset` and `Role` are kind names in other vocabularies too. Always give `apiVersion: dcat.chthonios.org/v1`.
- **Renamed properties.** `catalog`, `dataset`, `distribution` and `resource` share names with classes apart from case. So they're the resources `catalog-2`, `dataset-2`, `distribution-2` and `resource-2`. In a `spec`, the keys are unchanged: `dcat: { distribution: ... }`.
- **Values kept only as statements.** The header's `dcat:previousVersion` has domain `dcat:Resource`, so kind `Ontology` can't hold it. It exists only as a Statement.
- **Imported ontologies.** DCAT's header `owl:imports` the DCMI Terms and PROV-O headers, which are therefore kind `Ontology`.

# Using it

```yaml
apiVersion: dcat.chthonios.org/v1
kind: Dataset
metadata:
  name: sales-2026
  namespace: acme
spec:
  dcterms:
    title: { value: Sales 2026, language: en }
    publisher: { namespace: acme, apiVersion: foaf.chthonios.org/v1, kind: Organization, name: acme }
  dcat:
    distribution: { namespace: acme, apiVersion: dcat.chthonios.org/v1, kind: Distribution, name: sales-2026-csv }
    keyword: [ { value: sales, language: en } ]
```

The schemas reject `distribution` pointing at a `Dataset`.

# Citations

[1] [Data Catalog Vocabulary (DCAT) - Version 3](https://www.w3.org/TR/vocab-dcat-3/)

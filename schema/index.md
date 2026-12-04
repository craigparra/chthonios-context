---
okf_version: "0.3"
type: Reference
title: The schema namespace (schema.org, not ingested)
description: Why chthonios has a schema namespace for schema.org CURIEs but doesn't ingest the vocabulary, which loaded vocabularies to use instead, and where to find schema.org itself.
tags: [schema.org, schema, vocabulary, namespace, chthonios]
status: draft
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-12-04T00:00:00Z
sources:
  - id: schema-org
    resource: https://schema.org/
    title: Schema.org
  - id: schema-org-datamodel
    resource: https://schema.org/docs/datamodel.html
    title: Schema.org data model
  - id: schema-org-developers
    resource: https://schema.org/docs/developers.html
    title: Schema.org for developers (downloads)
---

Part of the [chthonios context reference](../context/index.md). This namespace has no `index.ttl`: nothing was ingested.

The `schema` namespace exists so that data can name schema.org terms as CURIEs, such as `schema:Person`, with the prefix `schema: http://schema.org/`. FOAF and DCAT already do this, for example `foaf:Person owl:equivalentClass schema:Person`. These are plain CURIEs. schema.org's terms aren't loaded, so they aren't typed references and have no kinds.

# Why it isn't ingested

schema.org is excluded on purpose:
- It redefines types that the loaded vocabularies already cover, such as `Person`, `Organization`, `PostalAddress`, `ContactPoint` and `Dataset`, and its properties point only at its own classes.
- Its modelling of most things is too generic for detailed work.
- For its size, it's unwieldy in the datastore and the API. Even a curated subset needed over 160 kinds.

# What to use instead

| For | Use |
|---|---|
| People and agents | [`foaf`](../foaf/index.md) |
| Organisations, units, posts, memberships | [`org`](../org/index.md) |
| Addresses, telephones, email | [`vcard`](../vcard/index.md) |
| Datasets, distributions, data services | [`dcat`](../dcat/index.md) |
| Documents and citations | [`bibo`](../bibo/index.md) with [`dcterms`](../dcterms/index.md) |
| Processes, activities, provenance | [`prov`](../prov/index.md) |
| Dates, intervals, durations | [`time`](../time/index.md) |
| Categories, taxonomies, enumerations | [`skos`](../skos/index.md) |

You can still point at a schema.org term with a CURIE where it helps interoperability, for example `owl.equivalentClass: schema:Offer` on a class of your own.

# Where to find it

- [Schema.org](https://schema.org/): the term pages, such as [Person](https://schema.org/Person) and [Offer](https://schema.org/Offer).
- [Schema.org data model](https://schema.org/docs/datamodel.html): `domainIncludes`, `rangeIncludes`, and the data types.
- [Schema.org for developers](https://schema.org/docs/developers.html): downloads in Turtle, JSON-LD and other formats.

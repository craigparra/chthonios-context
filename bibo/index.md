---
okf_version: "0.3"
type: Reference
title: The bibo namespace (Bibliographic Ontology, corporate subset)
description: A curated subset of the Bibliographic Ontology in chthonios for referencing corporate documents - reports, specifications, standards, manuals, slide decks, email, web pages and books - with authorship, citation, identifiers, locators and status, as deployed in the bibo namespace.
tags: [bibo, bibliography, document, citation, vocabulary, namespace, chthonios]
status: draft
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-12-04T00:00:00Z
sources:
  - id: bibo
    resource: http://purl.org/ontology/bibo/
    title: The Bibliographic Ontology
---

Part of the [chthonios context reference](../context/index.md). The ingested Turtle is [`index.ttl`](index.ttl). Its current statements can be browsed as a graph in [`index.html`](index.html).

BIBO describes documents and citations. chthonios holds a **subset** for referencing corporate documents: reports, specifications, standards, manuals, slide decks, notes, email and letters, web pages, books and their parts, patents and legal documents. It covers who wrote them (in order), what they cite, their identifiers, how to locate a passage, and their status. Academic publishing (theses, degrees, journals and issues, proceedings), case law, media and retail identifiers are left out.

# Where it fits

Use BIBO with [DCMI Terms](../dcterms/index.md) for documents: `dcterms:title`, `creator`, `issued` and `publisher` from Dublin Core, and structure, citation and locators from BIBO. Authors are [FOAF](../foaf/index.md) agents. For a generic resource type without document structure, [`dcmitype`](../dcmitype/index.md) is enough. For published datasets, use [DCAT](../dcat/index.md), which can reference BIBO terms.

# What's deployed

| | | Query |
|---|---|---|
| **Kinds** (25, `bibo.chthonios.org/v1`) | `Document`, `Article`, `Report`, `Manual`, `Specification`, `Standard`, `Slideshow`, `Slide`, `Note`, `PersonalCommunicationDocument`, `Email`, `Letter`, `Webpage`, `Website`, `Book`, `BookSection`, `Chapter`, `DocumentPart`, `Excerpt`, `Quote`, `Patent`, `LegalDocument`, `Collection`, `Series`, `DocumentStatus` | [list](../../kinds/CustomResourceDefinition?w=name%20like%20bibo-chthonios-org-v1%25&offset=0&limit=25) |
| **Citation and identity** | `cites`, `citedBy`, `doi`, `uri`, `identifier`, `isbn`, `isbn13`, `issn`, `handle`, `shortTitle`, `shortDescription`, `abstract`, `status` | [DatatypeProperty](../../namespaces/bibo/DatatypeProperty?apiVersion=owl.chthonios.org/v1&offset=0&limit=25), [ObjectProperty](../../namespaces/bibo/ObjectProperty?apiVersion=owl.chthonios.org/v1&offset=0&limit=25) |
| **Locators** | `edition`, `volume`, `number`, `chapter`, `section`, `pages`, `pageStart`, `pageEnd`, `numPages`, `locator` | [DatatypeProperty](../../namespaces/bibo/DatatypeProperty?apiVersion=owl.chthonios.org/v1&offset=0&limit=25) |
| **People and relationships** | `authorList` and `contributorList` (ordered, as `{'@list': [...]}`), `editor`, `translator`, `translationOf`, `issuer`, `recipient`, `reviewOf`, `annotates`, `reproducedIn` | [ObjectProperty](../../namespaces/bibo/ObjectProperty?apiVersion=owl.chthonios.org/v1&offset=0&limit=25) |
| **Status values** | `status-draft`, `status-accepted`, `status-published`, `status-rejected`, `status-unpublished`, `status-forthcoming`, kind `DocumentStatus` | [list](../../namespaces/bibo/DocumentStatus?apiVersion=bibo.chthonios.org/v1&offset=0&limit=25) |
| **Other instances** | The ontology `bibo` (kind `owl` `Ontology`), and its creators `bdarcus` and `fgiasson` (kind `foaf` `Person`) | [ontology](../../namespaces/bibo/Ontology/bibo?apiVersion=owl.chthonios.org/v1), [people](../../namespaces/bibo/Person?apiVersion=foaf.chthonios.org/v1&offset=0&limit=25) |

Each query link lists with `apiVersion` (required: kind names repeat across vocabularies) and pages with `offset` and `limit`. Raise `offset` by `limit` for the next page.

That's 25 classes (`owl` `Class`, [list](../../namespaces/bibo/Class?apiVersion=owl.chthonios.org/v1&offset=0&limit=25)), 33 properties (20 `DatatypeProperty`, 13 `ObjectProperty`) and 432 statements ([list](../../namespaces/bibo/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25)). The graph view [`index.html`](index.html) is itself a `Document` (`bibo.chthonios.org/v1`) in the namespace, [`index-html`](../../namespaces/bibo/Document/index-html?apiVersion=bibo.chthonios.org/v1), described by 9 more statements ([list](../../kinds/Statement?apiVersion=context.chthonios.org/v1&w=subject%20=%20bibo.chthonios.org/v1/bibo/Document/index-html)).

Notes:
- **Status IRIs.** BIBO's status values live under `http://purl.org/ontology/bibo/status/`. A `/` can't be part of a name, so they're `bibo:status-draft` and so on.
- **Renamed property.** `chapter` shares its name with the class `Chapter` apart from case. So it's the resource `chapter-2`. In a `spec`, the key is unchanged.
- **Shared names.** `Document`, `Standard`, `Collection`, `Series` and `Email` are kind names in other vocabularies too, so always give `apiVersion: bibo.chthonios.org/v1`.

# Using it

```yaml
apiVersion: bibo.chthonios.org/v1
kind: Report
metadata:
  name: q3-architecture-review
  namespace: acme
spec:
  dcterms:
    title: { value: Q3 architecture review, language: en }
    issued: { value: "2026-10-01", datatype: xsd:date }
    publisher: { namespace: acme, apiVersion: foaf.chthonios.org/v1, kind: Organization, name: acme }
  bibo:
    authorList: { '@list': [ { namespace: acme, apiVersion: foaf.chthonios.org/v1, kind: Person, name: alice } ] }
    cites: { namespace: acme, apiVersion: bibo.chthonios.org/v1, kind: Standard, name: iso-27001 }
    status: { namespace: bibo, apiVersion: bibo.chthonios.org/v1, kind: DocumentStatus, name: status-draft }
    numPages: 42
```

The schemas reject a `status` that isn't a `DocumentStatus`, and `cites` pointing at something that isn't a `bibo:Document`, such as an [`rfc`](../rfc/index.md) `RfcDocument`.

# Citations

[1] [The Bibliographic Ontology](http://purl.org/ontology/bibo/)

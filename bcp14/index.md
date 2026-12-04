---
okf_version: "0.3"
type: Reference
title: The bcp14 namespace (BCP 14 requirement keywords)
description: The BCP 14 (RFC 2119, RFC 8174) requirement keywords in chthonios - MUST, SHOULD, MAY and their synonyms and negations - held as a SKOS concept scheme in the bcp14 namespace, for tagging requirements with their strength.
tags: [bcp14, rfc2119, rfc8174, requirements, skos, vocabulary, namespace, chthonios]
status: draft
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-12-04T00:00:00Z
sources:
  - id: rfc2119
    resource: https://www.rfc-editor.org/info/rfc2119/
    title: "RFC 2119: Key words for use in RFCs to Indicate Requirement Levels"
  - id: rfc8174
    resource: https://www.rfc-editor.org/info/rfc8174/
    title: "RFC 8174: Ambiguity of Uppercase vs Lowercase in RFC 2119 Key Words"
---

Part of the [chthonios context reference](../context/index.md). The ingested Turtle is [`index.ttl`](index.ttl). Its current statements can be browsed as a graph in [`index.html`](index.html).

BCP 14 (RFC 2119, updated by RFC 8174) defines the keywords specifications use to state how strong a requirement is. This vocabulary holds them as a [SKOS](../skos/index.md) concept scheme, with the namespace `https://github.com/alt-code-ai/semantic-web/ont/bcp14#` (version `0.1-prototype`). It isn't published as Turtle anywhere else.

| Keyword | Meaning | Synonyms (`skos:exactMatch`) |
|---|---|---|
| `MUST` | An absolute requirement | `REQUIRED`, `SHALL` |
| `MUST_NOT` | An absolute prohibition | `SHALL_NOT` |
| `SHOULD` | A recommendation, which may be ignored for valid reasons | `RECOMMENDED` |
| `SHOULD_NOT` | Discouraged, though it may be acceptable | `NOT_RECOMMENDED` |
| `MAY` | Truly optional | `OPTIONAL` |

# Where it fits

Use the keywords to tag requirements, policies and rules in your own namespaces with their strength, so they can be queried by it: find every `MUST` that applies to a system. Each keyword cites its defining RFC in [`rfc`](../rfc/index.md).

# What's deployed

| Resources | Kind | Count | Query |
|---|---|---|---|
| Kinds in `bcp14.chthonios.org/v1` | `CustomResourceDefinition` | 1: `Keyword`, a subclass of `skos:Concept` | [list](../../kinds/CustomResourceDefinition?w=name%20like%20bcp14-chthonios-org-v1%25&offset=0&limit=25) |
| Classes | `Class` (`owl.chthonios.org/v1`) | 1 | [list](../../namespaces/bcp14/Class?apiVersion=owl.chthonios.org/v1&offset=0&limit=25) |
| The scheme `KeywordScheme` | `ConceptScheme` (`skos.chthonios.org/v1`) | 1 | [get](../../namespaces/bcp14/ConceptScheme/KeywordScheme?apiVersion=skos.chthonios.org/v1) |
| Keywords | `Keyword` | 11 | [list](../../namespaces/bcp14/Keyword?apiVersion=bcp14.chthonios.org/v1&offset=0&limit=25) |
| The ontology `bcp14` | `Ontology` (`owl.chthonios.org/v1`) | 1 | [get](../../namespaces/bcp14/Ontology/bcp14?apiVersion=owl.chthonios.org/v1) |
| Statements | `Statement` (`context.chthonios.org/v1`) | 94 | [list](../../namespaces/bcp14/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) |
| The graph view `index-html`, and the Statements describing it (not counted above) | `Document` (`bibo.chthonios.org/v1`), `Statement` | 1 + 9 | [index.html](index.html), [get](../../namespaces/bcp14/Document/index-html?apiVersion=bibo.chthonios.org/v1), [statements](../../kinds/Statement?apiVersion=context.chthonios.org/v1&w=subject%20=%20bibo.chthonios.org/v1/bcp14/Document/index-html) |

Each query link lists with `apiVersion` (required: kind names repeat across vocabularies) and pages with `offset` and `limit`. Raise `offset` by `limit` for the next page.

Each keyword's `skos:notation` is the phrase as written (`MUST NOT`), since names can't contain spaces. Its `dcterms:source` is a reference to `rfc:rfc2119`, or to `rfc:rfc8174` for `NOT RECOMMENDED`.

# Using it

A requirement as a Statement about a system, and a second Statement giving its strength:

```yaml
---
apiVersion: context.chthonios.org/v1
kind: Statement
metadata:
  name: payments-api-encrypts-at-rest
  namespace: acme
spec:
  subject: { namespace: acme, apiVersion: dcat.chthonios.org/v1, kind: DataService, name: payments-api }
  predicate: encrypts all stored card data at rest
  object: AES-256
---
apiVersion: context.chthonios.org/v1
kind: Statement
metadata:
  name: payments-api-encrypts-at-rest-strength
  namespace: acme
spec:
  subject: { namespace: acme, apiVersion: context.chthonios.org/v1, kind: Statement, name: payments-api-encrypts-at-rest }
  predicate: { namespace: dcterms, apiVersion: rdf.chthonios.org/v1, kind: Property, name: type }
  object: { namespace: bcp14, apiVersion: bcp14.chthonios.org/v1, kind: Keyword, name: MUST }
```

# Citations

[1] [RFC 2119: Key words for use in RFCs to Indicate Requirement Levels](https://www.rfc-editor.org/info/rfc2119/)
[2] [RFC 8174: Ambiguity of Uppercase vs Lowercase in RFC 2119 Key Words](https://www.rfc-editor.org/info/rfc8174/)

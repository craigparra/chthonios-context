---
okf_version: "0.3"
type: Reference
title: The bcp14 namespace (BCP 14 requirement keywords)
description: How chthonios holds the alt-code-ai BCP 14 vocabulary - the RFC 2119 and RFC 8174 requirement keywords (MUST, SHOULD, MAY, ...) as a SKOS concept scheme.
tags: [bcp14, rfc2119, rfc8174, requirement, keyword, skos, vocabulary, namespace, chthonios]
status: draft
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-12-04T00:00:00Z
verified:
  - by: claude-code/claude-opus-5-5
    at: 2026-12-04T00:00:00Z
sources:
  - id: rfc2119
    resource: https://www.rfc-editor.org/info/rfc2119/
    title: RFC 2119, Key words for use in RFCs to Indicate Requirement Levels
  - id: rfc8174
    resource: https://www.rfc-editor.org/info/rfc8174/
    title: RFC 8174, Ambiguity of Uppercase vs Lowercase in RFC 2119 Key Words
---

BCP 14 (RFC 2119, updated by RFC 8174) defines the requirement keywords used in specifications. This vocabulary holds them as a SKOS scheme. It isn't published anywhere as Turtle: it was written in the `alt-code-ai/semweb` project (`src/main/ttl/bcp14.ttl`, version `0.1-prototype`), with the namespace `https://github.com/alt-code-ai/semantic-web/ont/bcp14#`. It was loaded on 2026-12-04 with `rfc`. Everything validated (`tools/validate.py`, 154 checks) and was applied to the local chthonios service through the Bruno collection.

| File | Contents |
|---|---|
| `CustomResourceDefinitions.yaml` | 1 kind, `Keyword` in `bcp14.chthonios.org/v1`, a subclass of `skos:Concept` |
| `classes.yaml` | `bcp14:Keyword`, kind `owl` `Class` |
| `instances.yaml` | The ontology `bcp14:bcp14`, the scheme `KeywordScheme` (kind `skos` `ConceptScheme`), and 11 keywords, kind `Keyword` |
| `statements.yaml` | 94 statements |

The keywords are typed both `bcp14:Keyword` and `skos:Concept`. They're kind `Keyword`, the more specific type, and `skos:Concept` stays in `spec.rdf.type`.

| Keyword | Meaning | Synonyms (`skos:exactMatch`) |
|---|---|---|
| `MUST` | An absolute requirement | `REQUIRED`, `SHALL` |
| `MUST_NOT` | An absolute prohibition | `SHALL_NOT` |
| `SHOULD` | A recommendation, which may be ignored for valid reasons | `RECOMMENDED` |
| `SHOULD_NOT` | Discouraged, though it may be acceptable | `NOT_RECOMMENDED` |
| `MAY` | Truly optional | `OPTIONAL` |

Each keyword's `skos:notation` is the phrase as written (`MUST NOT`). Its `dcterms:source` is a typed reference to `rfc:rfc2119`, or `rfc:rfc8174` for `NOT RECOMMENDED`, through `rfc/iris.yaml` (see `rfc/index.md`).

# Using it

A requirement in your own data can point at its keyword:

```yaml
spec:
  skos:
    related: { namespace: bcp14, apiVersion: bcp14.chthonios.org/v1, kind: Keyword, name: MUST }
```

# Citations

[1] [RFC 2119: Key words for use in RFCs to Indicate Requirement Levels](https://www.rfc-editor.org/info/rfc2119/)
[2] [RFC 8174: Ambiguity of Uppercase vs Lowercase in RFC 2119 Key Words](https://www.rfc-editor.org/info/rfc8174/)

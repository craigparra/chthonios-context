---
okf_version: "0.3"
type: Reference
title: The rfc namespace (RFC document and process vocabulary)
description: How chthonios holds the alt-code-ai RFC vocabulary - RFC documents, Internet-Drafts, errata, series, and SKOS schemes for publication stream, publication category and Standards Track maturity - with RFC 2119 and RFC 8174 as data.
tags: [rfc, ietf, bcp, standards-track, skos, vocabulary, namespace, chthonios]
status: draft
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-12-04T00:00:00Z
verified:
  - by: claude-code/claude-opus-5-5
    at: 2026-12-04T00:00:00Z
sources:
  - id: rfc9920
    resource: https://www.rfc-editor.org/info/rfc9920/
    title: RFC 9920 (RFC Editor model, publication streams)
  - id: rfc6410
    resource: https://www.rfc-editor.org/info/rfc6410/
    title: RFC 6410, Reducing the Standards Track to Two Maturity Levels
  - id: rfc-series
    resource: https://www.rfc-editor.org/series/rfc/
    title: The RFC Series
---

A small vocabulary for RFC resource kinds and the IETF publication process. It isn't published anywhere as Turtle: it was written in the `alt-code-ai/semweb` project (`src/main/ttl/rfc.ttl`, version `0.1-prototype`), with the namespace `https://github.com/alt-code-ai/semantic-web/ont/rfc#`. It was loaded on 2026-12-04 with `bcp14`. Everything validated (`tools/validate.py`, 154 checks) and was applied to the local chthonios service through the Bruno collection.

Three separate classification axes, each a `skos:ConceptScheme` whose concepts are instances of a `skos:Concept` subclass:

| Axis | Class (kind) | Scheme | Concepts |
|---|---|---|---|
| Who published it | `PublicationStream` | `PublicationStreamScheme` | `IETFStream`, `IRTFStream`, `IABStream`, `IndependentStream`, `EditorialStream`, `LegacyStream` |
| What category it was published in | `PublicationCategory` | `PublicationCategoryScheme` | `StandardsTrack`, `BestCurrentPractice`, `Experimental`, `Informational`, `Historic` |
| Standards Track maturity | `StandardsMaturity` | `StandardsMaturityScheme` | `ProposedStandard`, `InternetStandard`, `DraftStandard` (historical) |

The other kinds are `RfcDocument`, `InternetDraft`, `Erratum` and `Series`, 7 kinds in all in `rfc.chthonios.org/v1`. The properties are `publicationStream`, `publicationCategory`, `standardsMaturity`, `seriesMembership` and `updates`, all `owl` `ObjectProperty`, each with domain `RfcDocument`. The series `rfc:BCP14` is an instance of `Series`.

The classes `PublicationStream`, `PublicationCategory` and `StandardsMaturity` share names, apart from case, with three properties. So the properties are named `publicationStream-2`, `publicationCategory-2` and `standardsMaturity-2` (see `foaf/index.md`). The keys in a `spec` are unchanged.

# Two files: the vocabulary and the RFCs

| File | Contents |
|---|---|
| `index.ttl` | The vocabulary (`rfc.ttl`), 124 triples |
| `rfc-bcp14-example.ttl` | RFC 2119 and RFC 8174 as `RfcDocument`s: IETF stream, Best Current Practice, members of BCP 14, and 8174 `updates` 2119. 13 triples. |
| `iris.yaml` | Names the two RFCs `rfc:rfc2119` and `rfc:rfc8174`. Their IRIs (`https://www.rfc-editor.org/info/rfc2119/`) aren't in the `rfc` namespace. |

`tools/ttl-to-yaml.groovy` now accepts several Turtle files for one vocabulary. The loop in `dcterms/index.md` passes `$ns/*.ttl`. Both files are uploaded to the `rfc` documents.

Every `iris.yaml` in the repository now applies to every vocabulary, as `tools/prefixes.yaml` does, so BCP 14's `dcterms:source <https://www.rfc-editor.org/info/rfc2119/>` is a typed reference to `rfc:rfc2119`. Relative keys, such as PROV's `'#'`, still apply only to their own vocabulary. This also made DCAT's `owl:imports <http://www.w3.org/ns/prov-o#>` a reference to `prov:prov-o`. Other rfc-editor.org IRIs, such as the ontology's `dcterms:source` for RFC 6410 and RFC 9920, stay IRI strings until those RFCs are described.

# Generator fix: every loaded vocabulary's group is closed

A kind used to get a closed group for a vocabulary only when at least one of that vocabulary's properties applied to it. `rfc:Series` has no `rfc` property, so it had no `rfc` group, and the open fallback for other vocabularies accepted `rfc: { updates: ... }`. Every kind now has a closed group for every loaded vocabulary, empty (`properties: {}`) when nothing applies. This affected every earlier vocabulary as well; all existing data still validates.

# Using it

```yaml
apiVersion: rfc.chthonios.org/v1
kind: RfcDocument
metadata:
  name: rfc9999
  namespace: context
spec:
  dcterms: { identifier: RFC 9999, title: An example }
  rfc:
    publicationStream: { namespace: rfc, apiVersion: rfc.chthonios.org/v1, kind: PublicationStream, name: IETFStream }
    publicationCategory: { namespace: rfc, apiVersion: rfc.chthonios.org/v1, kind: PublicationCategory, name: StandardsTrack }
    standardsMaturity: { namespace: rfc, apiVersion: rfc.chthonios.org/v1, kind: StandardsMaturity, name: ProposedStandard }
    updates: { namespace: rfc, apiVersion: rfc.chthonios.org/v1, kind: RfcDocument, name: rfc2119 }
```

`tools/validate.py` checks this example. It also rejects a `PublicationStream` given as a `publicationCategory` (the axes are kept apart), and `updates` on a `Series`.

# Citations

[1] [RFC 9920](https://www.rfc-editor.org/info/rfc9920/)
[2] [RFC 6410: Reducing the Standards Track to Two Maturity Levels](https://www.rfc-editor.org/info/rfc6410/)
[3] [The RFC Series](https://www.rfc-editor.org/series/rfc/)

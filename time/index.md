---
okf_version: "0.3"
type: Reference
title: The time namespace (OWL-Time)
description: The W3C Time Ontology in chthonios - instants, intervals, durations, temporal positions and calendar descriptions - the kinds and individuals deployed in the time namespace, and how they're used for dates, periods and schedules.
tags: [time, owl-time, instant, interval, duration, vocabulary, namespace, chthonios]
status: draft
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-12-04T00:00:00Z
sources:
  - id: owl-time
    resource: https://www.w3.org/TR/owl-time/
    title: Time Ontology in OWL
---

Part of the [chthonios context reference](../context/index.md). The ingested Turtle is [`index.ttl`](index.ttl). Its current statements can be browsed as a graph in [`index.html`](index.html).

OWL-Time describes temporal entities:
- **Instants and intervals:** `Instant`, `Interval`, `ProperInterval`, with `hasBeginning`, `hasEnd` and `inside`.
- **Positions:** `inXSDDateTimeStamp`, `inXSDDate`, `inTimePosition`, against a temporal reference system (`TRS`).
- **Durations:** `Duration`, `DurationDescription`, `hasDuration`.
- **Calendar descriptions:** `DateTimeDescription`, `DayOfWeek`, `MonthOfYear`, `TimeZone`, `TemporalUnit`.
- **Interval relations:** `intervalBefore`, `intervalMeets`, `intervalOverlaps`, `intervalDuring`, `intervalContains` and the other Allen relations.

# Where it fits

For a single timestamp on a resource, a typed literal is enough: `dcterms.issued` or `prov.startedAtTime` with `datatype: xsd:dateTime`. Use Time when the period itself matters: when a membership, post or project runs, how two periods relate, or a recurring day or unit. [ORG](../org/index.md) memberships take a `memberDuring` interval. [DCAT](../dcat/index.md) temporal coverage and [PROV](../prov/index.md) activities can use intervals too.

# What's deployed

| Resources | Kind | Count | Query |
|---|---|---|---|
| Kinds in `time.chthonios.org/v1` | `CustomResourceDefinition` | 20, for example `TemporalEntity`, `Instant`, `Interval`, `ProperInterval`, `Duration`, `DurationDescription`, `DateTimeDescription`, `TemporalUnit`, `DayOfWeek`, `MonthOfYear`, `TimeZone`, `TRS` | [list](../../kinds/CustomResourceDefinition?w=name%20like%20time-chthonios-org-v1%25&offset=0&limit=25) |
| Classes | 20 `Class` (`owl.chthonios.org/v1`), 3 `Datatype` (`rdfs.chthonios.org/v1`: `generalDay`, `generalMonth`, `generalYear`) | 23 | [Class](../../namespaces/time/Class?apiVersion=owl.chthonios.org/v1&offset=0&limit=25), [Datatype](../../namespaces/time/Datatype?apiVersion=rdfs.chthonios.org/v1&offset=0&limit=25) |
| Properties | 31 `ObjectProperty`, 25 `DatatypeProperty`, 1 `TransitiveProperty`, 1 `FunctionalProperty` | 58 | [ObjectProperty](../../namespaces/time/ObjectProperty?apiVersion=owl.chthonios.org/v1&offset=0&limit=25), [TransitiveProperty](../../namespaces/time/TransitiveProperty?apiVersion=owl.chthonios.org/v1&offset=0&limit=25), [DatatypeProperty](../../namespaces/time/DatatypeProperty?apiVersion=owl.chthonios.org/v1&offset=0&limit=25), [FunctionalProperty](../../namespaces/time/FunctionalProperty?apiVersion=owl.chthonios.org/v1&offset=0&limit=25) |
| Days of the week | `DayOfWeek`: `Monday` ... `Sunday` | 7 | [list](../../namespaces/time/DayOfWeek?apiVersion=time.chthonios.org/v1&offset=0&limit=25) |
| Units | `TemporalUnit`: `unitSecond`, `unitMinute`, `unitHour`, `unitDay`, `unitWeek`, `unitMonth`, `unitYear` | 7 | [list](../../namespaces/time/TemporalUnit?apiVersion=time.chthonios.org/v1&offset=0&limit=25) |
| The ontology `time` | `Ontology` (`owl.chthonios.org/v1`) | 1 | [get](../../namespaces/time/Ontology/time?apiVersion=owl.chthonios.org/v1) |
| Statements | `Statement` (`context.chthonios.org/v1`) | 1,103 | [list](../../namespaces/time/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) |
| The graph view `index-html`, and the Statements describing it (not counted above) | `Document` (`bibo.chthonios.org/v1`), `Statement` | 1 + 9 | [index.html](index.html), [get](../../namespaces/time/Document/index-html?apiVersion=bibo.chthonios.org/v1), [statements](../../kinds/Statement?apiVersion=context.chthonios.org/v1&w=subject%20=%20bibo.chthonios.org/v1/time/Document/index-html) |

Each query link lists with `apiVersion` (required: kind names repeat across vocabularies) and pages with `offset` and `limit`. Raise `offset` by `limit` for the next page.

Labels are in a dozen languages.

Notes:
- **Renamed properties.** `dayOfWeek`, `monthOfYear`, `timeZone` and `year` share names with classes apart from case. So they're the resources `dayOfWeek-2`, `monthOfYear-2`, `timeZone-2` and `year-2`. In a `spec`, the keys are unchanged: `time: { dayOfWeek: ... }`.
- **Unit lengths.** Each unit states its length (`unitDay` `time:days 1`), using properties whose domain is `GeneralDurationDescription`. Kind `TemporalUnit` can't hold them, so those 49 values exist only as Statements, such as `unitDay-time-days`.

# Using it

```yaml
---
apiVersion: time.chthonios.org/v1
kind: Instant
metadata:
  name: "2026-01-01"
  namespace: acme
spec:
  time:
    inXSDDate: { value: "2026-01-01", datatype: xsd:date }
---
apiVersion: time.chthonios.org/v1
kind: Interval
metadata:
  name: q1-2026
  namespace: acme
spec:
  time:
    hasBeginning: { namespace: acme, apiVersion: time.chthonios.org/v1, kind: Instant, name: "2026-01-01" }
    hasEnd: { namespace: acme, apiVersion: time.chthonios.org/v1, kind: Instant, name: "2026-03-31" }
```

The schemas reject `hasBeginning` pointing at an `Interval`.

# Citations

[1] [Time Ontology in OWL](https://www.w3.org/TR/owl-time/)

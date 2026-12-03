---
okf_version: "0.3"
type: Reference
title: The time namespace (OWL-Time)
description: How chthonios holds OWL-Time, the W3C ontology of temporal entities, positions, durations, units and calendar descriptions.
tags: [time, owl-time, temporal, duration, instant, interval, vocabulary, namespace, chthonios]
status: draft
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-12-04T00:00:00Z
verified:
  - by: claude-code/claude-opus-5-5
    at: 2026-12-04T00:00:00Z
sources:
  - id: owl-time
    resource: https://www.w3.org/TR/owl-time/
    title: Time Ontology in OWL
---

OWL-Time describes temporal entities: **instants** and **intervals**, their positions on a temporal reference system (`TRS`), their **durations**, and calendar-style descriptions (`DateTimeDescription`, `DurationDescription`, `DayOfWeek`, `MonthOfYear`). It also defines the interval relations (`intervalBefore`, `intervalMeets`, `intervalOverlaps`, ...).

The source, `time/index.ttl`, is `org/w3c/time.ttl`, unchanged: 1,297 triples, 71 blank nodes (embedded), with labels in a dozen languages. It was loaded on 2026-12-04 with DCAT, ORG and vCard (PLAN item 9). Everything validated (`tools/validate.py`, 141 checks) and was applied to the local chthonios service through the Bruno collection.

| File | Contents |
|---|---|
| `CustomResourceDefinitions.yaml` | 20 kinds in `time.chthonios.org/v1`, for example `TemporalEntity`, `Instant`, `Interval`, `ProperInterval`, `Duration`, `DateTimeDescription`, `TemporalUnit`, `DayOfWeek`, `TimeZone` |
| `classes.yaml` | 23 classes: 20 `owl` `Class`, and 3 `rdfs` `Datatype` (`generalDay`, `generalMonth`, `generalYear`), which are literal types and get no kind |
| `properties.yaml` | 58 properties: 31 `ObjectProperty`, 25 `DatatypeProperty`, 1 `TransitiveProperty`, 1 `FunctionalProperty` |
| `instances.yaml` | The ontology `time:time`, the 7 days of the week (`Monday` ... `Sunday`, kind `DayOfWeek`) and the 7 units (`unitSecond` ... `unitYear`, kind `TemporalUnit`) |
| `statements.yaml` | 1,103 statements. One is about `xsd:dateTimeStamp`, which Time declares an `rdfs:Datatype`. |

One triple appears twice in the file and is loaded once.

# Names that differ only in case

Time has classes `DayOfWeek`, `MonthOfYear`, `TimeZone` and `Year`, and properties `dayOfWeek`, `monthOfYear`, `timeZone` and `year`. chthonios matches names case-insensitively, so the properties are named `dayOfWeek-2`, `monthOfYear-2`, `timeZone-2` and `year-2`, with the real CURIE in the annotation `rdf.chthonios.org/curie` (see `foaf/index.md`). In a `spec`, the keys are still `time: { dayOfWeek: ... }`.

# The units' durations

Each unit says how long it is, for example `time:unitDay time:days 1`. The properties `days`, `hours` and so on have the domain `GeneralDurationDescription`, but the units are typed only `TemporalUnit`, a subclass of `TemporalDuration`. So under RDFS the units are duration descriptions too, but a resource has one kind. These 49 values (7 units × 7 properties) are left out of the typed `TemporalUnit` resources and kept in their Statements, such as `unitDay-time-days`. This is the rule from `prov/index.md`.

# Using Time

```yaml
apiVersion: time.chthonios.org/v1
kind: Interval
metadata:
  name: q1-2026
  namespace: context
spec:
  time:
    hasBeginning: { namespace: context, apiVersion: time.chthonios.org/v1, kind: Instant, name: 2026-01-01 }
    hasEnd: { namespace: context, apiVersion: time.chthonios.org/v1, kind: Instant, name: 2026-03-31 }
```

`tools/validate.py` checks this example. It also rejects `hasBeginning` pointing at an `Interval`.

# Citations

[1] [Time Ontology in OWL](https://www.w3.org/TR/owl-time/)

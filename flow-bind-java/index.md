---
okf_version: "0.3"
type: Reference
title: How is a flow bound to Java?
description: Gather the directions for emitting flows as Java in a profile, from the directions this vocabulary supplies.
tags: [flow, binding, direction, profile, java, vocabulary, chthonios]
status: draft
---

Part of the [chthonios context reference](../context/index.md). The [Turtle vocabulary](index.ttl) defines `flow-bind-java` at `https://chthonios.org/ns/flow-bind-java#`.

# How is a flow bound to Java?

This vocabulary supplies Java's directions and the kind that gathers them. [`flow-bind`](../flow-bind/index.md) says what a direction and a binding are.

A binding with a Java profile names its package as Java does: two segments or more with a dot between, such as `flows.fadingecho`. Each segment is of small letters and digits, starts with a letter, and is no word Java keeps. The Maven group is all but the last segment, and the artifact is the last.

## One kind

`Profile` is under `flow-bind-java.chthonios.org/v1`. A profile is a set of directions that many bindings share. It may be in any namespace, and a Binding names it in full.

| Field | Holds |
| --- | --- |
| `language` | The `language` direction, `java-21`. Required |
| `component` | The core's `library`. Required |
| `naming`, `layout`, `tests` | One direction of that slot each |
| `command` | The `command` direction, `picocli`. A binding has a command line only when its profile has this |
| `api` | The `api` direction, `spring-boot`. A binding has an API only when its profile has this |
| `mutation` | The `mutation` direction, `compiler-tree-mutation`. A body's examples are tried against small breaks of it only when its profile has this |
| `provides` | For a provided interface, by its name: a `provides` direction, or the core's `supplied` |
| `bodies` | `body` directions for every node the generator can't write, in a flow bound with this profile |

Each field takes only directions of its own slot, and only Java's or the core's. The server refuses a profile that names any other.

An interface that `provides` doesn't list takes `standard-library` where Java's library answers it, and `supplied` where it doesn't. `zone.to_instant` takes `earlier-instant`.

```yaml
apiVersion: flow-bind-java.chthonios.org/v1
kind: Profile
metadata:
  name: java-library
  namespace: my-profiles
spec:
  flow-bind-java:
    language: { apiVersion: flow-bind.chthonios.org/v1, kind: Direction, namespace: flow-bind-java, name: java-21 }
    component: { apiVersion: flow-bind.chthonios.org/v1, kind: Direction, namespace: flow-bind, name: library }
    provides:
      zone.to_instant: { apiVersion: flow-bind.chthonios.org/v1, kind: Direction, namespace: flow-bind-java, name: later-instant }
    bodies:
    - { apiVersion: flow-bind.chthonios.org/v1, kind: Direction, namespace: flow-bind-java, name: no-network }
```

## The directions

Each is a `Direction` of `flow-bind.chthonios.org/v1` in the namespace `flow-bind-java`. List them with `GET namespaces/flow-bind-java/Direction?apiVersion=flow-bind.chthonios.org/v1`.

| Direction | Slot | Mode | Says |
| --- | --- | --- | --- |
| `java-21` | `language` | `determined` | The package is written for Java 21 or later |
| `standard-library` | `provides` | `determined` | The interface is answered by the JDK's own library alone |
| `earlier-instant` | `provides`, for `zone.to_instant` | `determined` | A local time that comes twice gives the earlier instant |
| `later-instant` | `provides`, for `zone.to_instant` | `determined` | A local time that comes twice gives the later instant |
| `java-conventions` | `naming` | `determined` | Names follow Java's conventions |
| `maven` | `layout` | `determined` | The package is a Maven project, with its classes, tests and fixtures where Maven looks for them |
| `junit-5` | `tests` | `determined` | The tests are written for JUnit 5, and Maven's Surefire runs them |
| `picocli` | `command` | `determined` | A command line is built with picocli 4.7.7, in a class of its own beside the library |
| `spring-boot` | `api` | `determined` | An API is a Spring Boot starter in the package, on Spring Boot 3.5.16: an auto-configuration, a controller that serves the generated OpenAPI description, and the properties a deployment may set |
| `standard-library-only` | `body` | `instructed` | Write the body with the JDK's own library alone |
| `no-network` | `body` | `instructed` | The body opens no network connection |
| `idempotent` | `body` | `instructed` | Running the body twice is as running it once |

Java's library answers these interfaces: `regex.matches`, `regex.replace`, `float.add`, `float.sub`, `float.mul`, `float.div`, `float.sqrt`, `float.of_decimal`, `float.to_decimal`, `hash.sha256`, `compress.deflate`, `compress.inflate`, `zone.to_local` and `zone.to_instant`. Any other can only be `supplied`. A pattern of `regex.matches` and `regex.replace` is written as Java reads one.

The replacement of `regex.replace` is written as Java reads one too: `$1` is the first group. Write a plain `$` as `\$` and a plain `\` as `\\`. A replacement Java can't read has no answer.

The zone of `zone.to_local` and `zone.to_instant` is a named zone, such as `Europe/Stockholm`, or an offset, such as `+02:00`. Python's library takes only a named zone.

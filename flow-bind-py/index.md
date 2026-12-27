---
okf_version: "0.3"
type: Reference
title: How is a flow bound to Python?
description: Gather the directions for emitting flows as Python in a profile, from the directions this vocabulary supplies.
tags: [flow, binding, direction, profile, python, vocabulary, chthonios]
status: draft
---

Part of the [chthonios context reference](../context/index.md). The [Turtle vocabulary](index.ttl) defines `flow-bind-py` at `https://chthonios.org/ns/flow-bind-py#`.

# How is a flow bound to Python?

This vocabulary supplies Python's directions and the kind that gathers them. [`flow-bind`](../flow-bind/index.md) says what a direction and a binding are.

## One kind

`Profile` is under `flow-bind-py.chthonios.org/v1`. A profile is a set of directions that many bindings share. It may be in any namespace, and a Binding names it in full.

| Field | Holds |
| --- | --- |
| `language` | A `language` direction. Required |
| `component` | The core's `library`. Required |
| `naming`, `layout`, `tests` | One direction of that slot each |
| `command` | The `command` direction, `argparse`. A binding has a command line only when its profile has this |
| `api` | The `api` direction, `fastapi`. A binding has an API only when its profile has this |
| `mutation` | The `mutation` direction, `ast-mutation`. A body's examples are tried against small breaks of it only when its profile has this |
| `provides` | For a provided interface, by its name: a `provides` direction, or the core's `supplied` |
| `bodies` | `body` directions for every node the generator can't write, in a flow bound with this profile |

Each field takes only directions of its own slot, and only Python's or the core's. The server refuses a profile that names any other.

An interface that `provides` doesn't list takes `standard-library` where Python's library answers it, and `supplied` where it doesn't. `zone.to_instant` takes `earlier-instant`.

```yaml
apiVersion: flow-bind-py.chthonios.org/v1
kind: Profile
metadata:
  name: python-library
  namespace: my-profiles
spec:
  flow-bind-py:
    language: { apiVersion: flow-bind.chthonios.org/v1, kind: Direction, namespace: flow-bind-py, name: python-3-12 }
    component: { apiVersion: flow-bind.chthonios.org/v1, kind: Direction, namespace: flow-bind, name: library }
    provides:
      zone.to_instant: { apiVersion: flow-bind.chthonios.org/v1, kind: Direction, namespace: flow-bind-py, name: later-instant }
    bodies:
    - { apiVersion: flow-bind.chthonios.org/v1, kind: Direction, namespace: flow-bind-py, name: no-network }
```

## The directions

Each is a `Direction` of `flow-bind.chthonios.org/v1` in the namespace `flow-bind-py`. List them with `GET namespaces/flow-bind-py/Direction?apiVersion=flow-bind.chthonios.org/v1`.

| Direction | Slot | Mode | Says |
| --- | --- | --- | --- |
| `python-3-12` | `language` | `determined` | The package is written for Python 3.12 or later |
| `standard-library` | `provides` | `determined` | The interface is answered by Python's standard library alone |
| `earlier-instant` | `provides`, for `zone.to_instant` | `determined` | A local time that comes twice gives the earlier instant |
| `later-instant` | `provides`, for `zone.to_instant` | `determined` | A local time that comes twice gives the later instant |
| `pep-8` | `naming` | `determined` | Names follow PEP 8 |
| `src-layout` | `layout` | `determined` | Modules are under `src`, and tests beside them under `tests` |
| `unittest` | `tests` | `determined` | The tests are written for the standard library's `unittest` |
| `argparse` | `command` | `determined` | A command line is built with the standard library's `argparse` and installed as a script |
| `fastapi` | `api` | `determined` | An API is a FastAPI application that serves the generated OpenAPI description. FastAPI has to be installed to run it |
| `standard-library-only` | `body` | `instructed` | Write the body with the standard library alone |
| `no-network` | `body` | `instructed` | The body opens no network connection |
| `idempotent` | `body` | `instructed` | Running the body twice is as running it once |

Python's library answers these interfaces: `regex.matches`, `regex.replace`, `float.add`, `float.sub`, `float.mul`, `float.div`, `float.sqrt`, `float.of_decimal`, `float.to_decimal`, `hash.sha256`, `compress.deflate`, `compress.inflate`, `zone.to_local` and `zone.to_instant`. Any other can only be `supplied`.

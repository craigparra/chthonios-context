---
okf_version: "0.3"
type: Reference
title: How is a flow bound to JavaScript?
description: Gather the directions for emitting flows as JavaScript in a profile, from the directions this vocabulary supplies.
tags: [flow, binding, direction, profile, javascript, vocabulary, chthonios]
status: draft
---

Part of the [chthonios context reference](../context/index.md). The [Turtle vocabulary](index.ttl) defines `flow-bind-js` at `https://chthonios.org/ns/flow-bind-js#`.

# How is a flow bound to JavaScript?

This vocabulary supplies JavaScript's directions and the kind that gathers them. [`flow-bind`](../flow-bind/index.md) says what a direction and a binding are.

## One kind

`Profile` is under `flow-bind-js.chthonios.org/v1`. A profile is a set of directions that many bindings share. It may be in any namespace, and a Binding names it in full.

| Field | Holds |
| --- | --- |
| `language` | The `language` direction, `node-22`. Required |
| `component` | The core's `library`. Required |
| `naming`, `layout`, `tests` | One direction of that slot each |
| `command` | The `command` direction, `parse-args`. A binding has a command line only when its profile has this |
| `api` | One `api` direction, `express` or `hono`. A binding has an API only when its profile has this |
| `mutation` | The `mutation` direction, `acorn-mutation`. A body's examples are tried against small breaks of it only when its profile has this |
| `provides` | For a provided interface, by its name: a `provides` direction, or the core's `supplied` |
| `bodies` | `body` directions for every node the generator can't write, in a flow bound with this profile |

Each field takes only directions of its own slot, and only JavaScript's or the core's. The server refuses a profile that names any other.

An interface that `provides` doesn't list takes `runtime` where the package's runtime answers it, and `supplied` where it doesn't. `zone.to_instant` takes `earlier-instant`.

```yaml
apiVersion: flow-bind-js.chthonios.org/v1
kind: Profile
metadata:
  name: javascript-library
  namespace: my-profiles
spec:
  flow-bind-js:
    language: { apiVersion: flow-bind.chthonios.org/v1, kind: Direction, namespace: flow-bind-js, name: node-22 }
    component: { apiVersion: flow-bind.chthonios.org/v1, kind: Direction, namespace: flow-bind, name: library }
    provides:
      zone.to_instant: { apiVersion: flow-bind.chthonios.org/v1, kind: Direction, namespace: flow-bind-js, name: later-instant }
    bodies:
    - { apiVersion: flow-bind.chthonios.org/v1, kind: Direction, namespace: flow-bind-js, name: no-network }
```

## The directions

Each is a `Direction` of `flow-bind.chthonios.org/v1` in the namespace `flow-bind-js`. List them with `GET namespaces/flow-bind-js/Direction?apiVersion=flow-bind.chthonios.org/v1`.

| Direction | Slot | Mode | Says |
| --- | --- | --- | --- |
| `node-22` | `language` | `determined` | The package is written for Node 22 or later, as ES modules |
| `runtime` | `provides` | `determined` | The interface is answered by the package's own runtime, which imports nothing |
| `earlier-instant` | `provides`, for `zone.to_instant` | `determined` | A local time that comes twice gives the earlier instant |
| `later-instant` | `provides`, for `zone.to_instant` | `determined` | A local time that comes twice gives the later instant |
| `camel-case` | `naming` | `determined` | Functions and fields are in camel case, classes in Pascal case and files in kebab case |
| `package-exports` | `layout` | `determined` | A `package.json` lists what the package exports. Modules are under `src`, and tests beside them under `test` |
| `node-test` | `tests` | `determined` | The tests are written for Node's own test runner |
| `parse-args` | `command` | `determined` | A command line is built with `parseArgs` of Node's own `util` module and installed as a `bin`. Nothing is installed to run it |
| `express` | `api` | `determined` | An API is an Express application that serves the generated OpenAPI description. It needs `express` 5.3.0 |
| `hono` | `api` | `determined` | An API is a Hono application that serves the generated OpenAPI description and imports nothing from Node. It needs `hono` 5.0.6, and `@hono/node-server` 2.2.0 to serve it on Node |
| `acorn-mutation` | `mutation` | `determined` | Each body that has examples is broken in small ways, one at a time, and the examples run on each break in a copy of the package. It needs `acorn` 8.19.2 for development, and a body never does |
| `web-standards-only` | `body` | `instructed` | Write the body with what web standards give alone |
| `no-network` | `body` | `instructed` | The body opens no network connection |
| `idempotent` | `body` | `instructed` | Running the body twice is as running it once |

The package's runtime answers these interfaces: `regex.matches`, `regex.replace`, `float.add`, `float.sub`, `float.mul`, `float.div`, `float.sqrt`, `float.of_decimal`, `float.to_decimal`, `hash.sha256`, `compress.deflate`, `compress.inflate`, `zone.to_local` and `zone.to_instant`. Any other can only be `supplied`.

- **`regex.*`** is JavaScript's `RegExp` in Unicode mode. A replacement means what JavaScript's `replace` says: `$1` is a group, `$&` the match and `$$` a dollar sign. A pattern that JavaScript can't read has no answer. Nothing guards against a pattern that backtracks without end, so don't run one that a stranger wrote.
- **`zone.*`** takes a zone's name as IANA writes it, such as `Europe/Paris`, or `UTC`. An offset such as `+01:00`, an abbreviation such as `EST` and a name in another case have no answer.
- **`compress.inflate`** has no answer for a stream that holds more than 64 MiB.
- **A provided interface answers at once.** A method that returns a promise is a `TypeError`.
- **An API reads each body as the bytes that were sent,** and the package's own reader reads their text. A whole number of any size, a decimal's scale and a float's bits arrive as they were written.
- **A profile has one `api` direction.** To emit a flow with each, write a profile and a binding for each.

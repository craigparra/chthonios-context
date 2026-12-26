---
okf_version: "0.3"
type: Reference
title: How is a flow bound to JavaScript?
description: Name JavaScript as the language a flow is emitted in, with the one direction this vocabulary supplies so far.
tags: [flow, binding, direction, profile, javascript, vocabulary, chthonios]
status: draft
---

Part of the [chthonios context reference](../context/index.md). The [Turtle vocabulary](index.ttl) defines `flow-bind-js` at `https://chthonios.org/ns/flow-bind-js#`.

# How is a flow bound to JavaScript?

This vocabulary supplies JavaScript's directions and the kind that gathers them. [`flow-bind`](../flow-bind/index.md) says what a direction and a binding are.

It names the language and no more yet. No generator follows it, so the flow service refuses a binding whose profile is JavaScript's, by name.

## One kind

`Profile` is under `flow-bind-js.chthonios.org/v1`. A profile is a set of directions that many bindings share. It may be in any namespace, and a Binding names it in full.

| Field | Holds |
| --- | --- |
| `language` | The `language` direction, `node-22`. Required |
| `component` | The core's `library`. Required |

A profile has no other field yet. The server refuses a profile that gives one, and one that names another vocabulary's language.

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
```

## The directions

Each is a `Direction` of `flow-bind.chthonios.org/v1` in the namespace `flow-bind-js`. List them with `GET namespaces/flow-bind-js/Direction?apiVersion=flow-bind.chthonios.org/v1`.

| Direction | Slot | Mode | Says |
| --- | --- | --- | --- |
| `node-22` | `language` | `determined` | The package is written for Node 22 or later, as ES modules |

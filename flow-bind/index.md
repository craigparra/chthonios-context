---
okf_version: "0.3"
type: Reference
title: How is a flow bound to a language?
description: Say what a flow is emitted as with a binding and directions, which name and refer and hold no source in any language.
tags: [flow, binding, direction, profile, generator, vocabulary, chthonios]
status: draft
---

Part of the [chthonios context reference](../context/index.md). The [Turtle vocabulary](index.ttl) defines `flow-bind` at `https://chthonios.org/ns/flow-bind#`.

# How is a flow bound to a language?

A [flow](../flow/index.md) says what a program does and nothing about a language. A binding says what the flow is emitted as. It gives directions, and it never holds source in the target language.

This vocabulary is the core that every language shares. Each language has a vocabulary of its own, named `flow-bind-<language>`, with its directions and its profiles. [`flow-bind-py`](../flow-bind-py/index.md) is Python's.

## Two kinds

Both are under `flow-bind.chthonios.org/v1`.

| Kind | What it is |
| --- | --- |
| Binding | Ties one Flow to one profile, and gives the names: the package, and what it exports |
| Direction | One thing a profile or a binding may direct. Its `comment` is the instruction, in plain prose |

## A direction

A direction is a term of a vocabulary, in that vocabulary's namespace. It has a `label` and a `comment` under `rdfs`, and these under `flow-bind`:

| Field | Holds |
| --- | --- |
| `slot` | What it directs: `language`, `component`, `provides`, `body`, `naming`, `layout` or `tests` |
| `mode` | Who follows it: `determined` or `instructed` |
| `interface` | For the `provides` slot, the one provided interface it answers. Without it, the direction fits any |

A `determined` direction is one a generator follows: it writes the code. An `instructed` direction is one the author of what a generator can't write is told. The generated tests judge what that author writes.

A `provides` direction says how a provided interface is answered. A `body` direction says how the body of a node with no `transform` is written.

The core has two directions, which every language shares:

| Direction | Slot | Mode | Says |
| --- | --- | --- | --- |
| `library` | `component` | `determined` | The flow is emitted as a library, with no entry point of its own |
| `supplied` | `provides` | `instructed` | The package gives no answer for the interface. Whoever uses or completes it supplies one |

List them all with `GET namespaces/flow-bind/Direction?apiVersion=flow-bind.chthonios.org/v1`.

## A binding

A binding is in its flow's namespace.

| Field | Holds |
| --- | --- |
| `binds` | The Flow. Required |
| `profile` | A Profile of one language's vocabulary, written out in full with its `apiVersion`. Required |
| `package` | The package's name: at most 63 small letters, digits and `_`, starting with a letter. Required |
| `exports` | Names the package exports. Each has a `name` and the `flows` it stands for |
| `bodies` | For a node the generator can't write, by the node's name, or `<flow>/<node>` for a node of a flow that the bound one runs: a list of `body` directions, which apply after the profile's |

An export with several flows is one name that takes the input of any of them.

```yaml
apiVersion: flow-bind.chthonios.org/v1
kind: Binding
metadata:
  name: echo-python
  namespace: my-flows
spec:
  flow-bind:
    binds: { apiVersion: flow.chthonios.org/v1, kind: Flow, name: echo-text }
    profile: { apiVersion: flow-bind-py.chthonios.org/v1, kind: Profile, namespace: my-profiles, name: python-library }
    package: fading_echo
    exports:
    - name: echo
      flows:
      - { apiVersion: flow.chthonios.org/v1, kind: Flow, name: echo-text }
      - { apiVersion: flow.chthonios.org/v1, kind: Flow, name: echo-words }
```

The server refuses a binding with a field it doesn't know, a `bodies` entry that is text, or a `profile` that isn't a language's Profile.

## Checking a binding

A Binding has one verb beyond the standard ones, which the flow service answers:

```
POST /iac/namespaces/<ns>/Binding/<name>/check?apiVersion=flow-bind.chthonios.org/v1
```

The body is `{}`, or `{"allowOpen": true}` for a flow that is open. The reply says whether the flow can be emitted with the binding as it stands:

| Field | Holds |
| --- | --- |
| `emits` | Whether it can |
| `reasons` | Why not, when it can't: a direction the generator doesn't have, a name it refuses, a flow that is open or unsound |
| `flow` | The flow the binding is of |
| `bindingDigest`, `graph`, `output` | The digests an emit would record now |
| `record` | The name of the binding's [FlowEmit](../flow/index.md) |
| `current` | Whether that record is stored and holds these digests |

Nothing is stored. To emit, use the Flow's `emit` verb with the binding's name. Without the flow service and its Routes the verb fails with a 500, and every other verb works.

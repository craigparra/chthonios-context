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

This vocabulary is the core that every language shares. Each language has a vocabulary of its own, named `flow-bind-<language>`, with its directions and its profiles. [`flow-bind-py`](../flow-bind-py/index.md) is Python's, and the generator follows it. [`flow-bind-js`](../flow-bind-js/index.md), [`flow-bind-java`](../flow-bind-java/index.md) and [`flow-bind-rs`](../flow-bind-rs/index.md) name JavaScript, Java and Rust, which no generator follows yet.

## Three kinds

Both are under `flow-bind.chthonios.org/v1`.

| Kind | What it is |
| --- | --- |
| Binding | Ties one Flow to one profile, and gives the names: the package, and what it exports |
| Direction | One thing a profile or a binding may direct. Its `comment` is the instruction, in plain prose |
| Examples | What the body of one node must do: for this input, exactly this output. See [Examples](#examples) |

## A direction

A direction is a term of a vocabulary, in that vocabulary's namespace. It has a `label` and a `comment` under `rdfs`, and these under `flow-bind`:

| Field | Holds |
| --- | --- |
| `slot` | What it directs: `language`, `component`, `provides`, `body`, `naming`, `layout`, `tests`, `command`, `api` or `mutation` |
| `mode` | Who follows it: `determined` or `instructed` |
| `interface` | For the `provides` slot, the one provided interface it answers. Without it, the direction fits any |

A `determined` direction is one a generator follows: it writes the code. An `instructed` direction is one the author of what a generator can't write is told. The generated tests judge what that author writes.

A `provides` direction says how a provided interface is answered. A `body` direction says how the body of a node with no `transform` is written. A `command` direction says how a command line is built, and an `api` direction how an API is.

The core has two directions, which every language shares:

| Direction | Slot | Mode | Says |
| --- | --- | --- | --- |
| `library` | `component` | `determined` | The flow is emitted as a library. An interface is a thin layer over it |
| `supplied` | `provides` | `instructed` | The package gives no answer for the interface. Whoever uses or completes it supplies one |

List them all with `GET namespaces/flow-bind/Direction?apiVersion=flow-bind.chthonios.org/v1`.

## A binding

A binding is in its flow's namespace.

| Field | Holds |
| --- | --- |
| `binds` | The Flow. Required |
| `profile` | A Profile of one language's vocabulary, written out in full with its `apiVersion`. Required |
| `package` | The package's name, as its language names one. For Python: at most 63 small letters, digits and `_`, starting with a letter. Required |
| `exports` | Names the package exports. Each has a `name` and the `flows` it stands for |
| `bodies` | For a node the generator can't write, by the node's name, or `<flow>/<node>` for a node of a flow that the bound one runs: a list of `body` directions, which apply after the profile's |
| `judgedBy` | For a node the generator can't write, named as in `bodies`: a reference to the `Examples` its body is judged by. See [Examples](#examples) |
| `interfaces` | The interfaces the package has over its library. See [An interface](#an-interface) |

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

## An interface

The package is a library: it works with the language's types and knows no content type. An interface is a layer over it that turns what arrives into a flow's input, runs the flow, and turns the result back. A command line leans to plain text. An API leans to JSON. Both always take JSON.

| Field | Holds |
| --- | --- |
| `kind` | `command` or `api` |
| `name` | A command's name, of at most 63 small letters, digits and `-`, starting with a letter. An API's title, of at most 80 characters |
| `operations` | The flows it fronts. A command has exactly one. An API has one or more |

Each operation has:

| Field | Holds |
| --- | --- |
| `flow` | The Flow: the bound one, or a flow it runs. Required |
| `content` | The field of the flow's input that plain text fills. It must be `Text`. Without it, the operation takes JSON only |
| `plain` | By the case of an ending: the field of its value that is given as plain text. An ending that isn't here is given as JSON |
| `fails` | The endings, by case, that mean failure |
| `quiet` | The handoffs, by node, that are a quiet success. A node of a flow that the operation's flow runs is `<flow>/<node>` |

A quiet handoff is an acknowledgement: the flow took its input and passed it on, and there is nothing to say. A command prints nothing and exits with 0, and an API replies 204 with no body.

```yaml
    interfaces:
    - kind: command
      name: fading-echo
      operations:
      - flow: { apiVersion: flow.chthonios.org/v1, kind: Flow, name: echo-text }
        content: text
        plain: { Spoken: text }
        quiet: [echo-words/silent]
    - kind: api
      name: Fading echo
      operations:
      - flow: { apiVersion: flow.chthonios.org/v1, kind: Flow, name: echo-text }
        content: text
        plain: { Spoken: text }
        quiet: [echo-words/silent]
```

An API has one `POST` path for each operation, named as the flow is, and an OpenAPI description of them. A request is JSON of the flow's input. Where `content` is named it may be plain text, with the input's other fields as query parameters. The reply is JSON, or plain text for an ending with a `plain` field when the caller asks for it or sent plain text.

| Status | When |
| --- | --- |
| 200 | The flow ended |
| 204 | It handed off at a `quiet` node |
| 400 | It ended in a case in `fails` |
| 422 | The input isn't of the flow's input type |
| 202 | It rests waiting, or handed off at a node that isn't `quiet` |
| 501 | It rests where nothing answers yet |

A binding has a command only when its profile has a `command` direction, and an API only when it has an `api` direction. The server refuses an interface with a field it doesn't know, a command with two operations, and a name that isn't one. The flow service says whether the flow, the fields, the cases and the nodes it names are there and fit, when the binding is [checked](#checking-a-binding) or emitted.

## Examples

An `Examples` says what the body of one node must do, as data: for this input, exactly this output. The generator can't
write the body of an effect or a relation node, and its tests check only that an output has the right type and keeps
the node's contract. A body that returns one constant passes those. The examples are what tell a right body from it.

An `Examples` names no language. Each binding of one flow names the same one in `judgedBy`, so one set judges the
node's body in every language.

| Field | Holds |
| --- | --- |
| `flow` | The flow whose node it is for |
| `node` | The node: an effect or a relation node of that flow |
| `cases` | At least one example. Each has a `name`, an `in` and an `out`, and may have `shown` |
| `survivors` | The most small breaks of a body that may still pass every example. Without it, they are only reported |

- **`in` and `out` are JSON of the node's input and output types,** written as a fixture's are. An `out` of `null`
  says the body must give no answer.
- **`shown` says whether whoever writes the body may see the example.** It is false unless given. A hidden example
  judges a body that was written without sight of it.
- **A flow's own examples are weaker.** They say an output a node may give. These say the one it must.

The server refuses an `Examples` with no case, a case without a `name`, an `in` or an `out`, a case with any other
field, and a `survivors` below zero. Whether a case is of the node's types and keeps its contract is checked when a
package is emitted, by the program that has the flow.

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

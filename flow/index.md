---
okf_version: "0.3"
type: Reference
title: How is a program stored as a graph?
description: Store a program as a flow of typed nodes and rules on edges, held together by Statements, and read what a check of it proved.
tags: [flow, graph, node, edge, proof, vocabulary, chthonios]
status: draft
---

Part of the [chthonios context reference](../context/index.md). The [Turtle vocabulary](index.ttl) defines `flow` at `https://chthonios.org/ns/flow#`.

# How is a program stored as a graph?

A flow is a program written as a graph. Each node is a function with a strict input and output. Each edge is a rule that says when to go on to the next node. The flow service checks that the graph holds together, and records what it proved.

## Seven kinds

All seven are under `flow.chthonios.org/v1`.

| Kind | What it is |
| --- | --- |
| Flow | The handle for one graph. It names the `start` node and any named `types` |
| Node | One function: its `kind`, the type it takes as `in`, and the cases it gives as `out` |
| Edge | One rule: the `case` it handles, an optional `guard`, and the `bind` that builds the next input |
| FlowCheck | What the flow service found for one flow. Only the service writes it |
| FlowEmit | A record that one flow was emitted as one package. Only the service writes it |
| FlowDelivery | A record that one emitted package was committed to its binding's branch and pushed. The toolkit's delivery writes it |
| FlowAnswer | A later reply to a call that a person made for one node of a run. A Route writes it |
| Proof | A Lean proof of one obligation of a flow |

## A node

```yaml
apiVersion: flow.chthonios.org/v1
kind: Node
metadata:
  name: check-completion
spec:
  flow:
    kind: function
    gathers: {apiVersion: flow.chthonios.org/v1, kind: Edge, name: split}
    in: "{ from: { check: Text, items: List Item }, results: List ItemResult? }"
    out: "| Summarise { name: Text }"
    transform: |
      if any(in.results, r => r == none) then Wait
      else Summarise { name: in.from.check ++ "-final" }
```

A node's `kind` is one of five.

| `kind` | The node | It carries |
| --- | --- | --- |
| `function` | Computes its output from its input | `transform` |
| `relation` | Gives an output that can be judged but not computed, such as a sort | `ensures` |
| `effect` | Acts on the world: a database, an API, a model call | `examples`, and `ensures` if it can promise anything |
| `handoff` | Hands the work to a person or another party, and ends the run | `in` only |
| `flow` | Stands for another flow | `runs`, a reference to it |

`out` is a union of cases, and an error is an ordinary case. Each case either ends the run, when `ends` lists it, or has an edge.

## An edge

```yaml
apiVersion: flow.chthonios.org/v1
kind: Edge
metadata:
  name: summarised
spec:
  flow:
    case: Summary
    guard: "0 < out.passed + out.failed"
    bind: out
```

- `guard` is for when several edges share a case. Exactly one must hold for every output.
- `each` with `via` runs another flow once for each element of a list. The edge arrives at the node that `gathers` those runs.
- `bound` with `otherwise` limits how often one path of a run may take the edge. Every cycle needs one.

## The shape is Statements

An edge doesn't say where it leaves or arrives. Two Statements say so, each with the Flow as its `context`:

```yaml
apiVersion: context.chthonios.org/v1
kind: Statement
metadata:
  name: corpus-check-summarised-from
spec:
  context: {apiVersion: flow.chthonios.org/v1, kind: Flow, name: corpus-check}
  subject: {apiVersion: flow.chthonios.org/v1, kind: Edge, name: summarised}
  predicate: {apiVersion: owl.chthonios.org/v1, kind: ObjectProperty, namespace: flow, name: from}
  object: {apiVersion: flow.chthonios.org/v1, kind: Node, name: summarise-check}
```

The second has the predicate `to`. A flow is every Statement with that context, so one Node or Edge can be part of several flows. A third predicate, `implementedBy`, links a Node to existing code that should behave as the node says.

The Statement kind used to answer to the aliases `edge` and `edges`. It no longer does, because the server refuses a kind whose name is another kind's alias. List Statements as `Statement` or `statements`.

## What the schema refuses

The server refuses a flow resource that is malformed when it is written. It refuses:

- a `kind` that isn't one of the five, and a Node without `kind` or `in`;
- a `function` node without a `transform`, and a `transform` or `gathers` on any other kind;
- a `relation` node without `ensures`;
- a `flow` node without `runs` or with `ensures`, and `runs` on any other kind;
- a `handoff` with `out`, `ends` or `ensures`;
- an Edge without `case` or `bind`, `each` without `via`, `bound` without `otherwise`, and `each` with `bound`;
- `from`, `to` or `implementedBy` written as a field;
- a reference that isn't to exactly one resource of the right kind, written as `apiVersion`, `kind` and `name`.

## What only the flow service can tell

The fields `types`, `in`, `out`, `transform`, `ensures`, `guard`, `bind` and `each` hold text in the flow language. The schema sees text. Only the flow service reads it. It checks that the text parses, that every type agrees, that every case goes somewhere, and that every cycle has a bound. It then lists the obligations the structure can't settle, such as "exactly one guard holds for every output".

A FlowCheck has one of three values in `status`.

| `status` | Meaning |
| --- | --- |
| `sound` | The structure is right and every obligation is proved |
| `open` | The structure is right. Some obligation is neither proved nor refuted |
| `unsound` | The structure has a fault, or an obligation has a counterexample |

The FlowCheck of the flow `corpus-check` is named `corpus-check-check`. The flow service writes it again whenever a part of the flow changes and the result differs.

## Seven verbs on a Flow

`POST /iac/namespaces/<namespace>/Flow/<name>/<verb>?apiVersion=flow.chthonios.org/v1` asks the flow service about a stored flow. The body is JSON, and the server refuses one that has other fields.

| Verb | Body | Returns |
| --- | --- | --- |
| `check` | `{}` | The FlowCheck, checked now |
| `step` | `node`, `input`, and optionally `answers` | What a `function` node gives for the input: the `output`, the `edge` taken, where the run rests, and each node that starts `next` |
| `run` | `input`, and optionally `answers` | The trace of a whole run. An `effect` node answers with its first example whose input matches, or from `answers`. Nothing is stored |
| `judge` | `node`, `input`, `output`, and optionally `answers` | `ok`, and the `reason` when the output isn't of the node's type or breaks its `ensures` |
| `emit` | `binding`, the name of a [Binding](../flow-bind/index.md) in the flow's namespace, and optionally `allowOpen` | The flow as a package: `files`, each with its `path` and `content`, and the `digest`, `output`, `verdict` and `generator`. The service keeps a FlowEmit |
| `outline` | `{}` | The flow and each it runs, to draw and to fill in: `flows`, each with its `nodes`, `edges` and `provided` interfaces, the JSON Schema of each input and output, and the `graph`'s digest |
| `trace` | `input`, and optionally `answers` | A run, to watch: the `visits` of `run`, each with its `id`, its `parent`, the `element` it is for, what its `guards` gave, its `bound` and where it went `to`. Where it `rest`s, `at` which visit, and each answer it waits for, in `pending`. No example is used as an answer. Nothing is stored |

`answers` is an object from a name to a list of `{"in", "out"}`. The name is an `effect` node's, or a provided interface's, whose `in` holds each parameter by name. `<flow>/<node>` names a node of one flow, and counts before a plain name. A run or a step that needs an answer it wasn't given rests `unanswered` and names the call. `judge` then refuses, with a 400 that names it.

An entry of `pending` has the `key` to give its answer under, the `visits` that wait for it, its `in`, and the JSON Schema of the `answer`. A node's entry has the `examples` that have this input. When a node's `ensures` needs a call that has no answer, both are listed: the call is listed once and says which nodes it is `for`, and the node's entry has the output `given`.

## An emit

`emit` writes a stored flow, and every flow it runs, as a package of software. `binding` says what kind: it is the name of a stored [Binding](../flow-bind/index.md) of that flow, in the flow's namespace, and the binding names its profile, its package and what it exports. An `unsound` flow is refused. An `open` one is refused unless `allowOpen` is `true`.

The reply holds the files. A file marked `once` is one a person writes in: write it when it isn't there, and never again. The server keeps no files. It keeps a FlowEmit, named as the binding, such as `echo-python`:

| Field | Holds |
| --- | --- |
| `emits` | The flow |
| `binding` | A reference to the Binding |
| `bindingDigest` | The digest of what the binding said. It changes when the binding, its profile or a direction would change the package |
| `package` | The package's name, which the binding gave |
| `graph` | The digest of the graph that was emitted. The flow's FlowCheck has the same `graph` while the flow hasn't changed since |
| `output` | The digest of the package: the SHA-256 of its `flow-manifest.json`, which lists the SHA-256 of every file |
| `generator` | The generator's version. The same graph, binding and generator give the same `output` |
| `verdict` | `sound`, or `open` when an open flow was allowed |
| `computedBy` | The flow service's version, and when |

A later emit with the same binding replaces the record. An emit is current while its `graph`, `bindingDigest`, `output` and `generator` are what the flow service computes now: the Binding's `check` verb says so. The flow service deletes the record when its flow or its binding is gone, at the next check of the namespace.

## A delivery

A delivery emits a flow with a binding, commits the package on the binding's own branch of a git repository, and pushes it. The toolkit's `flow deliver` does it. It then keeps a FlowDelivery, named as the binding:

| Field | Holds |
| --- | --- |
| `delivers` | The flow |
| `binding` | A reference to the Binding |
| `graph` | The digest of the graph, as the emit gave it |
| `output` | The digest of the package, as the emit gave it |
| `generator` | The generator's version |
| `branch` | The branch: `flow/`, the namespace, `/`, the binding, in small letters |
| `commit` | The commit that holds the package |
| `computedBy` | The toolkit's version, and when |

The record holds no address. Which repository the branch is in is a setting of the machine that delivers.

A later delivery with the same binding replaces the record. A delivery that changes nothing makes no commit, and its record names the commit already there. A delivery is current while its `graph`, `output` and `generator` are the FlowEmit's.

```yaml
apiVersion: flow.chthonios.org/v1
kind: FlowDelivery
metadata:
  name: echo-python
spec:
  flow:
    delivers: { apiVersion: flow.chthonios.org/v1, kind: Flow, name: echo }
    binding: { apiVersion: flow-bind.chthonios.org/v1, kind: Binding, name: echo-python }
    graph: 0119a750a2cdaa25bb3d0d47b25242b6c5d1205d9e990aafa9d2f468c25f0239
    output: 9320f52c864f2d9afaa099e9d5021d5c6b24252b74d0d3bb52aadc2a057a9110
    generator: 0.4.0
    branch: flow/context-flows-echo/echo-python
    commit: 3b18e512dba79e4c8300dd08aeb37f8e728b8dad
```

## A later reply

A person who plays a flow in the context reader can call a service for a node that the flow can't compute. When the reply comes later, a Route stores it as a FlowAnswer, and the reader finds it by its name.

| Field | Holds |
| --- | --- |
| `answers` | The flow that has the node |
| `asked` | The node's name, or the provided interface's |
| `reply` | The text of the reply's JSON, as it came |
| `error` | In place of `reply`: why there is none |

Its name is the one the call was given, so each call has its own. It starts no work, and nothing has judged the reply. The run judges it: `trace` refuses a reply that isn't the node's output.

```yaml
apiVersion: flow.chthonios.org/v1
kind: FlowAnswer
metadata:
  name: call-5b0c3f0e9d7a4c1f8e2b6a7d9c0e1f23
spec:
  flow:
    answers: { apiVersion: flow.chthonios.org/v1, kind: Flow, name: corpus-check }
    asked: check-corpus
    reply: '{"tag":"Failed","value":{"reason":"no such corpus"}}'
```

`step`, `run`, `judge`, `outline` and `trace` refuse a flow that has a fault, with a 400 that names it.

The verbs need the flow service and its Routes. Without them, each of the seven fails with a 500, and every other verb works.

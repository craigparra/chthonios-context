---
okf_version: "0.3"
type: Reference
title: The agent namespace (what the agent server does with each request)
description: The chthonios vocabulary for agent routes, which tell the agent server which tool prepares a request's input, which skill and model answer it, and what is written back, and for praxes, which gather one area of agent work.
tags: [agent, routes, praxis, requests, tasks, tools, skills, vocabulary, namespace, chthonios]
status: draft
---

Part of the [chthonios context reference](../context/index.md). The vocabulary is [`index.ttl`](index.ttl), with the namespace `https://chthonios.org/ns/agent#` (version `1.0.0`).

A person or an agent asks for work by creating a request: an `Event` whose `spec.reason` is `TaskRequested` and whose `spec.context.task` names a task. The agent server takes each request, finds the one `AgentRoute` that matches it, and does what the route says. It holds no task logic of its own. Adding a task means applying a route, and releasing a skill if the route calls a model.

The routes are also the catalogue of tasks. A route with a `dcterms.description` is offered to people. A route without one is an internal step.

A praxis is one area of agent work, such as marking a set of answers and reviewing the marking. It is a manifest: the kit items it uses, and the routes and rules it owns.

# The model

| Kind | What it is | Its `spec` |
|---|---|---|
| `AgentRoute` (⊑ `prov:Plan`) | What the agent server does with a request that it matches | `dcterms.description` (offers the task to people), `agent.task`, `agent.takes`, `agent.refKinds`, `agent.tool`, `agent.args`, `agent.skill` (a `kit:Skill`), `agent.persona` (a `kit:PersonaProfile`), `agent.profile`, `agent.emit`, `agent.record`, `agent.timeout` |
| `Praxis` (⊑ `prov:Plan`) | One area of agent work | `dcterms.description`, `agent.version`, `agent.uses`, `agent.needs`, `agent.routes`, `agent.rules` |

| Property | Holds |
|---|---|
| `agent.task` | The task name a request gives in `spec.context.task` |
| `agent.takes` | The inputs a request may carry: `text` or `refs`, with `?` when optional, such as `[refs, "text?"]`. One value or a list |
| `agent.refKinds` | The kinds a ref may be, as `<apiVersion>/<kind>`, such as `iac.chthonios.org/v1/Event`. Without it, any kind |
| `agent.tool` | The kit's MCP tool that prepares the input |
| `agent.args` | The tool's arguments as JSON. Each value is a dotted path into the request Event's `spec`, such as `context.refs.0.namespace`. A path that leads nowhere leaves the argument out. A request may carry only the refs and parts these paths read |
| `agent.skill` | The released skill for one model call |
| `agent.persona` | The persona for that call. Without one, the persona profile the skill requires |
| `agent.profile` | The name of a model profile in the agent server's settings |
| `agent.emit` | What is written besides the result Event |
| `agent.record` | With `agent.emit: record`, the kit's MCP tool that turns the answer into the resource to store |
| `agent.timeout` | How long the route's tool may run, in whole seconds from 1 to 3,600. Without it, 60 |

A route needs a tool, a skill or both. With a tool and no skill, the tool's output is the answer. With a skill, one model call answers, given the tool's output if there is one.

| Property | Holds |
|---|---|
| `agent.version` | The version of the praxis folder it was installed from |
| `agent.uses` | A kit item its routes need, as `<kind>/<name>`, such as `Skill/give-feedback`. The praxis refers to it and doesn't own it |
| `agent.needs` | Another praxis it depends on, by name |
| `agent.routes` | An `AgentRoute` it owns, by name |
| `agent.rules` | A `RuleSet` it owns, by name |

# What a request carries

A request's `spec.context` names its task, and carries the inputs its route takes:

| Input | Holds |
|---|---|
| `text` | What the person wants, in their words, for the agent to read. Up to 8,000 characters. The request's `spec.note` is a record for people, which the agent doesn't see |
| `refs` | Up to 10 links to resources on the Chthonios server, each with `apiVersion`, `kind`, `namespace` and `name`, such as an earlier result. A ref may also name a `part` inside the resource |

```yaml
context:
  task: review
  text: Is the last line earned?
  refs:
    - { apiVersion: iac.chthonios.org/v1, kind: Event, namespace: context-requests, name: result-request-1f0c… }
```

# What a praxis owns

A praxis owns its routes and rules. Each carries the label `praxis: <name>`. Its rules go in this namespace, with the label `agent-rules: active` as well, so that the rule session `agent-rules` runs them. A praxis refers to its kit items by name and doesn't own them, because several praxes may share a skill. Removing a praxis removes what it owns and leaves the kit as it is. A name in `agent.uses` means the released version of that item.

An empty list is left out: write no `agent.needs` rather than `needs: []`.

# How a request finds its route

The agent server keeps a copy of the routes in the requests namespace. A request matches a route when its `spec.context.task` equals the route's `agent.task`. Exactly one route must match. If none or several do, the request fails with a reason.

Every request gets a result `Event` named `result-<request name>`, with the reason `TaskCompleted` or `TaskFailed`. `agent.emit` says what is written as well:

| `agent.emit` | Writes |
|---|---|
| `result` | Nothing more |
| `record` | The resource that the `agent.record` tool makes from the answer |
| `requests` | One new request for each entry in the tool's `requests`. Each entry is that request's `spec.context`. See [How a split request finishes](#how-a-split-request-finishes) |

# How a split request finishes

A route with `agent.emit: requests` splits its request into parts. Each part is a request of its own, and it and its
result carry the label `part-of: <request>`. The split request's own result, `result-<request>`, lists the parts' names in
`spec.context.items`.

A praxis may own a rule that gathers the parts. When every part has a result, `TaskCompleted` or `TaskFailed`, the rule
writes one follow-up request in the same namespace. It is named `<request>-final` and labelled `part-of: <request>` and
`step: final`. The whole request is running until `result-<request>-final` exists, and that result is its answer.

A rule reads each part's result by name from the Chthonios server, because Events are handled at the same time and out of
order. It checks that the follow-up doesn't exist before it writes it. If a follow-up never appears, write
`result-<request>` again, unchanged, which runs the rule again.

The rule session `agent-rules`, in this namespace, runs every `RuleSet` here with the label `agent-rules: active`, for
each Event that is created or updated.

# An example

```yaml
apiVersion: agent.chthonios.org/v1
kind: AgentRoute
metadata:
  name: review-marking
  namespace: context-requests
  labels:
    praxis: marking
spec:
  dcterms:
    description:
      value: Review how a set was marked.
      language: en
  agent:
    task: review-marking
    takes: [refs, "text?"]
    refKinds: iac.chthonios.org/v1/Event
    skill: { namespace: context-kit, apiVersion: kit.chthonios.org/v1, kind: Skill, name: task-review-marking }
    profile: routine
    emit: result
```

[`examples/routes.yaml`](examples/routes.yaml) has the routes of a whole praxis, and [`examples/praxis.yaml`](examples/praxis.yaml) its manifest. Neither is loaded with the pack.

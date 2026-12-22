# VDML as an extension of BACM

23 December 2026 · Asked for by Craig · Approved by Craig, 23 December · [Implementation plan](../plans/2026-12-23-bacm-vdml.md)

Add OMG's Value Delivery Modeling Language (VDML) 1.1 to the pack as one vocabulary, `bacm-vdml`, joined to
[BACM 1.1](2026-12-22-bacm-1.1-design.md).

Calls marked *(Claude)* were Claude's. Craig approved the design with them in it.

## Why

Proved Flows describes programs as flows that can be proved and run. Craig wants to trace any such flow, and in the end the
program, system or API behind it, up through the activity it performs to a value stream, a capability and a strategy. The
trace should show what the flow is worth to the business.

BACM has the top of that chain: strategy, capabilities and value streams. It says little about how work delivers value. VDML
has that part: activities, what flows between them, the value each adds, and how those values add up to a weighted value
proposition. VDML in turn has no class for a value stream or a strategy.

## Goals

- Every VDML 1.1 class and property is in the pack, with a definition.
- One thing is recorded once. A VDML `Activity` can be used wherever BACM accepts an `Activity`.
- A flow, service or system can be traced to the value, capability, value stream and strategy it serves.
- The served page explains the trace with a worked example.

**Not goals:** calculating values, simulation, VDML's diagrams, importing or exporting VDML XMI models, the rest of OMG's
metrics standard (SMM), enforcing VDML's constraints, and any claim of VDML conformance.

**It fails if** a term is dropped without anyone noticing, our wording is presented as OMG's, OMG's documents are published
without a decision, or a match between VDML and BACM asserts something false.

## Sources

| | OMG document | SHA-256 | Gives |
|---|---|---|---|
| `dtc-18-03-04.xmi` | dtc/18-03-04, the normative file | `e503ed70a2080b2609c9c01ba899bf8ad57b20b441d2d9e000b6cead9ecfe614` | Classes, properties, types, cardinalities |
| `formal-18-09-03.pdf` | formal/18-09-03, October 2018 | `ce46e24355d5a0a6c0f36024eb7f2cce3211b6bd99dcacc75ac086c284cb02f9` | Meanings and constraints |

Craig supplied both. Web searches on 23 December found no later formal version. OMG publishes no RDF for VDML.

The XMI has 64 classes and 204 properties, with no definitions. One class, `integer`, is a stray and is left out. The
other 63 each have a section in the PDF.

**Licence.** This repository is public. The PDF's licence allows software and specifications based on VDML, but not copying
or posting the specification itself. So *(Claude)*:

- Neither OMG file is committed. The conversion script checks the hash of the copy it is given.
- Every definition is written in our own words, and cites its section of the PDF.

This is stricter than for BACM, whose Turtle file is in the repository by Craig's decision. The cost is that only someone
who has the XMI can rerun the conversion. The Turtle it produces is committed, so everything after it runs without the XMI.

## Approaches

How VDML and BACM meet:

| Approach | Trade-off | |
|---|---|---|
| VDML's classes are kinds of BACM's where they match | Things are recorded once and the trace is short. Each match is a judgement | **Chosen by Craig** |
| Separate, joined by links | Faithful to OMG, but things are recorded twice and the trace is longer | |
| Only BACM's classes, plus what VDML lacks | Smallest, but no longer VDML | |

How the Turtle is made *(Claude)*: a script generates it from the XMI and a hand-written file of definitions and matches.
Writing 63 classes and 202 properties by hand, as `togaf` and `eai` were, would let one go missing unnoticed.

## The matches

Each row is `rdfs:subClassOf`. All are Claude's judgement, from both standards' definitions.

| VDML | Is a kind of BACM | Because |
|---|---|---|
| `Capability`, and so `CapabilityDefinition` and `CapabilityCategory` | `Capability` | Both are the ability to do a kind of work, apart from who does it |
| `CapabilityOffer` | `CapabilityImplementation` | An organisation's resources and methods, put together to provide a capability |
| `CapabilityMethod` | `CapabilityBehavior` and `Process` | A repeatable network of activities that delivers a capability |
| `Activity` | `Activity` | The same idea |
| `OrgUnit` | `OrgUnit` | The same idea |
| `Actor`, and so `Person` | `Performer` | A person or machine that does work |
| `BusinessItem` | `AbstractBusinessObject` | It may be a tangible thing or information. BACM has a class for each, and this is their parent |
| `ValueProposition` | `ValueProposition` | The same idea, with more detail in VDML |
| `ValuePropositionComponent` | `ValueItem` | One value, as the customer sees it |
| `MeasurableElement` | `BusinessElement` | The parent of what exists in the business |
| `VdmlElement` | `BACMElement` | The parent of everything in a model |

**Same word, no match.** The page warns about these:

- **`Role`:** BACM's is a relationship between a performer and a capability or process. VDML's is a thing that can be
  assigned. BACM says no relationship is also a thing.
- **`Performer`:** VDML's is a role inside a method. BACM's is whoever fills one.
- **`Collaboration`:** it covers both organisations and methods. In BACM one is a thing and the other an action, and nothing
  can be both.

`ValueAdd` also has no match. It is what one activity contributes, before a customer values it.

A match works in one direction. BACM accepts a VDML `Activity`, but a VDML property that needs an `Activity` doesn't accept a
plain BACM one. The page says: if a thing needs VDML detail, create it as the VDML kind.

## Terms

- **Namespace:** `https://chthonios.org/ns/bacm-vdml#`. OMG hasn't published these as RDF, so they mustn't look as if it had.
  Kinds are in `bacm-vdml.chthonios.org/v1`.
- **Property names** have the class in front, as BACM 1.1's do: `Activity.duration`, which the pack's rule turns into the key
  `Activity_duration`. VDML reuses names such as `capability` with different types, so bare names would clash.
- **Labels** are OMG's names. Each term also keeps its XMI identifier.
- **`name` and `description`** aren't repeated. `VdmlElement` takes `BACMElement_name` and `BACMElement_description`, so
  everything has one name in one place. That leaves 202 properties.
- **Cardinalities** become OWL restrictions, as in BACM. The pack's generator doesn't enforce them.
- **Opposite ends** that belong to a class become `owl:inverseOf`. In 82 of the 129 associations, one end belongs to the
  association and not to a class. Those ends aren't properties in the PDF either, so they are left out.
- **Spelling:** the XMI has `parentCabability` and `delegationtContext`. The names use the right spelling, and the page
  says so. The script lists every correction.
- **Where the XMI and the PDF disagree,** the XMI wins, because it is the normative file. The page lists each case. One is
  `Attribute`, whose fields are `tag` and `value` in the XMI but `text` and `value` in the PDF.
- **Constraints:** the PDF has 68, such as "a proposition's provider can't be its recipient". Each is restated in our
  words as a `skos:scopeNote` on its class, so that a model can read and follow it. Nothing enforces them.
- **Metrics:** VDML points at four classes of OMG's SMM 1.2. `SmmModel` and `Measurement` are already in `bacm-smm`.
  `Characteristic` and `Observation` aren't, so `bacm-vdml` adds a minimal stand-in for each, marked as SMM's. One further
  SMM reference specialises a relationship, and is left out.

That makes 65 kinds.

**Found while building:** BACM's `Measurement` has no field for the number, because SMM holds it and SMM isn't loaded. The
number goes in `rdf.value`, which every kind has, and the number with its unit in `rdfs.label`. No term was added.

## The link to flows

One term is ours, and is marked so: **`executedBy`**. It goes from an `Activity` or a `CapabilityMethod` to whatever
carries it out, which may be any resource: a `Flow`, an `eai` `Service`, or something else.

It points from the business to the software, so the `flow` vocabulary needs no change and doesn't depend on BACM. Proved
Flows step 2 defines `flow:implementedBy`, from a node to its code, and that completes the chain down to the software.

## The trace

```text
code, API, system
  ^ implementedBy              Proved Flows, step 2
flow
  ^ executedBy                 new
Activity or CapabilityMethod
  |-- capability:  requires > Capability > supports > ValueStreamStage
  |-- stream:      implements > ValueStreamStage or ValueStream
  `-- value:       OutputPort > ValueAdd > ValuePropositionComponent > ValueProposition < ValueStream
strategy
  Means - impact on > Capability, CapabilityMethod, Activity
  Means - expects > Ends - baseline > ValueProposition, ValuePropositionComponent, ValueStream
```

The value line carries the numbers: what the activity adds, how much weight the customer gives it, and how satisfied they
are. BACM's joins (`supports`, `implements_1`, `expects_0`, `baseline_1`, `baseline_4`) are resources of their own.

## What is built

| Part | What it is |
|---|---|
| `bacm-vdml/definitions.yaml` | Hand-written: a definition and section for each term, the constraints, the matches, the corrections, `executedBy` |
| `tools/vdml.py` | Reads the XMI and that file, and writes `bacm-vdml/index.ttl`. It stops if any term lacks a definition, or a definition has no term |
| `bacm-vdml/` | The Turtle, the generated files and the page `index.md`. It loads after `bacm-org` |
| `bacm-vdml/examples/loan-value.yaml` | An invented library: from the service that approves a loan up to the library's strategy, with values and weights |
| `tools/trace-value.py` | Reads such a file and prints the trace from one flow or service. It covers means and ends, not BACM's initiatives and changes |

The example uses an `eai` `Service`, because the `Flow` kind doesn't exist yet. A `Flow` is added when Proved Flows step 2
is done.

Every kind in the pack changes, because each gets a `bacm-vdml` group.

## Checks

- Every class and property in the XMI is in the Turtle or on the page's list of what was left out.
- Every VDML term has a definition and a section number. A search finds no run of 12 words shared with the PDF.
- No match breaks BACM's two disjointness axioms, following every parent.
- The example validates. A VDML `Activity` is accepted by BACM's `implements_1`, and a VDML `Role` is refused as a BACM one.
- `trace-value.py` reaches the strategy from the service by all three lines.
- The pack's own checks and all 10 integration tests pass.

**Craig runs:** `trace-value.py` on the example, and reads what one service is worth and which strategy it serves.

## Release

It is built on the local branch `bacm-vdml`. It only adds to the pack, so the release that is ready now needn't wait for it.
A server needs the same list fix that BACM does.

## Left to the builder

The wording of definitions, the layout of the trace's output, and the names inside the example.

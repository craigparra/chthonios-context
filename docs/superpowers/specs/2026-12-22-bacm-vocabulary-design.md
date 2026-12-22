# BACM as a vocabulary

22 December 2026 · Approved · [Implementation plan](../plans/2026-12-22-bacm-vocabulary.md)

Load OMG's Business Architecture Core Metamodel (BACM) 1.0 into the pack, ready for the release after 0.1.8. BACM
describes what a business does: capabilities, value streams, customers, products, organisation and strategy.

## Goals

- Load the whole metamodel: every class, property, definition and axiom in OMG's Turtle file.
- Give each BACM namespace its own vocabulary, as the pack does for OSLC.
- Explain on the served pages what the file leaves out, above all how to link two things.

**Not goals:** BACM 1.1 beta, the XMI file, mappings to `togaf`, `org` or `eai`, simpler shortcut predicates, and any
change to a server.

**It fails if** a term is dropped without anyone noticing, our wording is presented as OMG's, or OMG's text is published
without permission.

## Source

One file, `dtc-2023-05-06.ttl` (OMG file dtc/23-11-54, the normative Turtle for formal/24-03-01), SHA-256
`40383c7cb860fd6516767f8f2b356fd46a8ed42d01148ae4225579228e89d2fe`. OMG publishes no file for each namespace, and its
namespace IRIs return 404. All definitions are OMG's `skos:definition` and `usageNote` text. 11 of the 138 classes have no
definition. None of the 175 properties has a label or definition.

## Approaches

| Approach | Trade-off | |
|---|---|---|
| Eight vocabularies, one for each namespace | Every CURIE maps to its real IRI, and no generator change. Every kind gains eight groups | **Chosen by Craig** |
| One `bacm` vocabulary | About 1 MB smaller. 278 IRIs need names by hand, and two different terms called `target` clash | |
| A short list of concepts, as in `togaf` | Tiny, but it isn't the metamodel | |

## Design

| Vocabulary | OMG namespace, under `http://www.omg.org/spec/BACM/20230601/` | Kinds | Properties |
|---|---|---|---|
| `bacm` | `BACM_Model/` | 13 | 22 |
| `bacm-smm` | `SMM/` | 4 | 0 |
| `bacm-sgy` | `Strategy/` | 20 | 27 |
| `bacm-cap` | `Capability/` | 40 | 62 |
| `bacm-prd` | `Product/` | 17 | 11 |
| `bacm-prc` | `Process/` | 5 | 3 |
| `bacm-cus` | `Customer/` | 19 | 24 |
| `bacm-org` | `Organization/` | 20 | 26 |

They load in this order, before `togaf`. The modules refer to each other, so they are only ever loaded together.

- **Splitting.** The source stays unchanged in `bacm/source/`. Each folder has a `subset.yaml` with `keep: all`, and
  `tools/subset.py` writes its `index.ttl`. The `bacm` folder also keeps the ontology header.
- **Disjointness.** Two `owl:AllDisjointClasses` axioms have no IRI, and the converter stops at them. `subset.py` gains a
  `name-nodes` setting that gives such a node an IRI, chosen by one of its members. They become `bacm:disjoint-abstracts`
  and `bacm:disjoint-elements`. The names are ours, and the page says so. *This replaces the converter change first
  proposed, because it is smaller and leaves the converter alone.*
- **Text.** OMG's text is kept as written, including its HTML tags.
- **Names.** `bacm-cus:customer` becomes the resource `customer-2`, by the existing rule. Kinds called `Activity`,
  `Capability`, `Jurisdiction`, `Resource`, `Role` and `target` exist in other API groups too.
- **Pages.** Eight pages. The `bacm` page shows the relationship pattern with a worked example that is validated: a
  capability, a business object, and a `scopes` resource whose `from_scopes` and `to_scopes` point at them.

A scratch run without the two axioms gave 138 kinds and 1,626 Statements, with no `UNEXPECTED` line. All kind files grow
from 35 MB to 56 MB, or 3.0 MB to 4.1 MB compressed.

## Licence: a gate before anything is pushed

This repository is public, and the npm package is MIT. The [specification](https://www.omg.org/spec/BACM/1.0/PDF), page
ii, licenses use for building and distributing software based on it. It lets the specification itself be copied only with
its notices, unmodified, for informational purposes, and not posted on a network computer. It doesn't mention the Turtle
file separately. Whether the pack may carry it is not clear from that text.

So the work stays on the local branch `bacm`. Craig decides before a push, merge or release: ask OMG, accept the reading
that this is software based on the specification, or ship without OMG's file and prose. The pages carry OMG's copyright
and say that MIT doesn't cover its text.

## Left to the builder

Page wording, and the names in the worked example.

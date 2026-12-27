---
okf_version: "0.3"
type: Reference
title: How is a flow bound to Rust?
description: Gather the directions for emitting flows as Rust in a profile, from the directions this vocabulary supplies.
tags: [flow, binding, direction, profile, rust, vocabulary, chthonios]
status: draft
---

Part of the [chthonios context reference](../context/index.md). The [Turtle vocabulary](index.ttl) defines `flow-bind-rs` at `https://chthonios.org/ns/flow-bind-rs#`.

# How is a flow bound to Rust?

This vocabulary supplies Rust's directions and the kind that gathers them. [`flow-bind`](../flow-bind/index.md) says what a direction and a binding are.

## One kind

`Profile` is under `flow-bind-rs.chthonios.org/v1`. A profile is a set of directions that many bindings share. It may be in any namespace, and a Binding names it in full.

| Field | Holds |
| --- | --- |
| `language` | The `language` direction, `rust-2021`. Required |
| `component` | The core's `library`. Required |
| `naming`, `layout`, `tests` | One direction of that slot each |
| `command` | The `command` direction, `clap`. A binding has a command line only when its profile has this |
| `api` | The `api` direction, `axum`. A binding has an API only when its profile has this |
| `mutation` | The `mutation` direction, `token-mutation`. A body's examples are tried against small breaks of it only when its profile has this |
| `provides` | For a provided interface, by its name: a `provides` direction that answers it, or the core's `supplied` |
| `bodies` | `body` directions for every node the generator can't write, in a flow bound with this profile |

Each field takes only directions of its own slot, and only Rust's or the core's. The server refuses a profile that names any other.

An interface that `provides` doesn't list takes the direction of what answers it: `standard-library` for `float.*`, `regex-crate` for `regex.*`, `sha2-crate` for `hash.sha256`, `flate2-crate` for `compress.*` and `chrono-tz-earlier-instant` for `zone.*`. Any other is `supplied`. A package depends on a crate only when its binding takes the direction that names it.

```yaml
apiVersion: flow-bind-rs.chthonios.org/v1
kind: Profile
metadata:
  name: rust-library
  namespace: my-profiles
spec:
  flow-bind-rs:
    language: { apiVersion: flow-bind.chthonios.org/v1, kind: Direction, namespace: flow-bind-rs, name: rust-2021 }
    component: { apiVersion: flow-bind.chthonios.org/v1, kind: Direction, namespace: flow-bind, name: library }
    provides:
      zone.to_instant: { apiVersion: flow-bind.chthonios.org/v1, kind: Direction, namespace: flow-bind-rs, name: chrono-tz-later-instant }
    bodies:
    - { apiVersion: flow-bind.chthonios.org/v1, kind: Direction, namespace: flow-bind-rs, name: no-network }
```

## The directions

Each is a `Direction` of `flow-bind.chthonios.org/v1` in the namespace `flow-bind-rs`. List them with `GET namespaces/flow-bind-rs/Direction?apiVersion=flow-bind.chthonios.org/v1`.

| Direction | Slot | Mode | Says |
| --- | --- | --- | --- |
| `rust-2021` | `language` | `determined` | The package is written for the 2021 edition of Rust, builds with the stable compiler and has no unsafe code |
| `rust-api-guidelines` | `naming` | `determined` | Names follow the Rust API Guidelines |
| `cargo` | `layout` | `determined` | The package is a Cargo library, with modules under `src` and tests under `tests`. It depends on `num-bigint` 0.5.1 |
| `cargo-test` | `tests` | `determined` | The tests are written for `cargo test`, and add no crate |
| `standard-library` | `provides` | `determined` | Rust's standard library answers `float.*` |
| `regex-crate` | `provides` | `determined` | The crate `regex` 1.13.2 answers `regex.*`. A replacement is read as the crate reads it: `$1` and `${name}` are groups, and `$$` is a dollar sign. A pattern it can't read has no answer |
| `sha2-crate` | `provides` | `determined` | The crate `sha2` 0.11.3 answers `hash.sha256` |
| `flate2-crate` | `provides` | `determined` | The crate `flate2` 1.1.11 answers `compress.*` |
| `chrono-tz-earlier-instant` | `provides` | `determined` | The crates `chrono-tz` 0.10.4 and `chrono` 0.4.46 answer `zone.*`. A local time that comes twice gives the earlier instant. A local time or an instant of the year 2100 or later has no answer |
| `chrono-tz-later-instant` | `provides` | `determined` | The same crates answer `zone.*`. A local time that comes twice gives the later instant |
| `clap` | `command` | `determined` | A command line is built with the builder of the crate `clap` 4.6.10, and is a binary of the package. The crate is behind the package's feature `cli` |
| `axum` | `api` | `determined` | An API is a function that gives a `Router` of the crate `axum` 0.8.9, which whoever calls it serves. It serves the generated OpenAPI description, and runs a flow as blocking work of `tokio` 1.55.0. Both crates are behind the package's feature `api`. Its tests add `tower` 0.5.3 and `http-body-util` 0.1.5 |
| `token-mutation` | `mutation` | `determined` | Each body that has examples is broken in small ways by a program of the package's own, which uses the standard library alone, and the examples run on each break in a copy. A break they all pass is a survivor. Nothing is installed |
| `no-unsafe` | `body` | `instructed` | Write the body in safe Rust, with no panic |
| `no-network` | `body` | `instructed` | The body opens no network connection |
| `idempotent` | `body` | `instructed` | Running the body twice is as running it once |

Rust's directions answer these interfaces: `regex.matches`, `regex.replace`, `float.add`, `float.sub`, `float.mul`, `float.div`, `float.sqrt`, `float.of_decimal`, `float.to_decimal`, `hash.sha256`, `compress.deflate`, `compress.inflate`, `zone.to_local` and `zone.to_instant`. Any other can only be `supplied`.

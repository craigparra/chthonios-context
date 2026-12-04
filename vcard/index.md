---
okf_version: "0.3"
type: Reference
title: The vcard namespace (vCard ontology)
description: The W3C vCard ontology in chthonios - individuals, organisations, groups and locations with their addresses, telephones and email - the kinds deployed in the vcard namespace, and the mailto and tel IRIs it accepts.
tags: [vcard, contact, address, email, telephone, vocabulary, namespace, chthonios, iri]
status: draft
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-12-04T00:00:00Z
sources:
  - id: vcard-rdf
    resource: https://www.w3.org/TR/vcard-rdf/
    title: vCard Ontology - for describing People and Organizations
---

Part of the [chthonios context reference](../context/index.md). The ingested Turtle is [`index.ttl`](index.ttl). Its current statements can be browsed as a graph in [`index.html`](index.html).

The vCard ontology maps vCard (RFC 6350) to RDF:
- **Contacts:** `Individual`, `Organization`, `Group` and `Location`, all kinds of `Kind`.
- **Contact points:** `Address`, `Email`, `Tel` and `Name`, with properties such as `street-address`, `locality`, `postal-code`, `country-name`, `hasEmail` and `hasTelephone`.
- **Type classes:** these qualify a contact point, for example `Home`, `Work`, `Cell` and `Fax`. Others name relationships, such as `Friend` or `Colleague`.

# Where it fits

vCard is for contact details. Use it for a site's or a person's postal address, typed telephone numbers and email addresses, alone or attached to an agent described with [FOAF](../foaf/index.md) or [ORG](../org/index.md). An `org:Site`'s address, for example, is `org.siteAddress` pointing at a vCard resource. DCAT's `contactPoint` takes a vCard `Kind`.

# What's deployed

| Resources | Kind | Count | Query |
|---|---|---|---|
| Kinds in `vcard.chthonios.org/v1` | `CustomResourceDefinition` | 62, one per class, including every type class | [list](../../kinds/CustomResourceDefinition?w=name%20like%20vcard-chthonios-org-v1%25&offset=0&limit=25) |
| Classes | `Class` (`owl.chthonios.org/v1`) | 62 | [list](../../namespaces/vcard/Class?apiVersion=owl.chthonios.org/v1&offset=0&limit=25) |
| Properties | 51 `ObjectProperty`, 33 `DatatypeProperty` | 84 | [DatatypeProperty](../../namespaces/vcard/DatatypeProperty?apiVersion=owl.chthonios.org/v1&offset=0&limit=25), [ObjectProperty](../../namespaces/vcard/ObjectProperty?apiVersion=owl.chthonios.org/v1&offset=0&limit=25) |
| The ontology `ns` | `Ontology` (`owl.chthonios.org/v1`) | 1 | [get](../../namespaces/vcard/Ontology/ns?apiVersion=owl.chthonios.org/v1) |
| Untyped terms | `Resource` (`rdfs.chthonios.org/v1`): `AddressBook`, `WebID`, `groupIndex`, `inAddressBook`, `includesGroup`, `nameEmailIndex` | 6 | [list](../../namespaces/vcard/Resource?apiVersion=rdfs.chthonios.org/v1&offset=0&limit=25) |
| Statements | `Statement` (`context.chthonios.org/v1`) | 707 | [list](../../namespaces/vcard/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=25) |
| The graph view `index-html`, and the Statements describing it (not counted above) | `Document` (`bibo.chthonios.org/v1`), `Statement` | 1 + 9 | [index.html](index.html), [get](../../namespaces/vcard/Document/index-html?apiVersion=bibo.chthonios.org/v1), [statements](../../kinds/Statement?apiVersion=context.chthonios.org/v1&w=subject%20=%20bibo.chthonios.org/v1/vcard/Document/index-html) |

Each query link lists with `apiVersion` (required: kind names repeat across vocabularies) and pages with `offset` and `limit`. Raise `offset` by `limit` for the next page.

Notes:
- **Renamed properties.** vCard has classes `Agent`, `Email`, `Label` and `Tel`, and properties `agent`, `email`, `label` and `tel`. So the properties are the resources `agent-2`, `email-2`, `label-2` and `tel-2`. In a `spec`, the keys are unchanged.
- **Shared names.** `Agent`, `Organization`, `Group`, `Location`, `Email`, `Label` and `Text` are kind names in other vocabularies too, so always give `apiVersion: vcard.chthonios.org/v1`.

# IRIs without an authority: mailto: and tel:

Contact properties take IRIs such as `mailto:alice@example.org` and `tel:+44-20-7946-0000`. The IRI value schema accepts `mailto:`, `tel:`, `sms:` and `did:` as well as `scheme://...` and `urn:`. A value like `tel:0123` is an IRI, not a CURIE in a namespace called `tel`.

# Using it

```yaml
apiVersion: vcard.chthonios.org/v1
kind: Individual
metadata:
  name: alice-card
  namespace: acme
spec:
  vcard:
    fn: Alice Example
    hasEmail: mailto:alice@example.org
    hasTelephone: tel:+44-20-7946-0000
```

# Citations

[1] [vCard Ontology - for describing People and Organizations](https://www.w3.org/TR/vcard-rdf/)

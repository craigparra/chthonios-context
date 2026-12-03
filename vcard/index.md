---
okf_version: "0.3"
type: Reference
title: The vcard namespace (vCard ontology)
description: How chthonios holds the W3C vCard ontology for contact information - individuals, organisations, groups, addresses, telephones and emails - and the IRI schemes it needed.
tags: [vcard, contact, address, email, telephone, vocabulary, namespace, chthonios, iri]
status: draft
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-12-04T00:00:00Z
verified:
  - by: claude-code/claude-opus-5-5
    at: 2026-12-04T00:00:00Z
sources:
  - id: vcard-rdf
    resource: https://www.w3.org/TR/vcard-rdf/
    title: vCard Ontology - for describing People and Organizations
---

The vCard ontology maps vCard (RFC 6350) to RDF:
- **Contacts:** `Individual`, `Organization`, `Group` and `Location`, all kinds of `Kind`.
- **Contact points:** `Address`, `Email`, `Tel`, `Name`.
- **Type classes:** these qualify a contact point, for example `Home`, `Work`, `Cell` and `Fax`, and relationships such as `Friend` or `Colleague`.

The source, `vcard/index.ttl`, is `org/w3c/vcard.ttl`, unchanged: 882 triples, 75 blank nodes (embedded). It was loaded on 2026-12-04 with DCAT, ORG and Time (PLAN item 9). Everything validated (`tools/validate.py`, 141 checks) and was applied to the local chthonios service through the Bruno collection.

| File | Contents |
|---|---|
| `CustomResourceDefinitions.yaml` | 62 kinds in `vcard.chthonios.org/v1`: one per class, including every type class |
| `classes.yaml` | The 62 classes, kind `owl` `Class` |
| `properties.yaml` | 84 properties: 51 `ObjectProperty`, 33 `DatatypeProperty` |
| `instances.yaml` | The ontology `vcard:ns` (from `http://www.w3.org/2006/vcard/ns`), and 6 untyped terms (`AddressBook`, `WebID`, `groupIndex`, `inAddressBook`, `includesGroup`, `nameEmailIndex`), kind `rdfs` `Resource` |
| `statements.yaml` | 707 statements |

vCard has classes `Agent`, `Email`, `Label` and `Tel`, and properties `agent`, `email`, `label` and `tel`. The properties are named `agent-2`, `email-2`, `label-2` and `tel-2` (see `foaf/index.md`). The keys in a `spec` are unchanged.

# IRIs without an authority: mailto:, tel:

vCard's contact properties take IRIs such as `<mailto:alice@example.org>` and `<tel:+44-20-7946-0000>`. The `Iri` schema in `rdfs/schemas.yaml` used to accept only `scheme://...` and `urn:`. It now also accepts `mailto:`, `tel:`, `sms:` and `did:`. The `Curie` schema excludes those prefixes, so a value like `tel:0123` is an IRI, not a CURIE in a namespace called `tel`. `geo:` and `data:` aren't included, because they're plausible chthonios namespace names.

```yaml
apiVersion: vcard.chthonios.org/v1
kind: Individual
metadata:
  name: alice-card
  namespace: context
spec:
  vcard:
    fn: Alice Example
    hasEmail: mailto:alice@example.org
    hasTelephone: tel:+44-20-7946-0000
```

`tools/validate.py` checks examples like this one.

# Citations

[1] [vCard Ontology - for describing People and Organizations](https://www.w3.org/TR/vcard-rdf/)

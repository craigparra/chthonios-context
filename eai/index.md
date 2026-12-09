---
okf_version: "0.3"
type: Reference
title: Enterprise application integration
description: Services, contracts, schema components, messaging patterns and evidence for mappings between interfaces.
tags: [eai, soa, messaging, openapi, wsdl, soap]
status: draft
sources:
  - {id: eip, resource: "https://www.enterpriseintegrationpatterns.com/patterns/messaging/", title: Enterprise Integration Patterns}
  - {id: erl, resource: "https://www.thomaserl.com/book/service-oriented-architecture-concepts-technology-and-design/table-of-contents/index.html", title: "Service-Oriented Architecture: Concepts, Technology, and Design"}
---

# Enterprise application integration

Part of the [chthonios context reference](../context/index.md). The [Turtle vocabulary](index.ttl) defines the kinds in `eai.chthonios.org/v1`.

A service offers a capability through a versioned contract. An operation uses messages in distinct roles. For an HTTP API, describe each parameter, request representation and status-specific response as a MessageUse. Record its media type and link its schema with usesSchema. Identify schema components by source document and location. Preserve both the written reference and the resolved target when a schema is shared. The Schema Object rules depend on the OpenAPI version and dialect. [OpenAPI 3.0](https://spec.openapis.org/oas/v3.0.4.html) · [OpenAPI 3.1](https://spec.openapis.org/oas/v3.1.1.html)

For WSDL 1.1, trace a port to its concrete binding and the binding to the port type's operations. Follow the message parts for each input, output and fault. A SOAP binding can assign different parts to the body and headers. For each part, identify its element declaration or type definition by expanded name. Local declarations also need their enclosing schema component. The [xsd vocabulary](../xsd/index.md) identifies datatypes such as decimal used by those declarations. [WSDL 1.1](https://www.w3.org/TR/2001/NOTE-wsdl-20010315)

To trace a change across protocols, describe the Mapping, its sourceField and targetField, its transformationRule and its source evidence. For messaging, record the channel a flow publishes to or consumes from, the schema the channel carries and which fields each consumer reads. This distinguishes subscribers receiving an event from subscribers depending on a particular field.

The messaging patterns of Gregor Hohpe and Bobby Woolf and service principles of Thomas Erl form two [SKOS](../skos/index.md) concept schemes. A flow can implement Message Translator or Content-Based Router. A [design decision](../sdlc/index.md) can cite Service Loose Coupling and link to evidence for the decision. [Enterprise Integration Patterns](https://www.enterpriseintegrationpatterns.com/patterns/messaging/) · [Service-Oriented Architecture](https://www.thomaserl.com/book/service-oriented-architecture-concepts-technology-and-design/table-of-contents/index.html)

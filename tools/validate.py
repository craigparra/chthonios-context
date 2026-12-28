# Validates the generated vocabularies against their CRD schemas (JSON Schema 2020-12).
#   python3 -m venv .venv && .venv/bin/pip install jsonschema referencing pyyaml
#   .venv/bin/python -I tools/validate.py .
# Edit the file lists below when a vocabulary is added.

import sys, yaml, copy, glob, os, re
from jsonschema import Draft202012Validator
from referencing import Registry, Resource

root = sys.argv[1]
os.chdir(root)
def docs(p): return [d for d in yaml.safe_load_all(open(p)) if d]

schemas = []
# The server's seeds (index.yaml, a verbatim copy) write a nullable as the bare string "null" in anyOf,
# which isn't a JSON Schema; read it here as {"type": "null"}.
def null_types(s):
    if isinstance(s, dict): return {k: ([{"type": "null"} if x == "null" else null_types(x) for x in v] if k in ("anyOf", "oneOf", "allOf") else null_types(v)) for k, v in s.items()}
    if isinstance(s, list): return [null_types(x) for x in s]
    return s
VOCABS = yaml.safe_load(open("vocabularies.yaml"))["vocabularies"]
for p in ["default/ResourceSchema/index.yaml", "default/ResourceSchema/context.yaml", "rdfs/schemas.yaml"] + [f"{v}/ref-schemas.yaml" for v in VOCABS]:
    schemas += [null_types(d["spec"]["schema"]) for d in docs(p) if d.get("kind") == "ResourceSchema" and "schema" in d["spec"]]
crds = {}
CRD_FILES = [f"{v}/CustomResourceDefinitions.yaml" for v in VOCABS] + ["default/CustomResourceDefinitions/Statement.yaml"]
for p in CRD_FILES:
    for d in docs(p):
        crds[(d["spec"]["apiVersion"], d["spec"]["kind"])] = d["spec"]["schema"]["schema"]
crd_names = [d["metadata"]["name"] for p in CRD_FILES for d in docs(p)]
# The server names each kind's Aliases after the kind and accepts only these characters. One bad kind fails its batch.
_bad = [n for n in crd_names + [f"{k[1]}" for k in crds] if not re.fullmatch(r"[a-zA-Z0-9]([-a-zA-Z0-9]*[a-zA-Z0-9])?", n)]
print(("UNEXPECTED" if _bad else "PASS") + f": kind names the server accepts, exceptions {_bad[:3]}")
ids = [s["$id"] for s in schemas + list(crds.values())]
print("duplicate $ids:", {i for i in ids if ids.count(i) > 1} or "none", "| duplicate CRD names:", {n for n in crd_names if crd_names.count(n) > 1} or "none")
reg = Registry().with_resources([(s["$id"], Resource.from_contents(s)) for s in schemas + list(crds.values())])
for s in schemas + list(crds.values()): Draft202012Validator.check_schema(s)
print(f"{len(schemas)} shared schemas and {len(crds)} CRD schemas are valid 2020-12 schemas")

def errors(d):
    return sorted(Draft202012Validator(crds[(d["apiVersion"], d["kind"])], registry=reg).iter_errors(d), key=lambda e: e.path)
def check(label, d, expect_ok=True):
    errs = errors(d); ok = not errs
    print(("PASS" if ok == expect_ok else "UNEXPECTED") + f": {label} -> " + ("valid" if ok else "invalid: " + errs[0].message[:110] + " at " + "/".join(map(str, errs[0].absolute_path))))
def check_file(p, strict=False):
    resources = docs(p)
    ds = [d for d in resources if (d.get("apiVersion"), d.get("kind")) in crds]
    if strict and (not ds or len(ds) != len(resources)):
        raise ValueError(f"{p}: expected resources with known schemas, got {len(ds)}/{len(resources)}")
    bad = [(d["metadata"]["name"], errors(d)[0].message[:120] + " at " + "/".join(map(str, errors(d)[0].absolute_path))) for d in ds if errors(d)]
    print(("PASS" if not bad else "UNEXPECTED") + f": {p}: {len(ds)-len(bad)}/{len(ds)} valid", bad[:3])

for p in [f"{v}/{f}.yaml" for v in VOCABS for f in ["classes", "properties", "instances", "statements"]] + \
         ["rdfs/examples.yaml", "context/resources/index.yaml", "eval/gates.yaml", "eval/examples/alice.yaml", "eval/examples/alice-human.yaml", "sdlc/examples/example.yaml", "kit/examples/example.yaml"]:
    check_file(p)
check_file("eval/examples/verdict.yaml", strict=True)
check_file("eval/examples/spot-check.yaml", strict=True)
_verdict = copy.deepcopy(docs("eval/examples/verdict.yaml")[0])
_verdict["spec"]["eval"]["verdikt"] = "x"
check("negative: Verdict with a misspelt eval property", _verdict, False)
for _v in docs("eval/examples/verdict.yaml"):
    _e = _v["spec"]["eval"]
    _want = f'{_e["question"]}-{_e["inSource"]["name"]}-{_e.get("claim") or _e.get("unit")}'
    print(("PASS" if _v["metadata"]["name"] == _want else "UNEXPECTED") + f": verdict named {_want}: {_v['metadata']['name']}")

# AgentRoutes: a route needs a tool or a skill, emit and takes take known values, args is a JSON object of paths,
# and no two routes match the same task.
import json
check_file("agent/examples/routes.yaml", strict=True)
_route = copy.deepcopy(docs("agent/examples/routes.yaml")[0])
_route["spec"]["agent"]["tooll"] = "x"
check("negative: AgentRoute with a misspelt agent property", _route, False)
_tasks = []
for _r in docs("agent/examples/routes.yaml"):
    _a, _n = _r["spec"]["agent"], _r["metadata"]["name"]
    _takes = _a.get("takes", [])
    _takes = _takes if isinstance(_takes, list) else [_takes]
    try: _args = json.loads(_a["args"]) if "args" in _a else {}
    except ValueError: _args = None
    _ok = (("tool" in _a or "skill" in _a) and _a.get("emit") in ("result", "record", "requests")
           and (_a.get("emit") == "record") == ("record" in _a)
           and all(t in ("text", "refs", "text?", "refs?") for t in _takes)
           and isinstance(_args, dict) and all(isinstance(v, str) for v in _args.values()))
    print(("PASS" if _ok else "UNEXPECTED") + f": route {_n} has a tool or skill, a known emit and takes, and JSON args")
    _tasks.append(_a.get("task"))
print(("PASS" if len(_tasks) == len(set(_tasks)) else "UNEXPECTED") + f": each example task has one route: {_tasks}")

# Praxis: a manifest of what one area of agent work uses and owns.
import re
check_file("agent/examples/praxis.yaml", strict=True)
_praxis = copy.deepcopy(docs("agent/examples/praxis.yaml")[0])
_praxis["spec"]["agent"]["usess"] = ["Skill/x"]
check("negative: Praxis with a misspelt agent property", _praxis, False)
for _p in docs("agent/examples/praxis.yaml"):
    _a, _n = _p["spec"]["agent"], _p["metadata"]["name"]
    _ok = (all(re.fullmatch(r"(Skill|PersonaProfile)/[a-z0-9]+(-[a-z0-9]+)*", u) for u in _a.get("uses", []))
           and all(isinstance(_a.get(k, []), list) and all(isinstance(x, str) for x in _a.get(k, [])) for k in ("routes", "rules", "needs")))
    print(("PASS" if _ok else "UNEXPECTED") + f": praxis {_n} uses kit items by kind and name, and lists routes, rules and needs by name")

# The demo namespace is created separately. Every example resource has a CRD.
for p in ["context/revisions.yaml", "context/examples/revision.yaml",
          "memory/examples/acceptance.yaml", "memory/examples/ledger.yaml",
          "memory/examples/private-response.yaml", "memory/examples/correction.yaml",
          "memory/examples/preservation.yaml",
          "commitment/examples/orders.yaml", "commitment/examples/handover.yaml",
          "commitment/examples/custody.yaml", "commitment/examples/inclusion.yaml",
          "commitment/examples/exception.yaml", "commitment/examples/review.yaml",
          "commitment/examples/challenge.yaml",
          "claim/examples/sources.yaml", "claim/examples/membership.yaml",
          "claim/examples/promotions.yaml", "claim/examples/review.yaml",
          "lesson/examples/formation.yaml", "lesson/examples/approval.yaml",
          "lesson/examples/use.yaml", "lesson/examples/challenge.yaml",
          "lesson/examples/correction.yaml"]:
    check_file(p, strict=True)

ex = docs("rdfs/examples.yaml")
RDFS, RDF, CTX = "rdfs.chthonios.org/v1", "rdf.chthonios.org/v1", "context.chthonios.org/v1"
bad = copy.deepcopy(ex[0]); bad["kind"] = "Container"; check("negative: Container with subClassOf", bad, False)
bad = copy.deepcopy(ex[1]); bad["spec"]["rdfs"]["label"] = {"value": "x", "language": "en", "datatype": "xsd:string"}; check("negative: literal with datatype and language", bad, False)
bad = copy.deepcopy(ex[1]); bad["spec"]["rdfs"]["subClassOf"]["kind"] = "Container"; check("negative: subClassOf points at a Container", bad, False)
bad = copy.deepcopy(ex[0]); bad["spec"]["rdfs"]["domain"] = "rdfs:Class"; check("negative: rdfs:domain on a class", bad, False)
bad = copy.deepcopy(ex[1]); bad["spec"]["rdfs"]["subClassOf"] = {"apiVersion": RDF, "kind": "Class", "name": "Class"}; check("negative: subClassOf Class in the wrong API group", bad, False)
ok = copy.deepcopy(ex[1]); ok["spec"]["rdfs"]["subClassOf"] = {"kind": "Datatype", "name": "Datatype"}; check("subClassOf without apiVersion", ok)

def mk(api, kind, name, ns, spec): return {"apiVersion": api, "kind": kind, "metadata": {"name": name, "namespace": ns}, "spec": spec}
check("negative: rdf:_1 as a name", mk(RDFS, "ContainerMembershipProperty", "_1", "rdf", {}), False)
check("negative: subPropertyOf on a class", mk(RDFS, "Class", "X", "rdfs", {"rdfs": {"subPropertyOf": "rdfs:member"}}), False)
check("negative: CMP subPropertyOf points at a class", mk(RDFS, "ContainerMembershipProperty", "m", "rdf", {"rdfs": {"subPropertyOf": {"kind": "Class", "name": "Class"}}}), False)
check("List with first/rest", mk(RDF, "List", "l1", "context", {"rdf": {"first": "rdfs:Class", "rest": {"namespace": "rdf", "kind": "List", "name": "nil"}}}))
check("negative: rest points at a Bag", mk(RDF, "List", "l2", "context", {"rdf": {"rest": {"apiVersion": RDF, "kind": "Bag", "name": "b"}}}), False)
check("negative: first on a Bag (domain is List)", mk(RDF, "Bag", "b", "context", {"rdf": {"first": "rdfs:Class"}}), False)
check("negative: unknown rdf property (closed group)", mk(RDFS, "Resource", "r", "context", {"rdf": {"frist": "x"}}), False)
check("CompoundLiteral with language literal (no range)", mk(RDF, "CompoundLiteral", "c", "context", {"rdf": {"value": "chat", "language": "fr", "direction": "ltr"}}))
check("seeAlso with an absolute IRI", mk(RDFS, "Resource", "r", "context", {"rdfs": {"seeAlso": "https://www.w3.org/TR/rdf11-concepts/"}}))
check("seeAlso with plain text (a literal is a resource)", mk(RDFS, "Resource", "r", "context", {"rdfs": {"seeAlso": "see the spec"}}))
check("rdf Statement (reification) with subject/predicate/object", mk(RDF, "Statement", "s", "context", {"rdf": {"subject": "rdfs:Class", "predicate": {"namespace": "rdf", "kind": "Property", "name": "type"}, "object": "rdfs:Class"}}))

DCT, DCMIT, DCAM = "dcterms.chthonios.org/v1", "dcmitype.chthonios.org/v1", "dcam.chthonios.org/v1"
check("dcterms and dc properties on a dcmitype Dataset", mk(DCMIT, "Dataset", "d", "context", {"dcterms": {"title": {"value": "Sales", "language": "en"}, "issued": {"value": "2026-12-04", "datatype": "xsd:date"}, "creator": "Some Org"}, "dc": {"subject": "sales"}}))
check("negative: unknown dcterms property (closed group)", mk(DCMIT, "Dataset", "d", "context", {"dcterms": {"titel": "x"}}), False)
check("negative: no kind for the datatype dcterms:W3CDTF", {"apiVersion": DCT, "kind": "W3CDTF", "metadata": {"name": "x"}}, False) if (DCT, "W3CDTF") in crds else print("PASS: no kind for the datatype dcterms:W3CDTF")
check("dcam:memberOf a VocabularyEncodingScheme", mk(DCMIT, "Text", "t", "context", {"dcam": {"memberOf": {"namespace": "dcterms", "apiVersion": DCAM, "kind": "VocabularyEncodingScheme", "name": "DCMIType"}}}))
check("negative: dcam:memberOf points at a Class", mk(DCMIT, "Text", "t", "context", {"dcam": {"memberOf": {"namespace": "dcmitype", "apiVersion": RDFS, "kind": "Class", "name": "Text"}}}), False)
check("negative: dcterms:issued (range rdfs:Literal) as a reference", mk(DCT, "Agent", "a", "context", {"dcterms": {"issued": {"namespace": "x", "kind": "Resource", "name": "y"}}}), False)

XSDG = "xsd.chthonios.org/v1"
print("PASS: no kinds in xsd.chthonios.org/v1" if not [k for k in crds if k[0] == XSDG] else "UNEXPECTED: kinds in xsd.chthonios.org/v1")
check("xsd:integer subClassOf a Datatype reference", mk(RDFS, "Datatype", "integer", "xsd", {"rdfs": {"subClassOf": {"namespace": "xsd", "apiVersion": RDFS, "kind": "Datatype", "name": "decimal"}}}))
check("negative: Datatype subClassOf a Property", mk(RDFS, "Datatype", "integer", "xsd", {"rdfs": {"subClassOf": {"namespace": "rdf", "apiVersion": RDF, "kind": "Property", "name": "type"}}}), False)
check("literal with an xsd datatype reference", mk(DCMIT, "Dataset", "d", "context", {"dcterms": {"issued": {"value": "2026-12-04", "datatype": {"namespace": "xsd", "apiVersion": RDFS, "kind": "Datatype", "name": "date"}}}}))

OWLG = "owl.chthonios.org/v1"
check("owl:sameAs on a dcmitype Dataset (domain owl:Thing read as rdfs:Resource)", mk(DCMIT, "Dataset", "d", "context", {"owl": {"sameAs": "https://example.org/sales"}}))
check("owl:disjointWith from an rdfs Class to a dcmitype class (range owl:Class read as rdfs:Class)", mk(RDFS, "Class", "C", "context", {"owl": {"disjointWith": {"namespace": "dcmitype", "apiVersion": RDFS, "kind": "Class", "name": "Text"}}}))
check("owl:Class with rdfs:subClassOf (inherited from rdfs:Class)", mk(OWLG, "Class", "Person", "context", {"rdfs": {"subClassOf": {"namespace": "owl", "apiVersion": OWLG, "kind": "Class", "name": "Thing"}}}))
check("negative: owl:inverseOf on a class (domain owl:ObjectProperty read as rdf:Property)", mk(RDFS, "Class", "C", "context", {"owl": {"inverseOf": "x:y"}}), False)
check("owl:inverseOf on an owl ObjectProperty", mk(OWLG, "ObjectProperty", "knows", "context", {"owl": {"inverseOf": {"namespace": "context", "apiVersion": OWLG, "kind": "ObjectProperty", "name": "knownBy"}}}))
check("negative: owl:imports points at a Class (range owl:Ontology)", mk(OWLG, "Ontology", "o", "context", {"owl": {"imports": {"namespace": "rdfs", "apiVersion": RDFS, "kind": "Class", "name": "Class"}}}), False)
check("owl:equivalentProperty to an absolute IRI (unloaded vocabulary)", mk(RDF, "Property", "p", "context", {"owl": {"equivalentProperty": "http://xmlns.com/foaf/0.1/maker"}}))
check("negative: unknown owl property (closed group)", mk(DCMIT, "Dataset", "d", "context", {"owl": {"sameas": "x:y"}}), False)

SKOSG = "skos.chthonios.org/v1"
union = {"rdf": {"type": "owl:Class"}, "owl": {"unionOf": {"@list": ["skos:Concept", "skos:Collection"]}}}
check("embedded union class as rdfs:range (ClassRefs takes a Node)", mk(RDF, "Property", "p", "context", {"rdfs": {"range": union}}))
check("embedded restriction as rdfs:subClassOf", mk(RDFS, "Class", "C", "context", {"rdfs": {"subClassOf": {"rdf": {"type": "owl:Restriction"}, "owl": {"onProperty": "skosxl:literalForm", "cardinality": {"value": "1", "datatype": "xsd:nonNegativeInteger"}}}}}))
check("negative: embedded node with a non-object group", mk(RDFS, "Class", "C", "context", {"rdfs": {"subClassOf": {"rdf": "owl:Class"}}}), False)
check("negative: @list with an extra key", mk(RDF, "Property", "p", "context", {"rdfs": {"range": {"@list": ["skos:Concept"], "x": 1}}}), False)
check("negative: embedded node as a literal-only value (rdfs:label)", mk(RDFS, "Class", "C", "context", {"rdfs": {"label": union}}), False)
check("skos Concept with prefLabel, broader and inScheme", mk(SKOSG, "Concept", "sales", "context", {"skos": {"prefLabel": {"value": "Sales", "language": "en"}, "broader": {"namespace": "context", "apiVersion": SKOSG, "kind": "Concept", "name": "finance"}, "inScheme": {"namespace": "context", "apiVersion": SKOSG, "kind": "ConceptScheme", "name": "departments"}}}))
check("negative: skos:inScheme points at a Concept (range ConceptScheme)", mk(SKOSG, "Concept", "sales", "context", {"skos": {"inScheme": {"namespace": "context", "apiVersion": SKOSG, "kind": "Concept", "name": "finance"}}}), False)
check("negative: skos:prefLabel as a reference (range rdfs:Literal via subPropertyOf rdfs:label)", mk(SKOSG, "Concept", "sales", "context", {"skos": {"prefLabel": {"namespace": "x", "kind": "Resource", "name": "y"}}}), False)
t_ok = lambda label, obj, ok: print(("PASS" if (not list(Draft202012Validator(crds[(CTX, "Statement")], registry=reg).iter_errors({"apiVersion": CTX, "kind": "Statement", "metadata": {"name": "t"}, "spec": {"subject": {"kind": "Resource", "name": "a"}, "predicate": "p", "object": obj}}))) == ok else "UNEXPECTED") + f": {label}")
t_ok("statement: embedded node object", union, True)
t_ok("statement: embedded list object", {"@list": ["a:b", "c:d"]}, True)
t_ok("negative statement: object map with kind but no name", {"kind": "Resource"}, False)

FOAFG = "foaf.chthonios.org/v1"
pref = lambda kind, name, g=FOAFG: {"namespace": "context", "apiVersion": g, "kind": kind, "name": name}
check("foaf Person with name, knows and homepage", mk(FOAFG, "Person", "alice", "context", {"foaf": {"name": "Alice", "knows": pref("Person", "bob"), "homepage": pref("Document", "alice-home")}}))
check("negative: foaf:knows points at a Document (range Person)", mk(FOAFG, "Person", "alice", "context", {"foaf": {"knows": pref("Document", "alice-home")}}), False)
check("negative: foaf:name as a reference (DatatypeProperty)", mk(FOAFG, "Person", "alice", "context", {"foaf": {"name": pref("Person", "bob")}}), False)
check("negative: foaf:knows on an Organization (domain Person)", mk(FOAFG, "Organization", "acme", "context", {"foaf": {"knows": pref("Person", "bob")}}), False)

PROVG = "prov.chthonios.org/v1"
pr = lambda kind, name: {"namespace": "context", "apiVersion": PROVG, "kind": kind, "name": name}
check("prov Activity with used, wasAssociatedWith and startedAtTime", mk(PROVG, "Activity", "build-42", "context", {"prov": {"used": pr("Entity", "source-tree"), "wasAssociatedWith": pr("Agent", "ci"), "startedAtTime": {"value": "2026-12-04T10:00:00Z", "datatype": "xsd:dateTime"}}}))
check("negative: prov:used points at an Agent (range Entity)", mk(PROVG, "Activity", "build-42", "context", {"prov": {"used": pr("Agent", "ci")}}), False)
check("negative: prov:startedAtTime on an Entity (domain Activity)", mk(PROVG, "Entity", "artifact", "context", {"prov": {"startedAtTime": "2026-12-04"}}), False)
import yaml as _y
_inv = {d["metadata"]["name"]: d["kind"] for d in _y.safe_load_all(open("prov/properties.yaml")) if d}
print(("PASS" if _inv.get("hadDelegate") == "ObjectProperty" else "UNEXPECTED") + f": prov:hadDelegate (no rdf:type) is inferred an ObjectProperty from owl:inverseOf -> {_inv.get('hadDelegate')}")
_st = [d for d in _y.safe_load_all(open("prov/statements.yaml")) if d]
_names = {d["metadata"]["name"] for d in _st}
_meta = [d for d in _st if d["spec"]["subject"].get("kind") == "Statement"]
print(("PASS" if len(_meta) == 12 and all(d["spec"]["subject"]["name"] in _names for d in _meta) else "UNEXPECTED") + f": {len(_meta)} axiom annotations are statements about existing statements")

G9 = lambda p: f"{p}.chthonios.org/v1"
r9 = lambda p, kind, name: {"namespace": "context", "apiVersion": G9(p), "kind": kind, "name": name}
check("dcat Dataset with title, distribution, publisher and temporal coverage", mk(G9("dcat"), "Dataset", "sales-2026", "context", {
    "dcterms": {"title": {"value": "Sales 2026", "language": "en"}, "publisher": r9("foaf", "Organization", "acme")},
    "dcat": {"distribution": r9("dcat", "Distribution", "sales-2026-csv"), "keyword": [{"value": "sales", "language": "en"}]}}))
check("negative: dcat:distribution points at a Dataset (range Distribution)", mk(G9("dcat"), "Dataset", "sales-2026", "context", {"dcat": {"distribution": r9("dcat", "Dataset", "other")}}), False)
check("dcat Distribution with downloadURL and mediaType", mk(G9("dcat"), "Distribution", "sales-2026-csv", "context", {"dcat": {"downloadURL": "https://example.org/sales-2026.csv", "mediaType": r9("dcterms", "MediaType", "text-csv")}}))
check("org Membership linking a person, an organisation and a role", mk(G9("org"), "Membership", "alice-at-acme", "context", {"org": {"member": r9("foaf", "Person", "alice"), "organization": r9("org", "Organization", "acme"), "role": r9("org", "Role", "engineer")}}))
check("negative: org:memberOf on an Organization pointing at a Role (range Organization)", mk(G9("foaf"), "Person", "alice", "context", {"org": {"memberOf": r9("org", "Role", "engineer")}}), False)
check("vcard Individual with fn and hasEmail", mk(G9("vcard"), "Individual", "alice-card", "context", {"vcard": {"fn": "Alice Example", "hasEmail": "mailto:alice@example.org"}}))
check("vcard Individual with a tel: IRI (an Iri, not a CURIE with prefix tel)", mk(G9("vcard"), "Individual", "alice-card", "context", {"vcard": {"hasTelephone": "tel:+44-20-7946-0000"}}))
check("vcard Individual with a short tel: IRI (tel:0123 would also fit the CURIE pattern without the exclusion)", mk(G9("vcard"), "Individual", "alice-card", "context", {"vcard": {"hasTelephone": "tel:0123"}}))
check("time Interval with hasBeginning an Instant", mk(G9("time"), "Interval", "q1-2026", "context", {"time": {"hasBeginning": r9("time", "Instant", "2026-01-01"), "hasEnd": r9("time", "Instant", "2026-03-31")}}))
check("negative: time:hasBeginning points at an Interval (range Instant)", mk(G9("time"), "Interval", "q1-2026", "context", {"time": {"hasBeginning": r9("time", "Interval", "x")}}), False)
_dt = {d["metadata"]["name"]: d["apiVersion"].split(".")[0] + " " + d["kind"] for d in _y.safe_load_all(open("dcterms/instances.yaml")) if d}
print(("PASS" if _dt.get("terms") == "owl Ontology" else "UNEXPECTED") + f": dcterms:terms (no rdf:type) is an Ontology, from the range of owl:imports -> {_dt.get('terms')}")

check("rfc RfcDocument with stream, category, series and updates", mk(G9("rfc"), "RfcDocument", "rfc9999", "context", {
    "dcterms": {"identifier": "RFC 9999", "title": "An example"},
    "rfc": {"publicationStream": r9("rfc", "PublicationStream", "IETFStream"), "publicationCategory": r9("rfc", "PublicationCategory", "StandardsTrack"),
            "standardsMaturity": r9("rfc", "StandardsMaturity", "ProposedStandard"), "updates": r9("rfc", "RfcDocument", "rfc2119")}}))
check("negative: rfc:publicationCategory points at a PublicationStream (separate axes)", mk(G9("rfc"), "RfcDocument", "rfc9999", "context", {"rfc": {"publicationCategory": r9("rfc", "PublicationStream", "IETFStream")}}), False)
check("negative: rfc:updates on a Series (domain RfcDocument)", mk(G9("rfc"), "Series", "BCP99", "context", {"rfc": {"updates": r9("rfc", "RfcDocument", "rfc2119")}}), False)
check("bcp14 Keyword as a SKOS concept (prefLabel, notation, exactMatch)", mk(G9("bcp14"), "Keyword", "MUST", "context", {"skos": {"prefLabel": {"value": "MUST", "language": "en"}, "notation": "MUST", "exactMatch": r9("bcp14", "Keyword", "SHALL")}}))
_kw = {d["metadata"]["name"]: d for d in _y.safe_load_all(open("bcp14/instances.yaml")) if d}
_src = _kw["MUST"]["spec"]["dcterms"]["source"]
print(("PASS" if isinstance(_src, dict) and _src.get("kind") == "RfcDocument" and _src.get("name") == "rfc2119" else "UNEXPECTED") + f": bcp14:MUST dcterms:source is a typed reference to rfc:rfc2119 (named in rfc/iris.yaml) -> {_src}")

check("bibo Report with ordered authors, cites, status and numPages", mk(G9("bibo"), "Report", "q3-review", "context", {
    "dcterms": {"title": {"value": "Q3 architecture review", "language": "en"}},
    "bibo": {"authorList": {"@list": [r9("foaf", "Person", "alice"), r9("foaf", "Person", "bob")]}, "cites": r9("bibo", "Standard", "iso-27001"),
             "status": {"namespace": "bibo", "apiVersion": G9("bibo"), "kind": "DocumentStatus", "name": "status-draft"}, "numPages": 42}}))
check("negative: bibo:status points at a Report (range DocumentStatus)", mk(G9("bibo"), "Report", "q3-review", "context", {"bibo": {"status": r9("bibo", "Report", "x")}}), False)
check("negative: bibo:cites points at an rfc RfcDocument (not a bibo:Document)", mk(G9("bibo"), "Report", "q3-review", "context", {"bibo": {"cites": r9("rfc", "RfcDocument", "rfc2119")}}), False)
_bi = {d["metadata"]["name"]: d["apiVersion"].split(".")[0] + " " + d["kind"] for d in _y.safe_load_all(open("bibo/instances.yaml")) if d}
print(("PASS" if _bi.get("bdarcus") == "foaf Person" and _bi.get("status-draft") == "bibo DocumentStatus" else "UNEXPECTED") + f": owl:Thing and owl:NamedIndividual lose to real types -> bdarcus {_bi.get('bdarcus')}, status-draft {_bi.get('status-draft')}")

EV = G9("eval")
def basis(n): return {"namespace": "eval", "apiVersion": EV, "kind": "Basis", "name": n}
check("eval Evidence with basis, quote, strength, source and attribution", mk(EV, "Evidence", "alice-ev-1", "acme", {
    "rdfs": {"comment": {"value": "Alice is mentioned as an employee in section 3", "language": "en"}},
    "eval": {"basedOn": basis("corpus-verbatim"), "quote": "Alice Example, an employee of Acme", "strength": 0.8},
    "dcterms": {"source": {"namespace": "acme", "apiVersion": G9("bibo"), "kind": "DocumentPart", "name": "s3"}}}))
check("negative: eval:basedOn points at a Person (range Basis)", mk(EV, "Evidence", "e", "acme", {"eval": {"basedOn": r9("foaf", "Person", "alice")}}), False)
check("negative: eval:priority on Evidence (domain Heuristic)", mk(EV, "Evidence", "e", "acme", {"eval": {"priority": 5}}), False)
check("eval Assessment with scores, counts, gate and method", mk(EV, "Assessment", "t-assessment", "acme", {
    "eval": {"assesses": {"namespace": "acme", "apiVersion": CTX, "kind": "Statement", "name": "t"}, "score": 0.83, "fidelity": 0.9,
             "veracity": 0.4, "margin": 0.5, "supportSources": 3, "refuteSources": 1, "depth": 2, "dependents": 4,
             "gate": {"namespace": "eval", "apiVersion": G9("skos"), "kind": "Concept", "name": "auto-accepted"},
             "computedBy": {"namespace": "eval", "apiVersion": EV, "kind": "Method", "name": "default"}}}))
check("eval Heuristic with prefers, over, unless, priority, weight and mode", mk(EV, "Heuristic", "h", "eval", {
    "eval": {"appliesTo": {"namespace": "foaf", "apiVersion": G9("owl"), "kind": "Class", "name": "Agent"},
             "prefers": {"namespace": "vcard", "apiVersion": G9("owl"), "kind": "Class", "name": "Individual"},
             "over": {"namespace": "foaf", "apiVersion": G9("owl"), "kind": "Class", "name": "Person"},
             "unless": {"namespace": "eval", "apiVersion": EV, "kind": "Heuristic", "name": "actor-person"},
             "priority": 50, "weight": 0.7, "heuristicMode": {"namespace": "eval", "apiVersion": EV, "kind": "Mode", "name": "advisory"}}}))
_ei = {d["metadata"]["name"]: d["kind"] for d in _y.safe_load_all(open("eval/instances.yaml")) if d}
print(("PASS" if sum(1 for k in _ei.values() if k == "Heuristic") == 8 and _ei.get("corpus-verbatim") == "Basis" else "UNEXPECTED") + f": eval has 8 starter heuristics and the basis concepts -> {sorted(_ei.items())[:4]}...")
_cw = [d for d in _y.safe_load_all(open("eval/statements.yaml")) if d and isinstance(d["spec"]["predicate"], dict) and d["spec"]["predicate"].get("name") == "competesWith"]
print(("PASS" if any(d["spec"]["subject"].get("name") == "Individual" and d["spec"]["object"].get("name") == "Person" for d in _cw) else "UNEXPECTED") + ": vcard:Individual eval:competesWith foaf:Person is a typed Statement")

V = Draft202012Validator(crds[(CTX, "Statement")], registry=reg)
base = {"apiVersion": CTX, "kind": "Statement", "metadata": {"name": "t"}, "spec": {"subject": {"kind": "Resource", "name": "a"}, "predicate": "p", "object": "o"}}
def t(label, patch, ok):
    d = copy.deepcopy(base); d["spec"].update(patch); r = not list(V.iter_errors(d))
    print(("PASS" if r == ok else "UNEXPECTED") + f": {label} -> {'valid' if r else 'invalid'}")
t("statement: object number 42", {"object": 42}, True)
t("statement: object boolean", {"object": True}, True)
t("statement: context null", {"context": None}, True)
t("statement: object ref missing name", {"object": {"kind": "Resource"}}, False)
t("statement: predicate number", {"predicate": 5}, False)
FOAF, RM = "foaf.chthonios.org/v1", "oslc-rm.chthonios.org/v1"
req = {"namespace": "context", "apiVersion": RM, "kind": "Requirement", "name": "br-1"}
check("negative: an OSLC RM link on a foaf Person (domain from the RM shapes)", mk(FOAF, "Person", "p", "context", {"oslc-rm": {"validatedBy": req}}), False)
check("an OSLC RM link on a Requirement", mk(RM, "Requirement", "br-2", "context", {"oslc-rm": {"validatedBy": req}}))
BIBO, EVAL = "bibo.chthonios.org/v1", "eval.chthonios.org/v1"
genre = {"namespace": "eval", "apiVersion": EVAL, "kind": "CorpusGenre", "name": "email-thread"}
check("an eval genre on a bibo Email (bibo:Document is a corpus member)", mk(BIBO, "Email", "e1", "context", {"eval": {"genre": genre}}))
check("sdlc states on a bibo Webpage", mk(BIBO, "Webpage", "w1", "context", {"sdlc": {"states": {"namespace": "context", "apiVersion": "sdlc.chthonios.org/v1", "kind": "UserStory", "name": "us-1"}}}))
KIT = "kit.chthonios.org/v1"
def kref(kind, name): return {"namespace": "context-kit", "apiVersion": KIT, "kind": kind, "name": name}
check("a kit Release of a Version", mk(KIT, "Release", "r", "context-kit", {"kit": {"releases": kref("Version", "v")}}))
check("negative: a kit Release of a Skill", mk(KIT, "Release", "r", "context-kit", {"kit": {"releases": kref("Skill", "s")}}), False)
check("a kit Version that requires a Skill (a subclass of Item)", mk(KIT, "Version", "v", "context-kit", {"kit": {"requires": kref("Skill", "s")}}))
check("negative: a misspelt kit property", mk(KIT, "Version", "v", "context-kit", {"kit": {"manifst": "{}"}}), False)
check("negative: an event on a HookHandler", mk(KIT, "HookHandler", "h", "context-kit", {"kit": {"event": "Stop"}}), False)

# A missing group falls through to the open schema for unknown prefixes.
for prefix in ("memory", "commitment", "claim", "lesson"):
    open_groups = [key for key, schema in crds.items() if key != (CTX, "Statement")
                   and schema["properties"]["spec"]["properties"].get(prefix, {}).get("additionalProperties") is not False]
    print(("UNEXPECTED" if open_groups else "PASS") + f": closed {prefix} group on all vocabulary kinds, exceptions {open_groups[:3]}")

MEMORY = "memory.chthonios.org/v1"
def recollection(fields): return mk(MEMORY, "Recollection", "entry", "context", {"memory": fields})
graph = pr("Entity", "history")
check("a Recollection in a named graph", recollection({"inGraph": graph}))
check("negative: a misspelt memory property", recollection({"inGrahp": graph}), False)
check("negative: a Person as graph", recollection({"inGraph": pr("Person", "alice")}), False)
check("negative: a response to a Plan", recollection({"respondsTo": pr("Plan", "review")}), False)
check("negative: memory:inGraph on a prov Entity", mk(PROVG, "Entity", "source", "context", {"memory": {"inGraph": graph}}), False)
check("a prov Activity using a Recollection", mk(PROVG, "Activity", "review", "context", {"prov": {"used": r9("memory", "Recollection", "entry")}}))

COMMITMENT = "commitment.chthonios.org/v1"
def coverage(fields): return mk(COMMITMENT, "Coverage", "attachment", "context", {"commitment": fields})
undertaking = r9("commitment", "Commitment", "custody")
check("Coverage with a Commitment as undertaking", coverage({"undertaking": undertaking}))
check("a prov Activity using a Decision", mk(PROVG, "Activity", "review", "context", {"prov": {"used": r9("commitment", "Decision", "transfer")}}))
check("negative: misspelt commitment:undertaking", coverage({"undertkaing": undertaking}), False)
check("negative: a Plan as undertaking", coverage({"undertaking": r9("prov", "Plan", "transfer")}), False)
check("Coverage with a Coverage reference as previous coverage", coverage({"previousCoverage": r9("commitment", "Coverage", "first-period")}))
check("negative: an Obligation as previous coverage", coverage({"previousCoverage": r9("commitment", "Obligation", "duty")}), False)
check("negative: commitment:effectType on a Recollection", mk(MEMORY, "Recollection", "entry", "context", {"commitment": {"effectType": r9("skos", "Concept", "attach")}}), False)

CLAIM = "claim.chthonios.org/v1"
def promotion(fields): return mk(CLAIM, "Promotion", "adoption", "context", {"claim": fields})
check("Promotion with scope", promotion({"scope": "billing"}))
check("negative: misspelt claim:scope", promotion({"scoep": "billing"}), False)
check("negative: an Activity as promotion mode", promotion({"promotionMode": pr("Activity", "review")}), False)
for kind in ("Claim", "Promotion"):
    check(f"a prov Activity using a {kind}", mk(PROVG, "Activity", "review", "context", {"prov": {"used": r9("claim", kind, "record")}}))

LESSON = "lesson.chthonios.org/v1"
def lesson_record(kind, fields): return mk(LESSON, kind, "record", "context", {"lesson": fields})
check("LessonRevision with guidance", lesson_record("LessonRevision", {"guidance": "Check the contract."}))
check("negative: guidance on an Adoption", lesson_record("Adoption", {"guidance": "Check the contract."}), False)
check("negative: misspelt lesson:guidance", lesson_record("LessonRevision", {"guidence": "Check the contract."}), False)
check("negative: an Activity as adoption level", lesson_record("Adoption", {"adoptionLevel": pr("Activity", "review")}), False)
check("negative: adopting a Lesson without a revision", lesson_record("Adoption", {"adoptsRevision": r9("lesson", "Lesson", "guide")}), False)
check("a release Entity with a Decision", mk(PROVG, "Entity", "release", "context", {"lesson": {"releasedBy": r9("commitment", "Decision", "release-1")}}))
for kind in ("AccountOfUse", "Adoption", "Contribution", "Lesson", "LessonRevision"):
    check(f"a prov Activity using a {kind}", mk(PROVG, "Activity", "review", "context", {"prov": {"used": r9("lesson", kind, "record")}}))

# BACM: a relationship is a resource of its own, and each end takes only the kinds the metamodel allows.
check_file("bacm/examples/capability.yaml", strict=True)
_scopes = next(d for d in docs("bacm/examples/capability.yaml") if d["kind"] == "Scopes")
_wrong = copy.deepcopy(_scopes)
_wrong["spec"]["bacm-cap"]["scopes_to_scopes"] = r9("bacm-cus", "Customer", "borrower")
check("negative: a Customer as the capability that scopes points at", _wrong, False)
_wrong = copy.deepcopy(_scopes)
_wrong["spec"]["bacm-cap"]["scopes_to_scope"] = _wrong["spec"]["bacm-cap"].pop("scopes_to_scopes")
check("negative: misspelt bacm-cap:scopes_to_scopes", _wrong, False)

# OMG's 1.1 file gives a Customer no BACMElement_name, so the page says to use a label.
_customer = mk("bacm-cus.chthonios.org/v1", "Customer", "borrower", "context", {"rdfs": {"label": "Borrower"}, "dcterms": {"description": "Borrows items."}})
check("a bacm-cus Customer named by rdfs:label", _customer)

# VDML: its Activity is a BACM Activity, so BACM's relationships take it. Its Role is not a BACM Performer.
check_file("bacm-vdml/examples/loan-value.yaml", strict=True)
check_file("bacm-vdml/examples/bank-loan-value.yaml", strict=True)
_vdml = docs("bacm-vdml/examples/loan-value.yaml")
_wrong = copy.deepcopy(next(d for d in _vdml if d["kind"] == "Implements1"))
_wrong["spec"]["bacm-prc"]["implements_1_from_implements_1"] = r9("bacm-vdml", "ValueAdd", "decision-time")
check("negative: a VDML ValueAdd implementing a value stream stage", _wrong, False)
_role = lambda ref: mk("bacm-cap.chthonios.org/v1", "PerformerRole", "approver", "context", {"bacm-cap": {"PerformerRole_assignTo_2": ref}})
check("a VDML Actor filling a BACM PerformerRole", _role(r9("bacm-vdml", "Actor", "clerk")))
check("negative: a VDML Role filling a BACM PerformerRole", _role(r9("bacm-vdml", "Role", "approver")), False)
check("negative: a VDML Performer filling a BACM PerformerRole", _role(r9("bacm-vdml", "Performer", "approver")), False)
_activity = lambda ref: mk("bacm-vdml.chthonios.org/v1", "Activity", "approve", "context", {"bacm-vdml": {"executedBy": ref}})
check("a VDML Activity executed by a Service", _activity(r9("eai", "Service", "loan-approval")))
check("negative: executedBy on a ValueAdd", mk("bacm-vdml.chthonios.org/v1", "ValueAdd", "v", "context", {"bacm-vdml": {"executedBy": r9("eai", "Service", "loan-approval")}}), False)

# The sdlc example pins every trace to versions, and its result has a status.
exs = docs("sdlc/examples/example.yaml")
stm = [d["spec"] for d in exs if d["kind"] == "Statement"]
def has_st(subj, pred):
    return any(s["subject"].get("name") == subj and isinstance(s["predicate"], dict) and s["predicate"]["name"] == pred for s in stm)
versions = [d["metadata"]["name"] for d in exs if d["kind"] != "Statement" and re.search(r"-v\d+$", d["metadata"]["name"])]
unpinned = [v for v in versions if not (has_st(v, "isVersionOf") and has_st(v, "versionId"))]
print(("PASS" if versions and not unpinned else "UNEXPECTED") + f": sdlc example: {len(versions)} versions, unpinned {unpinned}")
print(("PASS" if has_st("tr-1", "status") else "UNEXPECTED") + ": sdlc example: tr-1 has an oslc-qm status")

# The Statement kind's extended verbs: similar and rescore, advised to the eval deployment's route
_sk = docs("default/CustomResourceDefinitions/Statement.yaml")[0]["spec"]
_vok = {"similar", "rescore"} <= set(_sk.get("verbs", [])) and any(
    {"similar", "rescore"} <= set(a.get("verbs", [])) and any(str(x.get("uri", "")).startswith("direct:eval-statement-verbs") for x in a.get("actions", []))
    for a in _sk.get("advice", []))
print(("PASS" if _vok else "UNEXPECTED") + ": Statement kind: similar and rescore verbs advised to direct:eval-statement-verbs")

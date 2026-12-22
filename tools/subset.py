#!/usr/bin/env python3
"""
Extract a curated subset of a vocabulary into a Turtle (N-Triples) file the pipeline loads.

    .venv/bin/python -I tools/subset.py <vocabulary-folder>

The folder holds subset.yaml, the curated list, and the full source under source/ (outside the pipeline's
$ns/*.ttl glob). The result is <vocabulary-folder>/index.ttl, in N-Triples (valid Turtle), with a comment header
saying what it was made from. Re-run it after changing subset.yaml or the source.

subset.yaml:

    source: source/bibo.ttl           # relative to the folder
    namespace: http://purl.org/ontology/bibo/
    ontology: true                    # keep the ontology header (the namespace IRI, with or without # or /)
    ancestors: true                   # also keep the super-classes and super-properties of kept terms, in the namespace
    keep: [Document, Report, cites]   # local names of the classes, properties and individuals to keep
    keep-iris: []                     # other subjects to keep, as full IRIs (BIBO's creators)
    prune: [rdfs:domain]              # predicates whose triples are dropped when the object is a namespace term that
                                      # isn't kept (schema:domainIncludes to a class outside the subset)
    drop-predicates: []               # predicates dropped everywhere
    members: false                    # also keep the namespace's instances of kept classes (enumeration members)
    no-members: []                    # classes whose instances aren't kept even so (schema:Boolean's True and False)
    exclude-if: []                    # predicates that disqualify a member or ancestor (schema:supersededBy, schema:isPartOf)
    shapes: []                        # OSLC resource-shape files (relative to the folder): each kept property of the
                                      # namespace gets schema:domainIncludes the classes whose shapes list it, and
                                      # schema:rangeIncludes their oslc:range (or xsd: oslc:valueType). keep: all keeps
                                      # every subject in the namespace
    drop: []                          # local names never kept, even by keep: all (archaic terms)
    domains: {}                       # local name -> [local names or <IRIs>]: schema:domainIncludes given by hand
    require-domain: false             # fail, listing them, when a kept property has no rdfs:domain or domainIncludes
    require: []                       # predicates every kept subject that had them must keep at least one of after
                                      # pruning (schema:domainIncludes: a property left with no domain applies everywhere)
    name-nodes: []                    # [{type, member, name}]: gives an IRI, <namespace><name>, to the one unreferenced
                                      # blank node of that rdf:type whose owl:members list holds the member (a full IRI),
                                      # and keeps it. An owl:AllDisjointClasses axiom has no name of its own

Kept: every triple whose subject is a kept term, and the blank nodes those triples reach. Triples about other
vocabularies' terms are dropped. References from kept triples to namespace terms that aren't kept, and aren't
pruned, are listed as dangling, so the subset can be widened or the reference pruned deliberately.

Needs Apache Jena's riot on the PATH.
"""
import re
import subprocess
import sys
from collections import defaultdict
from pathlib import Path

import yaml

PREFIXES = {
    "rdf": "http://www.w3.org/1999/02/22-rdf-syntax-ns#",
    "rdfs": "http://www.w3.org/2000/01/rdf-schema#",
    "owl": "http://www.w3.org/2002/07/owl#",
    "schema": "http://schema.org/",
}
LINE = re.compile(r"^(\S+) (\S+) (.*) \.$")


def iri(curie: str) -> str:
    p, l = curie.split(":", 1)
    return f"<{PREFIXES[p]}{l}>" if p in PREFIXES else curie


OSLC = "http://open-services.net/ns/core#"
XSD = "http://www.w3.org/2001/XMLSchema#"
# Ranges that say nothing about the value's class: no schema:rangeIncludes for them.
OPEN_RANGES = {f"<{OSLC}Any>", f"<{OSLC}AnyResource>", f"<{OSLC}Resource>", f"<{OSLC}LocalResource>", "<http://www.w3.org/2000/01/rdf-schema#Resource>"}


def read_nt(path: Path) -> list[tuple]:
    nt = subprocess.run(["riot", "--output=nt", str(path)], check=True, capture_output=True, text=True).stdout
    return [LINE.match(l.strip()).groups() for l in nt.splitlines() if l.strip() and not l.startswith("#")]


def shape_triples(shapes_nt: list[tuple], ns: str, keep: "set | None" = None) -> list[tuple]:
    """schema:domainIncludes and schema:rangeIncludes for the namespace's own properties, from OSLC resource shapes.

    A shape (oslc:describes C; oslc:property P) gives each P's oslc:propertyDefinition the domain C, and its oslc:range
    values the ranges, except the open ones (oslc:Any, oslc:Resource, ...). With no usable range, an xsd: oslc:valueType
    is the range. Properties of other vocabularies (dcterms:title) are left alone, as are properties not kept.
    """
    by_s = defaultdict(list)
    for s, p, o in shapes_nt:
        by_s[s].append((p, o))
    val = lambda s, p: [o for p_, o in by_s.get(s, []) if p_ == f"<{OSLC}{p}>"]
    out = []
    for shape in list(by_s):
        for cls in val(shape, "describes"):
            for node in val(shape, "property"):
                for prop in val(node, "propertyDefinition"):
                    if not prop.startswith(f"<{ns}") or (keep is not None and prop not in keep):
                        continue
                    # A class of this namespace that isn't kept (oslc:Compact) would dangle: leave it out.
                    dangles = lambda c: keep is not None and c.startswith(f"<{ns}") and c not in keep
                    if not dangles(cls):
                        out.append((prop, "<http://schema.org/domainIncludes>", cls))
                    ranges = [r for r in val(node, "range") if r not in OPEN_RANGES and not dangles(r)]
                    if not ranges:
                        ranges = [t for t in val(node, "valueType") if t.startswith(f"<{XSD}")]
                    out += [(prop, "<http://schema.org/rangeIncludes>", r) for r in ranges]
    return list(dict.fromkeys(out))


def name_nodes(triples: list[tuple], ns: str, entries: list[dict]) -> list[tuple]:
    """Gives each entry's blank node its IRI. Stops unless exactly one node matches and the IRI is unused."""
    props = defaultdict(lambda: defaultdict(list))
    for s, p, o in triples:
        props[s][p].append(o)
    used = {o for _, _, o in triples}

    def members(node: str) -> list[str]:
        out = []
        for cell in props[node][iri("owl:members")]:
            while cell in props and cell != iri("rdf:nil"):
                out += props[cell][iri("rdf:first")]
                cell = (props[cell][iri("rdf:rest")] or [iri("rdf:nil")])[0]
        return out

    names = {}
    for e in entries:
        target = f"<{ns}{e['name']}>"
        if target in props or target in names.values():
            sys.exit(f"{e['name']} is already in the source")
        found = [s for s in list(props) if s.startswith("_:") and s not in used
                 and iri(e["type"]) in props[s][iri("rdf:type")] and f"<{e['member']}>" in members(s)]
        if len(found) != 1 or found[0] in names:
            sys.exit(f"{e['name']}: {len(found)} nodes match")
        names[found[0]] = target
    return [(names.get(s, s), p, o) for s, p, o in triples]


def main(folder: Path) -> None:
    conf = yaml.safe_load((folder / "subset.yaml").read_text())
    ns = conf["namespace"]
    src = folder / conf["source"]
    triples = name_nodes(read_nt(src), ns, conf.get("name-nodes", []))

    by_subject = defaultdict(list)
    for t in triples:
        by_subject[t[0]].append(t)

    if conf.get("keep") == "all":
        keep = {x for x in by_subject if x.startswith(f"<{ns}") and x not in (f"<{ns}>", f"<{ns.rstrip('#/')}>")}
    else:
        keep = {f"<{ns}{n}>" for n in conf.get("keep", [])}
    keep -= {f"<{ns}{n}>" for n in conf.get("drop", [])}
    keep |= {f"<{i}>" for i in conf.get("keep-iris", [])}
    keep |= {f"<{ns}{e['name']}>" for e in conf.get("name-nodes", [])}
    if conf.get("ontology"):
        header = [h for h in (f"<{ns}>", f"<{ns.rstrip('#/')}>") if h in by_subject]
        if not header:
            sys.exit(f"no ontology header <{ns}> in the source")
        keep |= set(header)
    missing = sorted(k for k in keep if k not in by_subject)
    if missing:
        sys.exit(f"not in the source: {', '.join(missing)}")

    exclude = {iri(p) for p in conf.get("exclude-if", [])}
    excluded = lambda x: any(p in exclude for _, p, _ in by_subject.get(x, []))
    added = set()
    if conf.get("ancestors"):
        sup = {iri("rdfs:subClassOf"), iri("rdfs:subPropertyOf")}
        stack = list(keep)
        while stack:
            for s, p, o in by_subject.get(stack.pop(), []):
                # A superseded or extension ancestor isn't added; prune the link to it (rdfs:subPropertyOf).
                if p in sup and o.startswith(f"<{ns}") and o not in keep and o in by_subject and not excluded(o):
                    keep.add(o)
                    added.add(o)
                    stack.append(o)

    members = set()
    if conf.get("members"):
        no_members = {f"<{ns}{n}>" for n in conf.get("no-members", [])}
        rdf_type = iri("rdf:type")
        for x, ts in by_subject.items():
            if x in keep or not x.startswith(f"<{ns}") or excluded(x):
                continue
            if any(p == rdf_type and o in keep and o not in no_members for _, p, o in ts):
                members.add(x)
        keep |= members

    prune = {iri(p) for p in conf.get("prune", [])}
    drop = {iri(p) for p in conf.get("drop-predicates", [])}
    in_ns = lambda t: t.startswith(f"<{ns}") and t not in (f"<{ns}>", f"<{ns.rstrip('#/')}>")

    out, dangling, pruned = [], defaultdict(set), 0
    seen_bnodes = set()

    def emit(s):
        for t in by_subject.get(s, []):
            _, p, o = t
            if p in drop:
                continue
            if p in prune and in_ns(o) and o not in keep:
                nonlocal pruned
                pruned += 1
                continue
            out.append(t)
            if o.startswith("_:") and o not in seen_bnodes:
                seen_bnodes.add(o)
                emit(o)
            elif in_ns(o) and o not in keep:
                dangling[o].add(p)

    for s in sorted(keep):
        emit(s)

    require = {iri(p) for p in conf.get("require", [])}
    kept_preds = defaultdict(set)
    for s_, p_, _ in out:
        kept_preds[s_].add(p_)
    stranded = sorted(x for x in keep for r in require
                      if any(p == r for _, p, _ in by_subject.get(x, [])) and r not in kept_preds[x])

    derived = shape_triples([t for sh in conf.get("shapes", []) for t in read_nt(folder / sh)], ns, keep)
    for local, domains in (conf.get("domains") or {}).items():
        for d in domains:
            derived.append((f"<{ns}{local}>", iri("schema:domainIncludes"), d if d.startswith("<") else f"<{ns}{d}>"))
    derived = [t for t in dict.fromkeys(derived) if t not in set(out)]
    out += derived

    if conf.get("require-domain"):
        prop_types = {iri(c) for c in ("rdf:Property", "owl:ObjectProperty", "owl:DatatypeProperty",
                                       "owl:AnnotationProperty", "owl:FunctionalProperty")}
        has_domain = {s_ for s_, p_, _ in out if p_ in (iri("rdfs:domain"), iri("schema:domainIncludes"))}
        no_domain = sorted(x for x in keep if x not in has_domain
                           and any(p == iri("rdf:type") and o in prop_types for _, p, o in by_subject.get(x, [])))
        if no_domain:
            sys.exit("no domain: " + ", ".join(x.replace(f"<{ns}", "").rstrip(">") for x in no_domain))

    target = folder / "index.ttl"
    with target.open("w") as f:
        f.write(f"# Generated by tools/subset.py from {conf['source']} and subset.yaml; don't edit by hand.\n")
        f.write(f"# {len(keep)} subjects kept ({len(added)} added as ancestors), {len(out)} of {len(triples)} triples, "
                f"{pruned} pruned references.\n")
        if derived:
            f.write(f"# {len(derived)} triples derived from {', '.join(conf.get('shapes', [])) or 'subset.yaml'}"
                    f" (schema:domainIncludes, schema:rangeIncludes).\n")
        # The source's own prefix declarations, so its other vocabularies' terms (vs:term_status) stay CURIEs.
        for m in re.finditer(r"(?im)^\s*(?:@prefix|prefix)\s+([A-Za-z][\w-]*)?:\s*<([^>]+)>", src.read_text()):
            f.write(f"@prefix {m.group(1) or ''}: <{m.group(2)}> .\n")
        for s, p, o in out:
            f.write(f"{s} {p} {o} .\n")

    short = lambda t: t.replace(f"<{ns}", "").rstrip(">")
    print(f"{folder.name}: kept {len(keep)} subjects, {len(out)} of {len(triples)} triples, {len(seen_bnodes)} blank nodes, "
          f"pruned {pruned} references -> {target}")
    if added:
        print("  added as ancestors: " + ", ".join(sorted(short(a) for a in added)))
    if members:
        print(f"  {len(members)} members of kept classes")
    if stranded:
        print(f"  ERROR: {len(stranded)} subjects lost every {', '.join(conf['require'])}: " + ", ".join(short(x) for x in stranded))
    if stranded:
        sys.exit(1)
    if dangling:
        print(f"  dangling references to {len(dangling)} terms not kept:")
        for o, ps in sorted(dangling.items()):
            print(f"    {short(o)}  (via {', '.join(sorted(p.rsplit('/', 1)[-1].rsplit('#', 1)[-1].rstrip('>') for p in ps))})")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(Path(sys.argv[1]))

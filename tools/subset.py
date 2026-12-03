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
    require: []                       # predicates every kept subject that had them must keep at least one of after
                                      # pruning (schema:domainIncludes: a property left with no domain applies everywhere)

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


def main(folder: Path) -> None:
    conf = yaml.safe_load((folder / "subset.yaml").read_text())
    ns = conf["namespace"]
    src = folder / conf["source"]
    nt = subprocess.run(["riot", "--output=nt", str(src)], check=True, capture_output=True, text=True).stdout
    triples = [LINE.match(l.strip()).groups() for l in nt.splitlines() if l.strip() and not l.startswith("#")]

    by_subject = defaultdict(list)
    for t in triples:
        by_subject[t[0]].append(t)

    keep = {f"<{ns}{n}>" for n in conf.get("keep", [])}
    keep |= {f"<{i}>" for i in conf.get("keep-iris", [])}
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

    target = folder / "index.ttl"
    with target.open("w") as f:
        f.write(f"# Generated by tools/subset.py from {conf['source']} and subset.yaml; don't edit by hand.\n")
        f.write(f"# {len(keep)} subjects kept ({len(added)} added as ancestors), {len(out)} of {len(triples)} triples, "
                f"{pruned} pruned references.\n")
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

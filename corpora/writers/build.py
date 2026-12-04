"""Generates the writers corpus: claims, resources, statements (kinds and claims) and evidence (with links)."""
import yaml

NS, G = "writers", "g-writers"
CTX, EV, OWL = "context.chthonios.org/v1", "eval.chthonios.org/v1", "owl.chthonios.org/v1"
def r(ns, api, kind, name): return {"namespace": ns, "apiVersion": api, "kind": kind, "name": name}
def lit(v): return {"value": v, "language": "en"}
GRAPH = r(NS, "prov.chthonios.org/v1", "Entity", G)
TYPE = r("rdf", "rdf.chthonios.org/v1", "Property", "type")
STATUS = r("context", OWL, "ObjectProperty", "status")
CAND = r("context", "skos.chthonios.org/v1", "Concept", "candidate")
PERSON = r("foaf", OWL, "Class", "Person")
FW, GFW = r(NS, OWL, "Class", "FantasyWriter"), r(NS, OWL, "Class", "GreatFantasyWriter")
BETTER = r(NS, OWL, "ObjectProperty", "betterWriterThan")
THING = lambda n: r(NS, OWL, "Thing", n)
S1, S2, S3 = "J.R Tolkien is a great fantasy writer", "Ursula Le Guin is a great fantasy writer", "Ursula Leguin is a better writer tan Tolkien"

# claim id, text, evidence, subject, predicate, object, statement name, modality
CLAIMS = [
  ("s01-c01", "Tolkien is a person", S1, "tolkien", TYPE, PERSON, "tolkien-rdf-type-foaf-Person", "asserted"),
  ("s01-c02", "Tolkien is a fantasy writer", S1, "tolkien", TYPE, FW, "tolkien-rdf-type-writers-FantasyWriter", "asserted"),
  ("s01-c03", "Tolkien is a great fantasy writer", S1, "tolkien", TYPE, GFW, "tolkien-rdf-type-writers-GreatFantasyWriter", "opinion"),
  ("s01-c04", "Le Guin is a person", S2, "le-guin", TYPE, PERSON, "le-guin-rdf-type-foaf-Person", "asserted"),
  ("s01-c05", "Le Guin is a fantasy writer", S2, "le-guin", TYPE, FW, "le-guin-rdf-type-writers-FantasyWriter", "asserted"),
  ("s01-c06", "Le Guin is a great fantasy writer", S2, "le-guin", TYPE, GFW, "le-guin-rdf-type-writers-GreatFantasyWriter", "opinion"),
  ("s01-c07", "Le Guin is a better writer than Tolkien", S3, "le-guin", BETTER, THING("tolkien"), "le-guin-writers-betterWriterThan-tolkien", "opinion"),
]
st = {c[0]: c[6] for c in CLAIMS}

def doc(api, kind, name, spec): return {"apiVersion": api, "kind": kind, "metadata": {"name": name, "namespace": NS}, "spec": spec}
def cls(name, label, comment, sup):
    return doc(OWL, "Class", name, {"rdfs": {"label": lit(label), "comment": lit(comment), "subClassOf": [sup]}})

resources = [
  {"apiVersion": "iac.chthonios.org/v1", "kind": "Namespace", "metadata": {"name": NS}},
  doc("bibo.chthonios.org/v1", "Note", "writers-note", {"dcterms": {"title": lit("Three sentences about fantasy writers"), "format": "text/markdown"},
      "bibo": {"uri": {"value": f"/iac/documents/{NS}/writers.md", "datatype": "xsd:anyURI"}}}),
  doc("bibo.chthonios.org/v1", "DocumentPart", "writers-note-s01", {"dcterms": {"title": lit("Sentences 1-3"),
      "isPartOf": r(NS, "bibo.chthonios.org/v1", "Note", "writers-note")}, "bibo": {"section": "s01"}}),
  doc("prov.chthonios.org/v1", "Entity", G, {"dcterms": {"title": lit("Fantasy writers and judgements of them"),
      "source": r(NS, "bibo.chthonios.org/v1", "DocumentPart", "writers-note-s01")}}),
  cls("FantasyWriter", "fantasy writer", "A person who writes fantasy fiction.", PERSON),
  cls("GreatFantasyWriter", "great fantasy writer", "A fantasy writer judged great. Membership is a value judgement.", FW),
  doc(OWL, "ObjectProperty", "betterWriterThan", {"rdfs": {"label": lit("better writer than"),
      "comment": lit("The subject is judged a better writer than the object. A value judgement."), "domain": "foaf:Person", "range": "foaf:Person"}}),
  doc(OWL, "Thing", "tolkien", {"rdfs": {"label": lit("J. R. R. Tolkien")}}),
  doc(OWL, "Thing", "le-guin", {"rdfs": {"label": lit("Ursula K. Le Guin")}}),
]

def stmt(name, s, p, o, ann=None):
    d = {"apiVersion": CTX, "kind": "Statement", "metadata": {"name": name, "namespace": NS}, "spec": {"subject": s, "predicate": p, "object": o, "context": GRAPH}}
    if ann: d["metadata"]["annotations"] = ann
    return d

statements = []
for cid, text, ev, subj, p, o, name, mod in CLAIMS:
    statements.append(stmt(name, THING(subj), p, o, {"context.chthonios.org/evidence": ev, "context.chthonios.org/claim": cid}))
    statements.append(stmt(f"{name}-status", r(NS, CTX, "Statement", name), STATUS, CAND))

# Evidence: (name, basis, comment, quote, sourceKey, strength, cites, [(supports|refutes, claim id)])
B = "corpus-verbatim", "corpus-inferred", "heuristic-basis", "model"
EVIDENCE = [
  ("tolkien-ev-1", "heuristic-basis", "The text has Tolkien write fantasy; writing is something a person does", None, None, 0.8, "actor-person", [("supports", "s01-c01")]),
  ("tolkien-ev-2", "model", "J. R. R. Tolkien (1892-1973) was an English writer and philologist", None, None, None, None, [("supports", "s01-c01")]),
  ("tolkien-ev-3", "corpus-verbatim", "The text calls Tolkien a great fantasy writer", S1, "writers-note", None, None, [("supports", "s01-c02"), ("supports", "s01-c03")]),
  ("tolkien-ev-4", "model", "Tolkien wrote The Hobbit and The Lord of the Rings, founding works of modern fantasy", None, None, None, None, [("supports", "s01-c02")]),
  ("tolkien-ev-5", "model", "The Lord of the Rings is among the best-selling and most influential novels; Tolkien is often called the father of modern fantasy", None, None, None, None, [("supports", "s01-c03")]),
  ("le-guin-ev-1", "heuristic-basis", "The text has Le Guin write fantasy; writing is something a person does", None, None, 0.8, "actor-person", [("supports", "s01-c04")]),
  ("le-guin-ev-2", "model", "Ursula K. Le Guin (1929-2018) was an American writer", None, None, None, None, [("supports", "s01-c04")]),
  ("le-guin-ev-3", "corpus-verbatim", "The text calls Le Guin a great fantasy writer", S2, "writers-note", None, None, [("supports", "s01-c05"), ("supports", "s01-c06")]),
  ("le-guin-ev-4", "model", "Le Guin wrote the Earthsea books, a major fantasy series", None, None, None, None, [("supports", "s01-c05")]),
  ("le-guin-ev-5", "model", "Much of Le Guin's best-known work (The Left Hand of Darkness, The Dispossessed) is science fiction, not fantasy", None, None, 0.15, None, [("refutes", "s01-c05")]),
  ("le-guin-ev-6", "model", "Le Guin won several Hugo and Nebula awards and the 2014 National Book Foundation Medal for Distinguished Contribution to American Letters", None, None, None, None, [("supports", "s01-c06")]),
  ("better-ev-1", "corpus-verbatim", "The text says Le Guin is a better writer than Tolkien", S3, "writers-note", None, None, [("supports", "s01-c07")]),
  ("better-ev-2", "model", "Harold Bloom praised Le Guin's prose and called The Lord of the Rings overwritten", None, None, 0.3, None, [("supports", "s01-c07")]),
  ("better-ev-3", "model", "No critical consensus ranks Le Guin above Tolkien; literary rank between them is a matter of taste", None, None, 0.7, None, [("refutes", "s01-c07")]),
  ("better-ev-4", "model", "Le Guin herself admired Tolkien's prose (From Elfland to Poughkeepsie)", None, None, 0.4, None, [("refutes", "s01-c07")]),
  # Round 2: the evaluative-claim heuristic, one piece per judgement so web consensus can refute each on its own
  ("tolkien-judge-ev-1", "heuristic-basis", "The text calls Tolkien great without an author, source or reasons", None, None, None, "evaluative-claim", [("refutes", "s01-c03")]),
  ("le-guin-judge-ev-1", "heuristic-basis", "The text calls Le Guin great without an author, source or reasons", None, None, None, "evaluative-claim", [("refutes", "s01-c06")]),
  ("better-judge-ev-1", "heuristic-basis", "The text ranks Le Guin above Tolkien without an author, source or reasons", None, None, None, "evaluative-claim", [("refutes", "s01-c07")]),
]
# Round 3: web evidence. sourceKey is the page; no eval.quote, since only search summaries were read, not page text.
BRIT_T, BRIT_L = "https://www.britannica.com/biography/J-R-R-Tolkien", "https://www.britannica.com/biography/Ursula-K-Le-Guin"
WEB = [
  ("tolkien-web-1", "web", "Britannica: Tolkien (1892-1973) was an English writer and scholar whose fame rests on The Hobbit and The Lord of the Rings", None, BRIT_T, None, None,
     [("supports", "s01-c01"), ("supports", "s01-c02")]),
  ("tolkien-web-2", "web", "The Lord of the Rings was voted Britain's best-loved novel in the BBC Big Read (2003), by about 750,000 voters", None,
     "https://www.aljazeera.com/news/2003/12/14/lord-of-the-rings-novel-tops-uk-poll", 0.8, None, [("supports", "s01-c03"), ("refutes", "tolkien-judge-ev-1")]),
  ("tolkien-web-3", "web", "Tolkien is widely called the father of modern (high) fantasy and one of the most influential authors, though the label is disputed", None,
     "https://en.wikipedia.org/wiki/Tolkien%27s_impact_on_fantasy", 0.6, None, [("supports", "tolkien-ev-5")]),
  ("le-guin-web-1", "web", "Britannica: Le Guin (1929-2018) was an American writer best known for science fiction and fantasy, including the Earthsea series", None, BRIT_L, None, None,
     [("supports", "s01-c04"), ("supports", "s01-c05")]),
  ("le-guin-web-2", "web", "Le Guin received the National Book Foundation's 2014 Medal for Distinguished Contribution to American Letters, for her transformative impact on American literature", None,
     "https://www.nationalbook.org/?p=2568", 0.9, None, [("supports", "s01-c06"), ("refutes", "le-guin-judge-ev-1")]),
  ("le-guin-web-3", "web", "Michael Chabon called Le Guin the greatest American writer of her generation", None,
     "https://en.wikipedia.org/wiki/Ursula_K._Le_Guin", 0.5, None, [("supports", "s01-c06")]),
  ("better-web-1", "web", "Critics rejected The Lord of the Rings partly on its style; Bloom faulted its prose (a heavy King James Bible influence). The word overwritten was not confirmed", None,
     "https://en.wikipedia.org/wiki/Tolkien%27s_style", 0.5, None, [("supports", "better-ev-2")]),
  ("better-web-2", "web", "Le Guin wrote a sympathetic account of Tolkien's prose, finding its craftsmanship consistent at every level", None,
     "https://muse.jhu.edu/article/250338", 0.8, None, [("supports", "better-ev-4")]),
  ("better-web-3", "web", "In The Child and the Shadow (1975) Le Guin held The Lord of the Rings up as the real thing other fantasy is measured against", None,
     "https://blog.ayjay.org/beyond-daylight-ethics", 0.6, None, [("supports", "better-ev-4")]),
  ("better-web-4", "web", "A scholarly review reports one critic, citing Nicholls, arguing Le Guin was a better fantasy writer than Tolkien (read in rough translation)", None,
     "https://dlib.si/stream/URN:NBN:SI:DOC-4817E5R4/bda6e943-64a2-4bb2-be52-13c67d1df0e5/PDF", 0.4, None, [("supports", "s01-c07")]),
]
SUP, REF = r("eval", OWL, "ObjectProperty", "supports"), r("eval", OWL, "ObjectProperty", "refutes")
evidence, links = [], []
for name, basis, comment, quote, src, strength, cites, targets in EVIDENCE + WEB:
    e = {"basedOn": r("eval", EV, "Basis", basis)}
    if quote: e["quote"] = quote
    if src: e["sourceKey"] = src
    if strength is not None: e["strength"] = strength
    if cites: e["cites"] = r("eval", EV, "Heuristic", cites)
    evidence.append(doc(EV, "Evidence", name, {"rdfs": {"comment": lit(comment)}, "eval": e}))
    for kind, cid in targets:
        target = r(NS, CTX, "Statement", st[cid]) if cid in st else r(NS, EV, "Evidence", cid)  # a claim, or evidence (a chain)
        links.append(stmt(f"{name}-{kind}-{target['name']}", r(NS, EV, "Evidence", name), SUP if kind == "supports" else REF, target))

claims = {"segment": "s01", "graph": G, "claims": [
    {"id": c[0], "text": c[1], "evidence": c[2], "modality": "asserted", "shape": "type" if c[4] is TYPE else "relation",
     "entities": [c[3]] + (["tolkien"] if c[4] is BETTER else []), "status": "draft", "statements": [c[6]],
     **({"note": "value judgement, assessed by eval rather than asserted as fact"} if c[7] == "opinion" else {}),
     **({"note": "Ursula Leguin taken as Ursula Le Guin; tan read as than"} if c[0] == "s01-c07" else {})} for c in CLAIMS]}
claims["claims"][6]["note"] = "value judgement, assessed by eval; Ursula Leguin taken as Ursula Le Guin, tan read as than"

def dump(path, docs): open(path, "w").write(yaml.safe_dump_all(docs, sort_keys=False, allow_unicode=True))
dump("resources.yaml", resources); dump("statements.yaml", statements); dump("evidence.yaml", evidence + links)
open("claims/s01.yaml", "w").write(yaml.safe_dump(claims, sort_keys=False, allow_unicode=True))
print(len(resources), "resources,", len(statements), "statements,", len(evidence), "evidence,", len(links), "links")

"""Generates the hunter-s-thompson corpus (eval mode): resources, Statements and evidence, types and relations
in separate files so types can be scored first."""
import yaml

NS = "hunter-s-thompson"
CTX, EV, OWL, RDF, PROV, BIBO, SKOS = ("context.chthonios.org/v1", "eval.chthonios.org/v1", "owl.chthonios.org/v1",
                                       "rdf.chthonios.org/v1", "prov.chthonios.org/v1", "bibo.chthonios.org/v1", "skos.chthonios.org/v1")
def r(ns, api, kind, name): return {"namespace": ns, "apiVersion": api, "kind": kind, "name": name}
def lit(v): return {"value": v, "language": "en"}
def year(y): return {"value": y, "datatype": "xsd:gYear"}

# Terms (copied from terms get)
TYPE = r("rdf", RDF, "Property", "type")
STATUS, CAND = r("context", OWL, "ObjectProperty", "status"), r("context", SKOS, "Concept", "candidate")
PERSON, CONCEPT = r("foaf", OWL, "Class", "Person"), r("skos", OWL, "Class", "Concept")
BOOK, ARTICLE = r("bibo", OWL, "Class", "Book"), r("bibo", OWL, "Class", "Article")
CREATOR, ISSUED, PARTOF = r("dcterms", RDF, "Property", "creator"), r("dcterms", RDF, "Property", "issued"), r("dcterms", RDF, "Property", "isPartOf")
BROADER, DEFINITION = r("skos", OWL, "ObjectProperty", "broader"), r("skos", OWL, "AnnotationProperty", "definition")
WRITER, JOURNALIST, CELEBRITY, MAGAZINE = (r(NS, OWL, "Class", n) for n in ("Writer", "Journalist", "Celebrity", "Magazine"))
PIONEER = r(NS, OWL, "ObjectProperty", "pioneerOf")
THING = lambda n: r(NS, OWL, "Thing", n)
GRAPH = {g: r(NS, PROV, "Entity", g) for g in ("g-identity", "g-works", "g-gonzo")}
SRC = {"s01": "wikipedia", "s02": "simple-wikipedia", "s03": "wikiquote"}
URL = {"wikipedia": "https://en.wikipedia.org/wiki/Hunter_S._Thompson", "simple-wikipedia": "https://simple.wikipedia.org/wiki/Hunter_S._Thompson",
       "wikiquote": "https://en.wikiquote.org/wiki/Hunter_S._Thompson"}
TITLE = {"wikipedia": "Wikipedia introduction", "simple-wikipedia": "Simple English Wikipedia introduction", "wikiquote": "Wikiquote introduction"}

def doc(api, kind, name, spec, ns=NS): return {"apiVersion": api, "kind": kind, "metadata": {"name": name, "namespace": ns}, "spec": spec}
def cls(name, label, comment, sup): return doc(OWL, "Class", name, {"rdfs": {"label": lit(label), "comment": lit(comment), "subClassOf": [sup]}})

ENTITIES = {"thompson": "Hunter S. Thompson", "hells-angels": "Hell's Angels", "kentucky-derby-article": "The Kentucky Derby Is Decadent and Depraved",
            "scanlans-monthly": "Scanlan's Monthly", "gonzo": "Gonzo journalism", "new-journalism": "New Journalism"}

resources = [{"apiVersion": "iac.chthonios.org/v1", "kind": "Namespace", "metadata": {"name": NS}},
    doc(BIBO, "Document", "summaries", {"dcterms": {"title": lit("Three summaries of Hunter S. Thompson"), "format": "text/markdown",
        "rights": lit("CC BY-SA 4.0; the authors are the articles' contributors")},
        "bibo": {"uri": {"value": f"/iac/documents/{NS}/summaries.md", "datatype": "xsd:anyURI"}}})]
for seg, src in SRC.items():
    resources.append(doc(BIBO, "DocumentPart", f"summaries-{seg}", {"dcterms": {"title": lit(TITLE[src]), "source": URL[src],
        "isPartOf": r(NS, BIBO, "Document", "summaries")}, "bibo": {"section": seg}}))
for g, title, segs in (("g-identity", "What kind of person Thompson was", ["s01", "s02", "s03"]),
                       ("g-works", "Thompson's works and where they appeared", ["s01"]),
                       ("g-gonzo", "Gonzo and New Journalism", ["s01", "s02", "s03"])):
    resources.append(doc(PROV, "Entity", g, {"dcterms": {"title": lit(title), "source": [r(NS, BIBO, "DocumentPart", f"summaries-{s}") for s in segs]}}))
resources += [
    cls("Writer", "writer", "A person who writes for publication.", PERSON),
    cls("Journalist", "journalist", "A writer who reports or comments for newspapers, magazines or other news media.", WRITER),
    cls("Celebrity", "celebrity", "A person widely known to the public, for whatever reason.", PERSON),
    cls("Magazine", "magazine", "A periodical publication of articles.", r("bibo", OWL, "Class", "Collection")),
    doc(OWL, "ObjectProperty", "pioneerOf", {"rdfs": {"label": lit("pioneer of"),
        "comment": lit("The subject is regarded as one of the first to practise the object, a style or movement. A judgement."),
        "domain": "foaf:Person", "range": "skos:Concept"}})]
resources += [doc(OWL, "Thing", n, {"rdfs": {"label": lit(l)}}) for n, l in ENTITIES.items()]

# Statements: (claim id, subject, predicate, object, graph, evidence quote). Names follow the skill's convention.
def sname(s, p, o):
    pn = f"{p['namespace']}-{p['name']}"
    if isinstance(o, dict) and "kind" in o:
        on = o["name"] if o["namespace"] == NS else f"{o['namespace']}-{o['name']}"
        return f"{s}-{pn}-{on}"
    return f"{s}-{pn}"

TYPES = [
    ("s01-c01", "thompson", TYPE, PERSON, "g-identity", "Hunter Stockton Thompson (July 18, 1937 – February 20, 2005) was an American journalist and author"),
    ("s01-c01", "thompson", TYPE, JOURNALIST, "g-identity", "was an American journalist and author"),
    ("s01-c02", "thompson", TYPE, WRITER, "g-identity", "was an American journalist and author"),
    ("s01-c07", "thompson", TYPE, CELEBRITY, "g-identity", "further raised his profile as a countercultural figure"),
    ("s01-c04", "hells-angels", TYPE, BOOK, "g-works", "the book Hell's Angels (1967)"),
    ("s01-c06", "kentucky-derby-article", TYPE, ARTICLE, "g-works", "he wrote an unconventional article titled \"The Kentucky Derby Is Decadent and Depraved\""),
    ("s01-c06", "scanlans-monthly", TYPE, MAGAZINE, "g-works", "for Scanlan's Monthly"),
    ("s01-c08", "gonzo", TYPE, CONCEPT, "g-gonzo", "the subgenre of New Journalism that he called \"Gonzo\""),
    ("s01-c03", "new-journalism", TYPE, CONCEPT, "g-gonzo", "a pioneer of New Journalism"),
]
RELATIONS = [
    ("s01-c03", "thompson", PIONEER, THING("new-journalism"), "g-gonzo", "regarded as a pioneer of New Journalism"),
    ("s01-c04", "hells-angels", CREATOR, THING("thompson"), "g-works", "He rose to prominence with the book Hell's Angels (1967), for which he lived a year among the Hells Angels motorcycle club to write a first-hand account"),
    ("s01-c04", "hells-angels", ISSUED, year("1967"), "g-works", "the book Hell's Angels (1967)"),
    ("s01-c06", "kentucky-derby-article", CREATOR, THING("thompson"), "g-works", "he wrote an unconventional article titled \"The Kentucky Derby Is Decadent and Depraved\""),
    ("s01-c06", "kentucky-derby-article", ISSUED, year("1970"), "g-works", "In 1970, he wrote an unconventional article"),
    ("s01-c06", "kentucky-derby-article", PARTOF, THING("scanlans-monthly"), "g-works", "\"The Kentucky Derby Is Decadent and Depraved\" for Scanlan's Monthly"),
    ("s01-c08", "gonzo", CREATOR, THING("thompson"), "g-gonzo", "the subgenre of New Journalism that he called \"Gonzo\""),
    ("s01-c08", "gonzo", BROADER, THING("new-journalism"), "g-gonzo", "the subgenre of New Journalism that he called \"Gonzo\""),
    ("s01-c09", "gonzo", DEFINITION, lit("a style in which the writer becomes central to, and a participant in, the narrative"), "g-gonzo",
     "a style in which the writer becomes central to, and a participant in, the narrative"),
]
NAME = {}
def statements_of(rows):
    out = []
    for cid, s, p, o, g, quote in rows:
        n = sname(s, p, o); NAME[(s, p["name"], o["name"] if isinstance(o, dict) and "name" in o else o["value"])] = n
        st = {"apiVersion": CTX, "kind": "Statement", "metadata": {"name": n, "namespace": NS, "annotations": {
            "context.chthonios.org/evidence": quote, "context.chthonios.org/claim": cid}},
            "spec": {"subject": THING(s), "predicate": p, "object": o, "context": GRAPH[g]}}
        out += [st, {"apiVersion": CTX, "kind": "Statement", "metadata": {"name": f"{n}-status", "namespace": NS},
                     "spec": {"subject": r(NS, CTX, "Statement", n), "predicate": STATUS, "object": CAND, "context": GRAPH[g]}}]
    return out
st_types, st_rel = statements_of(TYPES), statements_of(RELATIONS)
GRAPH_OF = {d["metadata"]["name"]: d["spec"]["context"] for d in st_types + st_rel}
T = lambda s, p, o: NAME[(s, p, o)]   # statement name by subject, predicate name, object name

# Evidence: (name, basis, comment, quote, sourceKey, strength, cites, [(supports|refutes, statement name or evidence name)])
def ev_types():
    person, journ, writer, celeb = T("thompson", "type", "Person"), T("thompson", "type", "Journalist"), T("thompson", "type", "Writer"), T("thompson", "type", "Celebrity")
    return [
        ("hst-ev-1", "heuristic-basis", "The text has Thompson write, report and live among a motorcycle club: things a person does", None, None, 0.8, "actor-person", [("supports", person)]),
        ("hst-ev-2", "corpus-verbatim", "Wikipedia calls Thompson an American journalist and author", "was an American journalist and author, regarded", "wikipedia", None, None,
         [("supports", journ), ("supports", writer)]),
        ("hst-ev-3", "corpus-verbatim", "Simple English Wikipedia calls Thompson an American writer", "was an American writer.", "simple-wikipedia", None, None, [("supports", writer)]),
        ("hst-ev-4", "corpus-verbatim", "Wikiquote calls Thompson an American journalist and author", "was an American journalist and author famous", "wikiquote", None, None,
         [("supports", journ), ("supports", writer)]),
        ("hst-ev-5", "model", "Thompson reported for Scanlan's Monthly, Rolling Stone and the San Francisco Examiner, and wrote books", None, None, None, None,
         [("supports", journ), ("supports", writer)]),
        ("hst-ev-6", "corpus-inferred", "Wikipedia says the Kentucky Derby article raised his public profile as a countercultural figure", "further raised his profile as a countercultural figure",
         "wikipedia", 0.7, None, [("supports", celeb)]),
        ("hst-ev-7", "corpus-inferred", "Wikipedia says he rose to prominence with Hell's Angels", "He rose to prominence with the book Hell's Angels", "wikipedia", 0.5, None, [("supports", celeb)]),
        ("hst-ev-8", "corpus-verbatim", "Wikiquote calls him famous, for his writing style", "famous for his flamboyant writing style", "wikiquote", 0.8, None, [("supports", celeb)]),
        ("hst-ev-9", "model", "His persona was public beyond his writing: caricatured as Uncle Duke in Doonesbury and played on film by Bill Murray and Johnny Depp", None, None, 0.8, None,
         [("supports", celeb)]),
        ("hst-ev-10", "corpus-inferred", "No summary calls him a celebrity; each leads with writer or journalist, and his fame is for his writing", None, "summaries", 0.4, None,
         [("refutes", celeb)]),
        ("works-ev-1", "corpus-verbatim", "Wikipedia calls Hell's Angels a book", "the book Hell's Angels (1967)", "wikipedia", None, None, [("supports", T("hells-angels", "type", "Book"))]),
        ("works-ev-2", "corpus-verbatim", "Wikipedia calls The Kentucky Derby Is Decadent and Depraved an article", "he wrote an unconventional article titled", "wikipedia", None, None,
         [("supports", T("kentucky-derby-article", "type", "Article"))]),
        ("works-ev-3", "corpus-inferred", "The article was written for Scanlan's Monthly, so it is a periodical", "for Scanlan's Monthly", "wikipedia", 0.8, None,
         [("supports", T("scanlans-monthly", "type", "Magazine"))]),
        ("works-ev-4", "model", "Scanlan's Monthly was an American magazine published in 1970 and 1971", None, None, None, None, [("supports", T("scanlans-monthly", "type", "Magazine"))]),
        ("gonzo-ev-1", "corpus-inferred", "Wikipedia calls Gonzo a subgenre and a style: a kind of writing, a concept", "the subgenre of New Journalism that he called \"Gonzo\", a style",
         "wikipedia", None, None, [("supports", T("gonzo", "type", "Concept"))]),
        ("gonzo-ev-2", "corpus-inferred", "Simple English Wikipedia calls Gonzo journalism a style of writing", "a unique style of writing which he called Gonzo journalism", "simple-wikipedia", None, None,
         [("supports", T("gonzo", "type", "Concept"))]),
        ("gonzo-ev-3", "corpus-inferred", "Wikipedia treats New Journalism as a movement with pioneers and subgenres", "a pioneer of New Journalism", "wikipedia", None, None,
         [("supports", T("new-journalism", "type", "Concept"))]),
        # Escalation, review 1: the ontologist answered "prefer 1: Writer"
        ("hst-ev-11", "human", "The ontologist prefers Writer for Thompson (review 1: prefer 1: Writer)", None, "review-1", None, None, [("supports", writer)]),
        ("hst-ev-12", "human", "The ontologist prefers Writer over Celebrity for Thompson (review 1: prefer 1: Writer)", None, "review-1", None, None, [("refutes", celeb)]),
        # Round 1, targeted pass for the insufficient types
        ("gonzo-ev-4", "corpus-inferred", "Wikiquote calls Gonzo Journalism a writing style", "his flamboyant writing style, known as Gonzo Journalism", "wikiquote", None, None,
         [("supports", T("gonzo", "type", "Concept"))]),
        ("gonzo-ev-5", "model", "Gonzo journalism is a style of journalism, not a thing or an organisation", None, None, None, None, [("supports", T("gonzo", "type", "Concept"))]),
        ("gonzo-ev-6", "model", "New Journalism is a style of 1960s and 1970s journalism that used literary techniques", None, None, None, None,
         [("supports", T("new-journalism", "type", "Concept"))]),
    ]

def ev_relations():
    return [
        ("rel-ev-1", "corpus-verbatim", "Wikipedia says Thompson is regarded as a pioneer of New Journalism", "regarded as a pioneer of New Journalism", "wikipedia", None, None,
         [("supports", T("thompson", "pioneerOf", "new-journalism"))]),
        ("rel-ev-2", "model", "Tom Wolfe's anthology The New Journalism (1973) included Thompson", None, None, 0.6, None, [("supports", T("thompson", "pioneerOf", "new-journalism"))]),
        ("rel-ev-3", "heuristic-basis", "\"Regarded as\" names no one who regards him so", None, None, 0.5, "evaluative-claim", [("refutes", T("thompson", "pioneerOf", "new-journalism"))]),
        ("rel-ev-4", "corpus-inferred", "Wikipedia says he lived among the Hells Angels to write the book's account", "for which he lived a year among the Hells Angels motorcycle club to write a first-hand account",
         "wikipedia", None, None, [("supports", T("hells-angels", "creator", "thompson"))]),
        ("rel-ev-5", "model", "Hell's Angels: The Strange and Terrible Saga of the Outlaw Motorcycle Gangs is by Hunter S. Thompson", None, None, None, None,
         [("supports", T("hells-angels", "creator", "thompson")), ("supports", T("hells-angels", "issued", "1967"))]),
        ("rel-ev-6", "corpus-verbatim", "Wikipedia dates Hell's Angels 1967", "Hell's Angels (1967)", "wikipedia", None, None, [("supports", T("hells-angels", "issued", "1967"))]),
        ("rel-ev-7", "corpus-verbatim", "Wikipedia says he wrote the Kentucky Derby article", "he wrote an unconventional article titled", "wikipedia", None, None,
         [("supports", T("kentucky-derby-article", "creator", "thompson"))]),
        ("rel-ev-8", "corpus-inferred", "Wikipedia says he wrote it in 1970; written, so probably published, that year", "In 1970, he wrote an unconventional article", "wikipedia", 0.8, None,
         [("supports", T("kentucky-derby-article", "issued", "1970"))]),
        ("rel-ev-9", "model", "The article appeared in Scanlan's Monthly in June 1970", None, None, None, None,
         [("supports", T("kentucky-derby-article", "issued", "1970")), ("supports", T("kentucky-derby-article", "isPartOf", "scanlans-monthly"))]),
        ("rel-ev-10", "corpus-verbatim", "Wikipedia says the article was for Scanlan's Monthly", "Depraved\" for Scanlan's Monthly", "wikipedia", 0.9, None,
         [("supports", T("kentucky-derby-article", "isPartOf", "scanlans-monthly"))]),
        ("rel-ev-11", "corpus-verbatim", "Wikipedia says Thompson established Gonzo and named it", "establish the subgenre of New Journalism that he called \"Gonzo\"", "wikipedia", None, None,
         [("supports", T("gonzo", "creator", "thompson")), ("supports", T("gonzo", "broader", "new-journalism"))]),
        ("rel-ev-12", "corpus-verbatim", "Simple English Wikipedia says Gonzo journalism was his style and his name for it", "a unique style of writing which he called Gonzo journalism",
         "simple-wikipedia", None, None, [("supports", T("gonzo", "creator", "thompson"))]),
        ("rel-ev-13", "corpus-verbatim", "Wikiquote calls Gonzo Journalism his writing style", "his flamboyant writing style, known as Gonzo Journalism", "wikiquote", None, None,
         [("supports", T("gonzo", "creator", "thompson"))]),
        ("rel-ev-14", "corpus-verbatim", "Wikipedia defines Gonzo", "a style in which the writer becomes central to, and a participant in, the narrative", "wikipedia", None, None,
         [("supports", T("gonzo", "definition", "a style in which the writer becomes central to, and a participant in, the narrative"))]),
        ("rel-ev-15", "corpus-inferred", "Simple English Wikipedia's definition agrees: the writer writes about himself within the events",
         "where the writer writes about himself trying to write about what was happening around him", "simple-wikipedia", 0.8, None,
         [("supports", T("gonzo", "definition", "a style in which the writer becomes central to, and a participant in, the narrative"))]),
        ("rel-ev-16", "corpus-inferred", "Wikiquote's definition agrees: it blurs writer and subject", "which blurred the distinctions between writer and subject", "wikiquote", 0.7, None,
         [("supports", T("gonzo", "definition", "a style in which the writer becomes central to, and a participant in, the narrative"))]),
        ("rel-ev-17", "model", "Gonzo journalism is generally described as a subgenre or offshoot of New Journalism", None, None, None, None,
         [("supports", T("gonzo", "broader", "new-journalism"))]),
    ]

# Web pass (access: open). Quotes copied from the fetched pages; each page is its own source.
W = {"wp-book": "https://en.wikipedia.org/wiki/Hell%27s_Angels_(book)", "wp-derby": "https://en.wikipedia.org/wiki/The_Kentucky_Derby_Is_Decadent_and_Depraved",
     "wp-scanlans": "https://en.wikipedia.org/wiki/Scanlan%27s_Monthly", "wp-nj": "https://en.wikipedia.org/wiki/New_Journalism",
     "kirkus": "https://www.kirkusreviews.com/book-reviews/hunter-s-thompson/hells-angels/",
     "nieman": "https://niemanstoryboard.org/2013/11/12/whys-this-so-good-no-87-hunter-s-thompson-and-the-kentucky-derby/",
     "ct": "https://contemporarythinkers.org/tom-wolfe/book/new-journalism/"}
def ev_web():
    ha_by, ha_date = T("hells-angels", "creator", "thompson"), T("hells-angels", "issued", "1967")
    kd_by, kd_date, kd_in = T("kentucky-derby-article", "creator", "thompson"), T("kentucky-derby-article", "issued", "1970"), T("kentucky-derby-article", "isPartOf", "scanlans-monthly")
    pioneer = T("thompson", "pioneerOf", "new-journalism")
    return [
        ("web-ev-1", "web", "Wikipedia's article on the book: written by Thompson, published in 1966 by Random House",
         "is a book written by Hunter S. Thompson, published in 1966 by Random House", W["wp-book"], None, None, [("supports", ha_by), ("refutes", ha_date)]),
        ("web-ev-2", "web", "Kirkus Reviews lists Hell's Angels by Hunter S. Thompson, released February 17, 1966",
         "by Hunter S. Thompson ‧ RELEASE DATE: Feb. 17, 1966", W["kirkus"], 0.9, None, [("supports", ha_by), ("refutes", ha_date)]),
        ("web-ev-3", "web", "Wikipedia's article on the piece: a sports article by Thompson that first appeared in Scanlan's Monthly in June 1970",
         "is a sports article written by journalist Hunter S. Thompson on the 1970 Kentucky Derby, which first appeared in Scanlan's Monthly in June of that year",
         W["wp-derby"], None, None, [("supports", kd_by), ("supports", kd_date), ("supports", kd_in), ("supports", T("kentucky-derby-article", "type", "Article"))]),
        ("web-ev-4", "web", "Nieman Storyboard: the piece first appeared in the fourth issue of Scanlan's Monthly, in June 1970",
         "Thompson’s piece originally appeared in the fourth issue of Scanlan’s Monthly", W["nieman"], None, None, [("supports", kd_by), ("supports", kd_date), ("supports", kd_in)]),
        ("web-ev-5", "web", "Wikipedia: Scanlan's Monthly was a monthly publication, a magazine of eight issues (1970-71)",
         "Scanlan's Monthly was a New York, New York and St. Jean, Quebec monthly publication that ran from March 1970 to January 1971", W["wp-scanlans"], None, None,
         [("supports", T("scanlans-monthly", "type", "Magazine")), ("supports", "works-ev-4")]),
        ("web-ev-6", "web", "Wikipedia: New Journalism is a style of news writing and journalism developed in the 1960s and 1970s",
         "New Journalism is a style of news writing and journalism which was developed in the 1960s and 1970s", W["wp-nj"], None, None,
         [("supports", T("new-journalism", "type", "Concept")), ("supports", "gonzo-ev-6")]),
        ("web-ev-7", "web", "Wikipedia: Tom Wolfe's 1973 collection The New Journalism, which popularised the term, included works by Thompson",
         "which included works by Hunter S. Thompson, Norman Mailer, Joan Didion, Terry Southern and others", W["wp-nj"], 0.7, None,
         [("supports", "rel-ev-2"), ("refutes", "rel-ev-3")]),
        ("web-ev-8", "web", "Contemporary Thinkers: Wolfe's anthology presents Thompson among his generation's journalistic talent",
         "Tom Wolfe introduces and exults in his generation’s journalistic talent", W["ct"], 0.5, None, [("supports", pioneer), ("refutes", "rel-ev-3")]),
    ]

SUP, REF = r("eval", OWL, "ObjectProperty", "supports"), r("eval", OWL, "ObjectProperty", "refutes")
def evidence_docs(rows):
    evs, links = [], []
    for name, basis, comment, quote, src, strength, cites, targets in rows:
        e = {"basedOn": r("eval", EV, "Basis", basis)}
        if quote: e["quote"] = quote
        if src: e["sourceKey"] = src
        if strength is not None: e["strength"] = strength
        if cites: e["cites"] = r("eval", EV, "Heuristic", cites)
        evs.append(doc(EV, "Evidence", name, {"rdfs": {"comment": lit(comment)}, "eval": e}))
        for kind, target in targets:
            if target in GRAPH_OF:
                obj, g = r(NS, CTX, "Statement", target), GRAPH_OF[target]
            else:   # a chain: evidence about evidence, in the graph of a Statement that evidence bears on
                obj = r(NS, EV, "Evidence", target)
                g = next(GRAPH_OF[t] for n, *_, ts in ev_types() + ev_relations() if n == target for _, t in ts if t in GRAPH_OF)
            links.append({"apiVersion": CTX, "kind": "Statement", "metadata": {"name": f"{name}-{kind}-{target}", "namespace": NS},
                          "spec": {"subject": r(NS, EV, "Evidence", name), "predicate": SUP if kind == "supports" else REF, "object": obj, "context": g}})
    return evs + links

# Claims: every sentence accounted for
def claim(cid, text, evidence, statements, shape="type", status="draft", note=None, modality="asserted"):
    c = {"id": cid, "text": text, "evidence": evidence, "modality": modality, "shape": shape, "status": status, "statements": statements}
    if note: c["note"] = note
    return c
by_claim = {}
for cid, s, p, o, g, q in TYPES + RELATIONS:
    by_claim.setdefault(cid, []).append(sname(s, p, o))
corrob = "corroborates {}; recorded as corpus evidence ({}) on its Statements, not as a second Statement"
CLAIMS = {
  "s01": ("g-identity", [
    claim("s01-c01", "Thompson was an American journalist", "was an American journalist and author", by_claim["s01-c01"]),
    claim("s01-c02", "Thompson was an author (a writer)", "was an American journalist and author", by_claim["s01-c02"]),
    claim("s01-c03", "Thompson is regarded as a pioneer of New Journalism", "regarded as a pioneer of New Journalism", by_claim["s01-c03"], "relation",
          note="a judgement; \"along with Gay Talese, ...\" names other pioneers, out of scope", modality="attributed"),
    claim("s01-c04", "Hell's Angels (1967) is a book by Thompson, which brought him prominence", "He rose to prominence with the book Hell's Angels (1967)", by_claim["s01-c04"], "relation"),
    claim("s01-c05", "He lived a year among the Hells Angels to write it", "for which he lived a year among the Hells Angels motorcycle club", [], status="skipped",
          note="out of scope (how the book was researched); used as evidence of authorship"),
    claim("s01-c06", "In 1970 he wrote the article The Kentucky Derby Is Decadent and Depraved for Scanlan's Monthly", "In 1970, he wrote an unconventional article titled", by_claim["s01-c06"], "relation"),
    claim("s01-c07", "The article raised his profile as a countercultural figure", "further raised his profile as a countercultural figure", by_claim["s01-c07"],
          note="a public, countercultural figure read as a candidate Celebrity type (inference)"),
    claim("s01-c08", "He established Gonzo, a subgenre of New Journalism, and named it", "establish the subgenre of New Journalism that he called \"Gonzo\"", by_claim["s01-c08"], "relation"),
    claim("s01-c09", "Gonzo is a style in which the writer becomes central to, and a participant in, the narrative",
          "a style in which the writer becomes central to, and a participant in, the narrative", by_claim["s01-c09"], "definition", modality="definition"),
  ]),
  "s02": ("g-identity", [
    claim("s02-c01", "Thompson was an American writer", "was an American writer.", [], status="merged", note=corrob.format("s01-c02", "hst-ev-3")),
    claim("s02-c02", "He was known for a style of writing he called Gonzo journalism", "a unique style of writing which he called Gonzo journalism", [], status="merged",
          note=corrob.format("s01-c08", "rel-ev-12, gonzo-ev-2")),
    claim("s02-c03", "In Gonzo the writer writes about himself trying to write about events", "where the writer writes about himself trying to write about what was happening around him",
          [], status="merged", note=corrob.format("s01-c09", "rel-ev-15")),
    claim("s02-c04", "Born and raised in Louisville; lived on a ranch in Colorado", "He was born and raised in Louisville, Kentucky", [], status="skipped", note="out of scope (Phase 0)"),
    claim("s02-c05", "The manner of his death", "He committed suicide in Woody Creek, Colorado", [], status="skipped", note="out of scope (Phase 0)"),
    claim("s02-c06", "His main topic was the health of the American Dream", "His main topic was the health of the American Dream", [], status="deferred",
          note="a topic claim; deferred to a later round (dcterms:subject of his works)"),
  ]),
  "s03": ("g-identity", [
    claim("s03-c01", "Thompson was an American journalist and author", "was an American journalist and author famous", [], status="merged", note=corrob.format("s01-c01, s01-c02", "hst-ev-4")),
    claim("s03-c02", "He was famous for his flamboyant writing style", "famous for his flamboyant writing style", [], status="merged", note=corrob.format("s01-c07", "hst-ev-8")),
    claim("s03-c03", "His style, Gonzo Journalism, blurred writer and subject, fiction and non-fiction", "known as Gonzo Journalism, which blurred the distinctions between writer and subject",
          [], status="merged", note=corrob.format("s01-c08, s01-c09", "rel-ev-13, rel-ev-16")),
    claim("s03-c04", "His death", "Thompson died at his home in Woody Creek, Colorado", [], status="skipped", note="out of scope (Phase 0)"),
  ]),
}

class NoAlias(yaml.SafeDumper):
    def ignore_aliases(self, data): return True
def dump(path, docs): open(path, "w").write(yaml.dump_all(docs, Dumper=NoAlias, sort_keys=False, allow_unicode=True))
dump("resources.yaml", resources)
dump("statements-types.yaml", st_types); dump("statements-relations.yaml", st_rel)
dump("evidence-types.yaml", evidence_docs(ev_types())); dump("evidence-relations.yaml", evidence_docs(ev_relations()))
dump("evidence-web.yaml", evidence_docs(ev_web()))
for seg, (g, cs) in CLAIMS.items():
    open(f"claims/{seg}.yaml", "w").write(yaml.dump({"segment": seg, "graph": g, "claims": cs}, Dumper=NoAlias, sort_keys=False, allow_unicode=True))
open("entities.yaml", "w").write(yaml.dump([{"name": n, "kind": {"apiVersion": OWL, "kind": "Thing"}, "label": l, "existing": None} for n, l in ENTITIES.items()],
                                         Dumper=NoAlias, sort_keys=False, allow_unicode=True))
print(len(resources), "resources,", len(st_types) // 2, "types,", len(st_rel) // 2, "relations,", len(ev_types()), "+", len(ev_relations()), "evidence")

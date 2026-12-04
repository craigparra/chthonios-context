# hunter-s-thompson: eval rounds 1 and 2

Corpus: the introductions of three Wikimedia articles (Wikipedia, Simple English Wikipedia, Wikiquote), quoted exactly, CC BY-SA 4.0 (`source/summaries.md`). Each summary is one source (`sourceKey` wikipedia, simple-wikipedia, wikiquote). They are sister projects, so not fully independent. Mode eval, method `default 1.2.0`. Evidence bases: corpus, heuristic and model; no further web search.

## Claims

19 claims across three segments:
- **8 modelled** (all from Wikipedia, s01), into 9 types and 9 relations.
- **6 merged** as corroboration. The Simple English and Wikiquote summaries mostly restate Wikipedia, so they're recorded as corpus evidence from their own source on the same Statements, not as duplicate Statements.
- **4 skipped** as out of scope: birthplace, residence, his death, how Hell's Angels was researched.
- **1 deferred:** "His main topic was the health of the American Dream".

New terms in the namespace:
- `Writer` ⊑ foaf:Person, and `Journalist` ⊑ `Writer`.
- `Celebrity` ⊑ foaf:Person.
- `Magazine` ⊑ bibo:Collection, because bibo:Periodical isn't in the loaded subset.
- `pioneerOf`, foaf:Person → skos:Concept, a judgement.

Reuse: `/similar` offered 7 `pattern` candidates for Thompson's Person type, from Alice and the writers corpus (the `actor-person` heuristic and corpus evidence about other people). None bears on Thompson, and actor-person is cited directly, so none was reused.

## Round 1: kinds

| Type | Score | Gate | Evidence |
|---|---|---|---|
| Thompson a Person | 0.999 | ✅ | actor-person, plus entailed from Writer |
| Thompson a Writer | 0.999 | ✅ | all three summaries ("journalist and author", "writer"), model |
| Thompson a Journalist | 0.994 | ✅ | Wikipedia, Wikiquote, model |
| Thompson a Celebrity | 0.676 | · then ⚠ | see the escalation |
| Hell's Angels a bibo:Book | 0.900 | ✅ | "the book Hell's Angels (1967)" |
| The Kentucky Derby... a bibo:Article | 0.900 | ✅ | "an unconventional article titled" |
| Gonzo a skos:Concept | 0.84 → 0.962 | · → ✅ | targeted pass: Wikiquote "writing style", model |
| New Journalism a skos:Concept | 0.60 → 0.760 | · | Wikipedia only, plus model; nothing more in the corpus |
| Scanlan's Monthly a Magazine | 0.688 | · | "for Scanlan's Monthly" (inferred), model |

## Round 2: relations

| Statement | Score | Gate | Sources |
|---|---|---|---|
| Gonzo dcterms:creator Thompson | 0.999 | ✅ | all three summaries |
| Gonzo skos:definition "a style in which the writer becomes central to..." | 0.970 | ✅ | Wikipedia verbatim; Simple English and Wikiquote agree |
| Gonzo skos:broader New Journalism | 0.940 | ✅ | Wikipedia, model |
| Hell's Angels dcterms:issued 1967 | 0.940 | ✅ | Wikipedia, model |
| The Kentucky Derby... dcterms:creator Thompson | 0.900 | ✅ | "he wrote an unconventional article" |
| The Kentucky Derby... dcterms:isPartOf Scanlan's Monthly | 0.886 | ✅ | Wikipedia, model |
| Hell's Angels dcterms:creator Thompson | 0.760 | · | inferred: he "lived a year among the Hells Angels ... to write" it; no summary says outright that he wrote it |
| Thompson pioneerOf New Journalism | 0.693 | · | "regarded as" names no one; evaluative-claim at 0.5 |
| The Kentucky Derby... dcterms:issued 1970 | 0.688 | · | the text says written in 1970, not published |

## Findings

1. **Cross-source corroboration works.** Three summaries agreeing put Writer, Journalist, Gonzo's creator and its definition at 0.97–0.999. Each single-source claim stays at 0.90 or below.
2. **The insufficient Statements are honest gaps in the corpus, not errors.** No summary says outright that Thompson wrote Hell's Angels, or when the Derby article was published. A web pass would settle both.
3. **Writer or celebrity: the sources frame him as a writer.** All three lead with writer or journalist, and the only fame they mention is fame for his writing. Celebrity reaches 0.68 and is escalated because four Statements depend on Thompson.

## Escalation, review 1

| # | Statement | Score | Answer (verbatim) |
|---|---|---|---|
| 1 | `thompson rdf:type hunter-s-thompson:Celebrity` | 0.676 | "prefer 1: Writer" |

Recorded as `human` evidence, `sourceKey: review-1`:
- `hst-ev-11` supports Thompson a Writer.
- `hst-ev-12` refutes Thompson a Celebrity.

Rescored:

| Type | Before | After |
|---|---|---|
| Thompson a Writer | 0.999 ✅ | 1.000 ✅ |
| Thompson a Person (entailed from Writer) | 0.999 ✅ | 1.000 ✅ |
| Thompson a Journalist | 0.994 ✅ | 0.994 ✅ (a subclass: the answer is about Writer) |
| Thompson a Celebrity | 0.676 ⚠ | **0.034 ·** (refutation 1 − 0.76 × 0.05 = 0.96) |

No general reason was given, so no heuristic is proposed. The Celebrity Statement stays on the server, gated `insufficient`, as the record of what was considered and why it lost.

# Round 4: web pass

Under the new access rule (`access: open`), the web pass ran. 8 pieces of web evidence came from 7 pages. Each quote is copied from the fetched page as rendered, and each page is its own source:
- **Wikipedia, 4 pages:** the articles on the book, the Derby article, Scanlan's Monthly and New Journalism. These are separate pages, but the same project as the corpus.
- **Outside Wikimedia, 3 pages:** the Kirkus Reviews listing, Nieman Storyboard and Contemporary Thinkers.

| Evidence | Page | Quote | Links |
|---|---|---|---|
| web-ev-1 | Wikipedia: Hell's Angels (book) | "is a book written by Hunter S. Thompson, published in 1966 by Random House" | supports HA creator; **refutes HA issued 1967** |
| web-ev-2 | Kirkus Reviews | "by Hunter S. Thompson ‧ RELEASE DATE: Feb. 17, 1966" | supports HA creator; **refutes HA issued 1967** |
| web-ev-3 | Wikipedia: The Kentucky Derby... | "is a sports article written by journalist Hunter S. Thompson on the 1970 Kentucky Derby, which first appeared in Scanlan's Monthly in June of that year" | supports the Derby article's creator, date and magazine, and its Article type |
| web-ev-4 | Nieman Storyboard | "Thompson’s piece originally appeared in the fourth issue of Scanlan’s Monthly" | supports the Derby article's creator, date and magazine |
| web-ev-5 | Wikipedia: Scanlan's Monthly | "Scanlan's Monthly was a New York, New York and St. Jean, Quebec monthly publication that ran from March 1970 to January 1971" | supports the Magazine type, and works-ev-4 (model) |
| web-ev-6 | Wikipedia: New Journalism | "New Journalism is a style of news writing and journalism which was developed in the 1960s and 1970s" | supports the Concept type, and gonzo-ev-6 (model) |
| web-ev-7 | Wikipedia: New Journalism | "which included works by Hunter S. Thompson, Norman Mailer, Joan Didion, Terry Southern and others" | supports rel-ev-2 (model: Wolfe's anthology); **refutes rel-ev-3** (evaluative-claim) |
| web-ev-8 | Contemporary Thinkers | "Tom Wolfe introduces and exults in his generation’s journalistic talent" | supports pioneerOf; **refutes rel-ev-3** |

## Outcomes

| Statement | Before | After |
|---|---|---|
| Hell's Angels dcterms:creator Thompson | 0.760 · | **0.956 ✅** |
| The Kentucky Derby... dcterms:issued 1970 | 0.688 · | **0.950 ✅** |
| New Journalism a skos:Concept | 0.760 · | **0.904 ✅** |
| Scanlan's Monthly a Magazine | 0.688 · | **0.875 ✅** |
| Thompson pioneerOf New Journalism | 0.693 · | **0.863 ✅** |
| The Kentucky Derby... dcterms:creator Thompson | 0.900 ✅ | 0.984 ✅ |
| The Kentucky Derby... dcterms:isPartOf Scanlan's Monthly | 0.886 ✅ | 0.982 ✅ |
| The Kentucky Derby... a bibo:Article | 0.900 ✅ | 0.960 ✅ |
| **Hell's Angels dcterms:issued 1967** | 0.940 ✅ | **0.173 ·** |
| The other 9 (Thompson's types, Gonzo, Hell's Angels a Book, Celebrity) | | unchanged |

1. **All five insufficient Statements are now accepted.** Each was a gap in the corpus that independent pages filled.
2. **The web overturned an accepted Statement.** The corpus (Wikipedia's Thompson article) dates Hell's Angels 1967. The book's own Wikipedia article and Kirkus Reviews say Random House published it in 1966 (Kirkus: 17 February 1966). The search also found a 1967 London Penguin edition, so "1967" is probably that edition's date, not the first publication. A Statement accepted on the corpus alone (0.94) fell to 0.17 once independent sources were checked. This is the case for running the web pass by default.
3. **The pioneer judgement passed on consensus.** Wolfe's 1973 anthology, which named the movement, included Thompson. Two pages refute the heuristic's "regarded by whom?" evidence, as with Le Guin's science-fiction greatness.
4. **The independence of sources is uneven.** Four of the seven pages are Wikipedia, as is the corpus, though each page is counted separately (one source per URL). Every outcome above is also supported by at least one non-Wikimedia page, except the Scanlan's and New Journalism types, which rest on Wikipedia and the model.

Open for the ontologist:
- **The 1967 Statement.** Delete it, or keep it gated `insufficient` as the record. A 1966 date can't be asserted from this corpus, because no summary says it.

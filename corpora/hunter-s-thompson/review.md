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

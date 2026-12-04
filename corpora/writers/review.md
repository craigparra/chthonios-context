# writers: eval round 1

Corpus (`source/writers.md`, served at `/iac/documents/writers/writers.md`):

> J.R Tolkien is a great fantasy writer.
> Ursula Le Guin is a great fantasy writer.
> Ursula Leguin is a better writer tan Tolkien.

Mode: eval, method `default 1.0.0`. Web evidence not granted: corpus, heuristic and model bases only. Namespace `writers`, graph `g-writers`.

## Modelling

| Claim | Statement | New term |
|---|---|---|
| s01-c01 | `writers:tolkien rdf:type foaf:Person` | |
| s01-c02 | `writers:tolkien rdf:type writers:FantasyWriter` | `writers:FantasyWriter` ⊑ `foaf:Person` |
| s01-c03 | `writers:tolkien rdf:type writers:GreatFantasyWriter` | `writers:GreatFantasyWriter` ⊑ `writers:FantasyWriter` (a value judgement) |
| s01-c04 | `writers:le-guin rdf:type foaf:Person` | |
| s01-c05 | `writers:le-guin rdf:type writers:FantasyWriter` | |
| s01-c06 | `writers:le-guin rdf:type writers:GreatFantasyWriter` | |
| s01-c07 | `writers:le-guin writers:betterWriterThan writers:tolkien` | `writers:betterWriterThan`, foaf:Person → foaf:Person (a value judgement) |

Each sentence is split into its factual core (a fantasy writer) and its judgement (great, better), so each can be scored on its own. Entity resolution, both inference:
- "J.R Tolkien" is J. R. R. Tolkien.
- "Ursula Leguin" (line 3) is "Ursula Le Guin" (line 2). "tan" is read as "than".

No loaded vocabulary has a writer class or a comparative property (searched: writer, author, creator, genre; better, than, comparison, rank).

## Evidence

Priors: corpus-verbatim 0.9, corpus-inferred 0.6, heuristic = its weight (actor-person 0.7), model 0.4, each × strength. All model evidence is one source; all corpus evidence is one source (`writers-note`).

| Evidence | Basis | Strength | Prior | Claim | Link |
|---|---|---|---|---|---|
| tolkien-ev-1 | heuristic (actor-person) | 0.8 | 0.56 | The text has Tolkien write fantasy; writing is something a person does | supports c01 |
| tolkien-ev-2 | model | 1 | 0.40 | Tolkien (1892–1973) was an English writer and philologist | supports c01 |
| tolkien-ev-3 | corpus-verbatim | 1 | 0.90 | "J.R Tolkien is a great fantasy writer" | supports c02, c03 |
| tolkien-ev-4 | model | 1 | 0.40 | He wrote The Hobbit and The Lord of the Rings, founding works of modern fantasy | supports c02 |
| tolkien-ev-5 | model | 1 | 0.40 | LOTR is among the best-selling and most influential novels; "father of modern fantasy" | supports c03 |
| le-guin-ev-1 | heuristic (actor-person) | 0.8 | 0.56 | The text has Le Guin write fantasy | supports c04 |
| le-guin-ev-2 | model | 1 | 0.40 | Le Guin (1929–2018) was an American writer | supports c04 |
| le-guin-ev-3 | corpus-verbatim | 1 | 0.90 | "Ursula Le Guin is a great fantasy writer" | supports c05, c06 |
| le-guin-ev-4 | model | 1 | 0.40 | She wrote the Earthsea books, a major fantasy series | supports c05 |
| le-guin-ev-5 | model | 0.15 | 0.06 | Much of her best-known work is science fiction, not fantasy | **refutes** c05 |
| le-guin-ev-6 | model | 1 | 0.40 | Several Hugo and Nebula awards; 2014 National Book Foundation medal | supports c06 |
| better-ev-1 | corpus-verbatim | 1 | 0.90 | "Ursula Leguin is a better writer tan Tolkien" | supports c07 |
| better-ev-2 | model | 0.3 | 0.12 | Harold Bloom praised her prose and called LOTR overwritten | supports c07 |
| better-ev-3 | model | 0.7 | 0.28 | No critical consensus ranks her above Tolkien; it is a matter of taste | **refutes** c07 |
| better-ev-4 | model | 0.4 | 0.16 | Le Guin herself admired Tolkien's prose ("From Elfland to Poughkeepsie") | **refutes** c07 |
| writers-ev-1 | corpus-inferred | 0.3 | 0.18 | The text gives these judgements no author, source or reasons | **refutes** c03, c06, c07 |

Reuse: `GET /similar` offered four `pattern` candidates for Tolkien's Person type, all from Alice in `eval-demo`. None bears on Tolkien, and the one rule that generalises (actor-person) is already cited, so none was reused.

## Scores

`score = S × (1 − R)`; S and R are noisy-OR over sources, taking the strongest piece within a source. Gate: auto-accepted at score ≥ 0.85 and margin ≥ 0.2; escalated at score ≥ 0.5 with 3 or more dependents; otherwise insufficient. No type here has a competitor, so margin = score.

| Statement | Support S | Refute R | Score | Fidelity | Veracity | Gate |
|---|---|---|---|---|---|---|
| tolkien a FantasyWriter | 1 − 0.1·0.6 = 0.94 | 0 | **0.940** | 0.900 | 0.400 | auto-accepted |
| le-guin a FantasyWriter | 0.94 | 0.06 | **0.884** | 0.900 | 0.376 | auto-accepted |
| tolkien a GreatFantasyWriter | 0.94 | 0.18 | **0.771** | 0.738 | 0.400 | insufficient |
| le-guin a GreatFantasyWriter | 0.94 | 0.18 | **0.771** | 0.738 | 0.400 | insufficient |
| tolkien a foaf:Person | 1 − 0.44·0.6 = 0.736 | 0 | **0.736** | 0.560 | 0.400 | insufficient |
| le-guin a foaf:Person | 0.736 | 0 | **0.736** | 0.560 | 0.400 | insufficient |
| le-guin betterWriterThan tolkien | 1 − 0.1·0.88 = 0.912 | 1 − 0.82·0.72 = 0.41 | **0.538** | 0.738 | 0.086 | insufficient |

Nothing is escalated. The type Statements have 1 dependent each (the betterWriterThan Statement), below the escalation threshold of 3.

## Findings

1. **The factual cores pass and the judgements don't.** Both fantasy-writer types are auto-accepted. "Great" stops at 0.77: high fidelity (the text says it), but its justification is only the model's and the text's. "Better than" falls to 0.54: the text says it, but the evidence weighs against it as a fact (veracity 0.09).
2. **The refutation pass is load-bearing.** Without better-ev-3, better-ev-4 and writers-ev-1, the verbatim quote alone scores the comparison 0.91, **auto-accepted**. Score measures how well the text is followed as much as how well the claim is justified. A heuristic for value judgements would make this independent of the agent's diligence (proposed below).
3. **A false negative: Person is insufficient.** Both writers are auto-accepted as FantasyWriter, a subclass of foaf:Person, but their Person type scores 0.74. The service doesn't entail types through `rdfs:subClassOf`. Model knowledge is capped at 0.4 and counts as one source, so common knowledge can't reach 0.85 without web evidence.
4. **Dependents exclude other types.** Only relation Statements count, so a subject with several types and one relation can't be escalated.
5. **`check` passed a range the server refuses.** A typed reference as `rdfs.range` passes `check`, but the server's schema wants a CURIE. It's now written as `foaf:Person`.

## Proposed heuristic (for the ontologist; not applied)

`writers:evaluative-claim` (or in `eval`): "When a Statement's predicate or class is a value judgement (great, best, better than) and the text gives no author, source or reasons, it is supported only as the text's opinion: refute it as fact." Mode advisory, weight 0.5, priority 70. With it, refutation of judgements would no longer depend on the agent remembering to refute.

## Decisions

None needed this round: nothing escalated.

Ontologist, after round 1, verbatim: "Yes to all." Web evidence allowed; the three new terms and the `evaluative-claim` heuristic accepted; findings 3 and 4 to be fixed in the service.

# writers: rounds 2 and 3

| Round | What changed |
|---|---|
| R2a | Service method `default 1.1.0`: a subject's types are scored together; a type scores at least as high as any subclass type of the same subject (`rdfs:subClassOf`); subclass types count as a type's dependents |
| R2b | `eval:evaluative-claim` (advisory, weight 0.5, priority 70) applied in `eval`. The generic `writers-ev-1` ("no author, source or reasons") was replaced by one piece per judgement citing the heuristic, so independent consensus can refute each on its own |
| R3 | Web evidence from 10 searches, each page its own source. Where a page bears on earlier evidence rather than on the Statement, it's linked to that evidence (a chain). No `eval.quote`: only search summaries were read, not page text |

## Web evidence

| Evidence | Source | Strength | Claim | Link |
|---|---|---|---|---|
| tolkien-web-1 | britannica.com (Tolkien) | 1 | English writer and scholar; fame rests on The Hobbit and LOTR | supports c01, c02 |
| tolkien-web-2 | aljazeera.com (2003) | 0.8 | LOTR voted Britain's best-loved novel, BBC Big Read, ~750,000 voters | supports c03; **refutes tolkien-judge-ev-1** |
| tolkien-web-3 | wikipedia (Tolkien's impact on fantasy) | 0.6 | Widely called father of modern (high) fantasy; label disputed | supports **tolkien-ev-5** (model) |
| le-guin-web-1 | britannica.com (Le Guin) | 1 | American writer, science fiction and fantasy, Earthsea | supports c04, c05 |
| le-guin-web-2 | nationalbook.org | 0.9 | 2014 Medal for Distinguished Contribution to American Letters | supports c06; **refutes le-guin-judge-ev-1** |
| le-guin-web-3 | wikipedia (Le Guin) | 0.5 | Chabon: "greatest American writer of her generation" | supports c06 |
| better-web-1 | wikipedia (Tolkien's style) | 0.5 | Critics faulted LOTR's style; Bloom criticised its prose ("overwritten" not confirmed) | supports **better-ev-2** (model) |
| better-web-2 | muse.jhu.edu | 0.8 | Le Guin wrote a sympathetic account of Tolkien's prose | supports **better-ev-4** (model) |
| better-web-3 | blog.ayjay.org | 0.6 | Le Guin (1975) held LOTR up as "the real thing" | supports **better-ev-4** |
| better-web-4 | dlib.si (Slovenian review) | 0.4 | One critic, citing Nicholls, called Le Guin the better fantasy writer | supports c07 |

## Comparison

| Statement | R1 baseline | R2a +method 1.1 | R2b +heuristic | R3 +web |
|---|---|---|---|---|
| Tolkien a Person | 0.74 · | 0.94 ✅ | 0.94 ✅ | 0.98 ✅ |
| Tolkien a FantasyWriter | 0.94 ✅ | 0.94 ✅ | 0.94 ✅ | 0.98 ✅ |
| Tolkien a GreatFantasyWriter | 0.77 · | 0.77 · | 0.47 · | 0.73 · |
| Le Guin a Person | 0.74 · | 0.88 ✅ | 0.88 ✅ | 0.92 ✅ |
| Le Guin a FantasyWriter | 0.88 ✅ | 0.88 ✅ | 0.88 ✅ | 0.92 ✅ |
| Le Guin a GreatFantasyWriter | 0.77 · | 0.77 · | 0.47 · | 0.76 · |
| Le Guin betterWriterThan Tolkien | 0.54 · | 0.54 · | 0.33 · | 0.13 · |

✅ auto-accepted, · insufficient. Per-round assessments: `assessments-r1.json`, `-r2-fixes.json`, `-r2-heuristic.json`, `-r3-web.json`.

How the R3 judgements are reached:
- **Tolkien great, 0.73.** Support S = 1 − 0.1 (corpus) × 0.384 (model, tolkien-ev-5 raised to 0.616 by tolkien-web-3) × 0.52 (Big Read) = 0.980. The heuristic evidence (0.5) is cut by the Big Read to 0.5 × (1 − 0.48) = 0.26, so R = 0.26 and score = 0.980 × 0.74.
- **Le Guin great, 0.76.** The same shape: the NBF medal cuts the heuristic evidence to 0.23, and three web sources support it.
- **Better writer, 0.13.** Support rises a little (0.95, with the Nicholls report and Bloom's criticism), but the web confirms that Le Guin herself admired Tolkien's prose. That lifts better-ev-4 from 0.16 to 0.72, and with the uncontested heuristic evidence (0.5), R = 1 − 0.28 × 0.5 = 0.86.

## Findings

1. **The facts converge and the judgements separate.** Every type is auto-accepted and rises with independent sources (0.92–0.98). The two "great" claims recover most of what the heuristic took (0.47 → 0.73/0.76), because consensus evidence refutes the heuristic's evidence through the chain. The comparison falls to 0.13: the more is found, the less it is justified.
2. **Greatness doesn't reach auto-acceptance: one consensus source cuts the heuristic's evidence only by its own credibility** (0.5 → 0.26). It takes about two independent consensus sources to get "great" past 0.85. That is a policy choice, in the heuristic's weight and in how strongly a poll or award counts as consensus. A best-loved poll is popularity, so it was given 0.8.
3. **Chains carry web evidence to where it matters.** better-web-2 and -3 say nothing about the Statement, but they confirm the model's claim that Le Guin admired Tolkien, and that is what sinks the comparison.
4. **Model evidence was partly wrong in its detail.** The web didn't confirm Bloom's "overwritten" (better-ev-2); it confirmed only his criticism of the style, so it was linked at 0.5. Web evidence should be able to refute model evidence on the details, and here it only half-supported it.
5. **No quotes for web evidence.** Search summaries aren't pages: an agent should fetch each page and quote it before linking, or the web basis should be discounted when there's no quote.

# writers: segment s02, science fiction (for comparison)

Corpus, line 5:

> Ursula Le Guin is a great science-fiction writer.  Philip K Dick is a better science finction writerg than U. Le Guin.

Graph `g-science-fiction`. Method `default 1.1.0` and `eval:evaluative-claim` from the start, so this compares with fantasy rounds R2b and R3. Entity resolution (inference): "U. Le Guin" is Ursula Le Guin; "finction writerg" is read as "fiction writer". New terms: `writers:ScienceFictionWriter` ⊑ foaf:Person, `writers:GreatScienceFictionWriter` ⊑ it, and `writers:betterScienceFictionWriterThan` ⊑ `writers:betterWriterThan`.

## Evidence

Round A (corpus, heuristics, model):

| Evidence | Basis | Strength | Claim | Link |
|---|---|---|---|---|
| le-guin-sf-ev-1 | corpus-verbatim | 1 | "Ursula Le Guin is a great science-fiction writer" | supports c01, c02 |
| le-guin-sf-ev-2 | model | 1 | The Left Hand of Darkness, The Dispossessed: landmark SF | supports c01 |
| le-guin-sf-ev-3 | model | 1 | Both won the Hugo and Nebula; first to win both twice | supports c02 |
| le-guin-sf-judge-ev-1 | heuristic (evaluative-claim) | 1 | Called great without author, source or reasons | refutes c02 |
| dick-ev-1 | heuristic (actor-person) | 0.8 | The text has Dick write science fiction | supports c03 |
| dick-ev-2 | model | 1 | Dick (1928–1982) was an American writer | supports c03 |
| dick-ev-3 | corpus-verbatim | 1 | "Philip K Dick is a better science finction writerg than U. Le Guin" | supports c04, c05 |
| dick-ev-4 | model | 1 | Do Androids Dream of Electric Sheep?, The Man in the High Castle | supports c04 |
| dick-better-ev-1 | model | 0.5 | Often called the most influential late-20th-century SF writer | supports c05 |
| dick-better-ev-2 | model | 0.6 | No consensus ranks Dick above Le Guin; Dick for influence, Le Guin for craft | refutes c05 |
| dick-better-ev-3 | model | 0.4 | Le Guin won far more Hugos and Nebulas; Dick won one Hugo | refutes c05 |
| dick-better-ev-4 | model | 0.3 | Le Guin herself praised Dick as an overlooked master | supports c05 |
| dick-judge-ev-1 | heuristic (evaluative-claim) | 1 | Ranked without author, source or reasons | refutes c05 |

Round B (web; search summaries, no quotes):

| Evidence | Source | Strength | Claim | Link |
|---|---|---|---|---|
| le-guin-sf-web-1 | wikipedia (The Left Hand of Darkness) | 0.9 | Both novels won Hugo and Nebula for best novel | supports c02; **refutes le-guin-sf-judge-ev-1**; supports **dick-better-ev-3** |
| le-guin-sf-web-2 | sf-encyclopedia.com | 0.7 | Clute: she presided over American SF for nearly half a century | supports c02; **refutes le-guin-sf-judge-ev-1** |
| le-guin-web-1 (reused from s01) | britannica.com | 1 | Best known for science fiction and fantasy | supports c01 |
| dick-web-1 | britannica.com | 1 | American science-fiction writer (1928–1982) | supports c03, c04 |
| dick-web-2 | loa.org | 0.6 | First SF writer in the Library of America (2007) | supports **dick-better-ev-1** |
| dick-web-3 | thenation.com | 0.7 | "Most influential and prophetic"; Lem: the only American SF writer who mattered | supports **dick-better-ev-1** |
| dick-web-4 | thehugoawards.org | 0.6 | High Castle won the 1963 Hugo; no Nebula for Dick found | supports **dick-better-ev-3** |
| dick-web-5 | portlandbookreview.com | 0.7 | Le Guin: "our own homegrown Borges", overlooked by critics | supports **dick-better-ev-4** |

Reuse: `/similar` offered `dick-ev-3` as a `pattern` for Le Guin's ScienceFictionWriter type. It's about Dick, so it wasn't reused. `le-guin-web-1` was reused directly, since its source bears on both genres.

## Scores

| Statement | A (no web) | B (+web) |
|---|---|---|
| Le Guin a ScienceFictionWriter | 0.94 ✅ | 0.98 ✅ |
| Le Guin a GreatScienceFictionWriter | 0.47 · | **0.85 ✅** |
| Dick a Person (entailed from ScienceFictionWriter) | 0.94 ✅ | 0.98 ✅ |
| Dick a ScienceFictionWriter | 0.94 ✅ | 0.98 ✅ |
| Dick betterScienceFictionWriterThan Le Guin | 0.35 · | 0.12 · |

- **Le Guin great (SF), 0.853.** The heuristic evidence (0.5) is refuted by two independent consensus sources (0.54 and 0.42), leaving 0.5 × 0.46 × 0.58 = 0.13. Support is 1 − 0.1 × 0.6 × 0.46 × 0.58 = 0.984, so 0.984 × 0.867 = 0.853.
- **Dick better, 0.120.** The web raises both sides through their model evidence: Dick's influence (dick-better-ev-1, 0.20 → 0.70) and Le Guin's awards (dick-better-ev-3, 0.16 → 0.75). Support is 0.970. Refutation is 1 − 0.5 (heuristic, unrefuted) × 0.247 = 0.876.

## Fantasy against science fiction

| Judgement | Without web | With web | Gate |
|---|---|---|---|
| Tolkien a great fantasy writer | 0.47 | 0.73 | insufficient |
| Le Guin a great fantasy writer | 0.47 | 0.76 | insufficient |
| **Le Guin a great science-fiction writer** | 0.47 | **0.85** | **auto-accepted** |
| Le Guin better (writer) than Tolkien | 0.33 | 0.13 | insufficient |
| Dick better (SF writer) than Le Guin | 0.35 | 0.12 | insufficient |

Findings:
1. **The method is consistent.** Every judgement starts at 0.47, or 0.33–0.35 for a comparison, from the text and the heuristic alone. Every type is accepted. The web separates them.
2. **"Great" passes with two independent consensus sources and fails with one.** That is the only difference between Le Guin's two "great" judgements. It reflects the search, not Le Guin: the fantasy pass found only the general NBF medal, not fantasy-specific consensus (the Earthsea awards). **Scores measure the evidence gathered, so uneven effort gives uneven scores.** A fair comparison needs the same passes on both sides.
3. **Both comparisons collapse, and for the same reason.** The web confirms evidence on both sides, but the refutations (no consensus, an awards gap) end stronger than the support (influence, one critic). The heuristic's evidence against a comparison stays unrefuted, because no source claims consensus that one writer is better.
4. **The rival's admiration cuts both ways.** Le Guin admiring Tolkien refuted "Le Guin is better than Tolkien". Le Guin admiring Dick supports "Dick is better than Le Guin", but only weakly (0.3), and it can't add to Dick's influence evidence, because all model evidence is one source.
5. **Method artefact: web confirmation of model evidence stays in the model group.** dick-better-ev-1 (influence, 0.70) and dick-better-ev-4 (admiration, 0.49) are confirmed by different web pages, but count as one source (max 0.70) because both are model evidence. Independent web sources reaching the Statement through model evidence are under-counted. Linking the web evidence to the Statement directly would count them separately, so the result depends on how evidence is linked.

# Method 1.2.0: credibility carried per source

Finding 5 above (s02): sources that reach a Statement through model evidence collapsed into the one model source, and confirming a weakly bearing claim raised its bearing (dick-better-ev-1, strength 0.5, rose from 0.20 to 0.70). In 1.2.0 each piece of evidence passes on its own source at its base, and each source that supports it at that source's value. Everything is scaled by its strength × (1 − its refutation), and each source counts once at the Statement. With one path per source the scores are unchanged.

Rescored (`assessments-s02-b.json` → `assessments-method-1.2.json`):

| Statement | 1.1.0 | 1.2.0 | Support sources |
|---|---|---|---|
| All types (10) | 0.92–0.98 ✅ | unchanged ✅ | unchanged |
| Tolkien a GreatFantasyWriter | 0.725 | 0.725 | 3 → 4 |
| Le Guin a GreatFantasyWriter | 0.755 | 0.755 | 4 → 4 |
| Le Guin a GreatScienceFictionWriter | 0.853 ✅ | 0.853 ✅ | 4 → 4 |
| Le Guin betterWriterThan Tolkien | 0.133 | **0.234** | 3 → 4 |
| Dick betterScienceFictionWriterThan Le Guin | 0.120 | **0.243** | 2 → 5 |

- **The "great" judgements don't change.** Their chains are single strength-1 paths, so 1.2.0 gives the same value; the web source behind tolkien-ev-5 is now also counted as a source.
- **The comparisons rise, but stay insufficient.** Both sides now count their web sources separately. But the refutations were mostly confirmed weak-bearing claims (dick-better-ev-3, the awards gap at 0.4; better-ev-4, Le Guin's admiration at 0.4), and those are now capped by their bearing instead of being lifted to 0.72–0.75. Dick better: support 0.955 (corpus, model, the Library of America, The Nation, Portland Book Review), refutation 0.745 (heuristic 0.5, model 0.24, the awards pages 0.22 and 0.14), score 0.243.
- **The comparisons were over-refuted under 1.1.0** for the same reason they'd have been over-supported: a well-confirmed tangential claim counted as if it bore directly.

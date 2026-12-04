"""Existing evidence that may bear on a Statement, found by fixed rules. The agent decides what to link.

- same-claim:  another Statement with the same subject, predicate and object (another graph or namespace)
- same-entity: the same predicate and object about a subject linked by owl:sameAs or skos:exactMatch
- pattern:     the same predicate and object about another subject, whose Statement is auto-accepted; only its
               supporting text evidence (corpus, heuristic, human), offered at reduced strength, as analogy

Reused evidence keeps its sourceKey, so it never counts twice."""

from __future__ import annotations

from .refs import CTX_API, EV_API, OWL_API, RDF_API, is_eval_link, is_ref, literal, of, ref, ref_key

SAME_AS = ref(RDF_API, "owl", "Property", "sameAs")
EXACT_MATCH = ref(OWL_API, "skos", "SymmetricProperty", "exactMatch")
TEXT_BASES = frozenset({"corpus-verbatim", "corpus-inferred", "heuristic-basis", "human"})


class Similar:
    def __init__(self, client, max_patterns: int = 20, pattern_strength: float = 0.4):
        self.client, self.max_patterns, self.pattern_strength = client, max_patterns, pattern_strength

    def _aliases(self, subject_key: str) -> set[str]:
        out = set()
        for pred in (SAME_AS, EXACT_MATCH):
            for st in self.client.statements(None, predicate=ref_key(pred), subject=subject_key):
                if is_ref(st["spec"].get("object")):
                    out.add(ref_key(st["spec"]["object"]))
            for st in self.client.statements(None, predicate=ref_key(pred), object=subject_key):
                if is_ref(st["spec"].get("subject")):
                    out.add(ref_key(st["spec"]["subject"]))
        return out - {subject_key}

    def find(self, target: dict) -> list[dict]:
        ns = target.get("namespace")
        doc = self.client.get(CTX_API, ns, "Statement", target["name"])
        if doc is None or not is_ref(doc["spec"].get("subject")):
            return []
        spec, tkey = doc["spec"], ref_key(of(doc))
        skey = ref_key(spec["subject"])
        p, o = spec.get("predicate"), spec.get("object")
        pk, ok = (ref_key(p) if is_ref(p) else p), (ref_key(o) if is_ref(o) else literal(o))
        seen = {ref_key(l["spec"]["subject"]) for l in self.client.statements(ns, object=tkey)
                if is_eval_link(l["spec"].get("predicate")) and is_ref(l["spec"].get("subject"))}
        out: list[dict] = []

        def offer(st: dict, via: str, strength: float, bases: frozenset[str] | None = None) -> None:
            st_ref = of(st)
            for l in self.client.statements(st_ref.get("namespace"), object=ref_key(st_ref)):
                kind, subj = is_eval_link(l["spec"].get("predicate")), l["spec"].get("subject")
                if not kind or not is_ref(subj) or subj["kind"] != "Evidence" or (bases and kind != "supports"):
                    continue
                ek = ref_key(subj)
                if ek in seen:
                    continue
                e = self.client.get(subj.get("apiVersion", EV_API), subj.get("namespace") or st_ref.get("namespace"), "Evidence", subj["name"])
                if not e:
                    continue
                ev = e.get("spec", {}).get("eval", {})
                basis = ev.get("basedOn", {}).get("name") if is_ref(ev.get("basedOn")) else None
                if bases is not None and basis not in bases:
                    continue
                seen.add(ek)
                out.append({"via": via, "statement": st_ref, "evidence": of(e), "link": kind, "basis": basis,
                            "comment": literal(e.get("spec", {}).get("rdfs", {}).get("comment")),
                            "sourceKey": literal(ev.get("sourceKey")), "suggestedStrength": strength})

        for st in self.client.statements(None, subject=skey, predicate=pk, object=ok):
            if ref_key(of(st)) != tkey:
                offer(st, "same-claim", 1.0)
        aliases = self._aliases(skey)
        for a in sorted(aliases):
            for st in self.client.statements(None, subject=a, predicate=pk, object=ok):
                offer(st, "same-entity", 1.0)
        patterns = 0
        for st in self.client.statements(None, predicate=pk, object=ok):
            if patterns >= self.max_patterns:
                break
            s = st["spec"].get("subject")
            if not is_ref(s) or ref_key(s) in aliases | {skey}:
                continue
            a = self.client.get(EV_API, st["metadata"].get("namespace"), "Assessment", f"{st['metadata']['name']}-assessment")
            gate = a.get("spec", {}).get("eval", {}).get("gate") if a else None
            if is_ref(gate) and gate.get("namespace") == "eval" and gate["name"] == "auto-accepted":
                patterns += 1
                offer(st, "pattern", self.pattern_strength, TEXT_BASES)
        return out

#!/usr/bin/env python3
"""Print what a flow, service or system is worth to the business, and the strategy it serves.

    .venv/bin/python -I tools/trace-value.py <file> <name>
    .venv/bin/python -I tools/trace-value.py bacm-vdml/examples/loan-value.yaml loan-approval

<file> holds bacm-vdml and bacm-* records as YAML. <name> is what an Activity or CapabilityMethod is executedBy.
It reads the file only, never a server. It exits 1 if nothing in the file is executedBy that name.
"""
import sys

import yaml


class Records:
    """Records by identity, with each reference readable from either end."""

    def __init__(self, records: list):
        self.by_key = {self.key({**r["metadata"], "apiVersion": r["apiVersion"], "kind": r["kind"]}): r for r in records}
        self.forward, self.back = {}, {}
        for key, r in self.by_key.items():
            for group in r.get("spec", {}).values():
                for field, value in (group.items() if isinstance(group, dict) else ()):
                    for ref in value if isinstance(value, list) else [value]:
                        if isinstance(ref, dict) and "kind" in ref and "name" in ref:
                            to = self.key({"namespace": key[0], **ref})
                            self.forward.setdefault((key, field), []).append(to)
                            self.back.setdefault((to, field), []).append(key)

    @staticmethod
    def key(ref: dict) -> tuple:
        return ref.get("namespace", "default"), ref.get("apiVersion", "").split("/")[0], ref["kind"], ref["name"]

    def to(self, key: tuple, field: str, opposite: str = "") -> list:
        """What key's field points at, and what points at key with the opposite field."""
        return list(dict.fromkeys(self.forward.get((key, field), []) + self.back.get((key, opposite), [])))

    def sources(self, key: tuple, field: str) -> list:
        return self.back.get((key, field), [])

    def across(self, key: tuple, relation: str, reverse: bool = False) -> list:
        """The other end of BACM's relationship records, such as supports or implements_1."""
        near, far = f"{relation}_from_{relation}", f"{relation}_to_{relation}"
        near, far = (far, near) if reverse else (near, far)
        return [end for r in self.sources(key, near) for end in self.to(r, far)]

    def title(self, key: tuple) -> str:
        r = self.by_key.get(key)
        if not r:
            return f"{key[3]} (not in this file)"
        spec = r.get("spec", {})
        return str(spec.get("bacm", {}).get("BACMElement_name") or spec.get("rdfs", {}).get("label") or key[3])

    def measure(self, key: tuple, field: str) -> str:
        found = [m for c in self.to(key, field) for m in self.to(c, "MeasuredCharacteristic_measurement")]
        labels = []
        for m in found:
            spec = self.by_key.get(m, {}).get("spec", {})
            label = spec.get("rdfs", {}).get("label", spec.get("rdf", {}).get("value"))
            if label is not None:
                labels.append(str(label))
        return " and ".join(labels)


def reach(start: list, step) -> list:
    """Everything reached from start by repeating step, each once, so a loop ends."""
    found = list(dict.fromkeys(start))
    for key in found:
        found += [n for n in dict.fromkeys(step(key)) if n not in found]
    return found


def paths(key: tuple, step, seen: tuple = ()) -> list:
    """Every route from key to where step gives nothing new."""
    seen += (key,)
    further = [p for n in dict.fromkeys(step(key)) if n not in seen for p in paths(n, step, seen)]
    return [[key, *p] for p in further] or [[key]]


def trace(records: list, name: str) -> str:
    r = Records(records)
    executed = [k for (to, field), ks in r.back.items() if field == "executedBy" and to[3] == name for k in ks]
    if not executed:
        raise SystemExit(f"No Activity or CapabilityMethod in the file is executedBy {name}")

    # The work it carries out, the collaborations that contain that work, and the activities that hand work to those
    def wider(key):
        contexts = r.sources(key, "DelegationContext_contextCollaboration")
        return r.sources(key, "Collaboration_activity") + [a for c in contexts for a in r.to(c, "DelegationContext_delegatedActivity")]

    work = reach(executed, wider)

    def streams(key):  # a stage's value stream
        return r.sources(key, "owns_1")

    def capabilities(key):
        offers = r.to(key, "Activity_appliedCapabilityOffer") + r.to(key, "CapabilityMethod_supportedCapability", "CapabilityOffer_method")
        named = r.to(key, "Activity_capabilityRequirement") + r.to(key, "CapabilityMethod_capability") + r.across(key, "delivers")
        return list(dict.fromkeys(named + [c for o in offers for c in r.to(o, "CapabilityOffer_capability")]))

    def above_capability(key):
        return r.to(key, "Capability_parentCapability", "Capability_childCapability") + r.across(key, "supports") + streams(key)

    def above_value(key):
        return (r.to(key, "ValueElement_aggregatedTo", "ValueElement_aggregatedFrom") + r.sources(key, "ValueProposition_component")
                + r.across(key, "produces_1", reverse=True))

    def described(key):
        facts = [("", "ValueElement_valueMeasurement"), ("weight ", "ValuePropositionComponent_percentageWeight"),
                 ("satisfaction ", "ValuePropositionComponent_satisfactionLevel")]
        said = [word + m for word, field in facts if (m := r.measure(key, field))]
        return r.title(key) + (f" ({', '.join(said)})" if said else "")

    capability = [p for w in work for c in capabilities(w) for p in paths(c, above_capability)]
    stream = [[w, *p] for w in work for s in r.across(w, "implements_1") for p in paths(s, streams)]
    value = [p for w in work for port in r.to(w, "PortContainer_containedPort") for v in r.to(port, "OutputPort_valueAdd")
             for p in paths(v, above_value)]

    # Strategy: ends that start from anything above, means that change it, and what each means expects
    touched = list(dict.fromkeys(work + [k for p in capability + stream + value for k in p]))
    ends = [e for k in touched for rel in ("baseline_0", "baseline_1") for e in r.across(k, rel, reverse=True)]
    means = [m for k in touched for m in r.across(k, "baseline_4", reverse=True)]
    means += [m for e in ends for m in r.across(e, "expects_0", reverse=True)]
    strategy = [p for m in dict.fromkeys(means) for p in paths(m, lambda k: r.across(k, "expects_0"))]
    expected = {k for p in strategy for k in p}
    strategy += [[e] for e in dict.fromkeys(ends) if e not in expected]
    models = list(dict.fromkeys(s for p in strategy for k in p for f in ("aggregates_4", "aggregates_5") for s in r.sources(k, f)))

    def section(heading, routes):
        lines = dict.fromkeys(" > ".join(described(k) for k in p) for p in routes)
        return [heading, *(f"  {line}" for line in lines or ["nothing recorded"]), ""]

    softwares = dict.fromkeys(to for w in executed for to in r.to(w, "executedBy") if to[3] == name)
    out = [*(f"{r.title(k)} ({k[2]})" for k in softwares), ""]
    out += section("Carries out", [[w] for w in executed])
    if len(work) > len(executed):
        out += section("As part of", [[w] for w in work if w not in executed])
    out += section("Capability > stage > value stream", capability)
    out += section("Work > stage > value stream", stream)
    out += section("Value added > value to the customer > proposition > value stream", value)
    out += section("Strategy: means > ends", strategy)
    if models:
        out += section("In the strategy", [[m] for m in models])
    return "\n".join(out).rstrip()


if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    with open(sys.argv[1]) as f:
        print(trace([d for d in yaml.safe_load_all(f) if d], sys.argv[2]))

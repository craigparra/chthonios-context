"""The supplier handbook, a small corpus with its ledger and Statements, as chthonios-context-agents tests hold it."""

import base64
import json
from pathlib import Path

from eval_service.refs import EV_API
from fake_client import FakeChthonios

NS, MEMBER = "context-bench-supplier-handbook-r4", "supplier-handbook"
PASSING = {"faithful": "entailed", "complete": "complete"}


def read(name):
    return json.loads((Path(__file__).parent / "fixtures" / "handbook" / f"{name}.json").read_text())


def served(*docs):
    fake = FakeChthonios([*read("records").values(), *(d for held in read("lists").values() for d in held), *docs])
    fake.documents = {(NS, name): base64.b64decode(data) for name, data in read("files").items()}
    return fake


def verdict(question, id, **over):
    """A passing Verdict on a claim or a unit as written.json tells it, with any of its fields changed. None removes one."""
    told = read("written")["claims" if question == "faithful" else "units"][id]
    fields = {"question": question, "claim" if question == "faithful" else "unit": id, "sourceDigest": told["sourceDigest"],
              "revisions": json.dumps(told["statements"]), "judgedText": told["text"], "answer": PASSING[question], **over}
    return {"apiVersion": EV_API, "kind": "Verdict", "metadata": {"name": f"{question}-{MEMBER}-{id}", "namespace": NS},
            "spec": {"eval": {k: v for k, v in fields.items() if v is not None}}}


def verdicts(faithful="entailed", complete="complete"):
    """A Verdict with this answer on every claim and unit that written.json tells."""
    told = read("written")
    return [verdict(q, id, answer=answer) for q, held, answer in (("faithful", "claims", faithful), ("complete", "units", complete))
            for id, w in told[held].items() if "text" in w]

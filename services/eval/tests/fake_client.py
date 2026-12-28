"""An in-memory stand-in for chthonios with the Chthonios client's interface."""

import httpx

from eval_service.refs import CTX_API, ref_key


def _key(value):
    try:
        return ref_key(value) if isinstance(value, dict) and "kind" in value else value
    except TypeError:       # a reference that is wrong matches nothing
        return None


class FakeChthonios:
    def __init__(self, docs=()):
        self.docs = {}
        self.applied, self.deleted = [], []
        self.documents, self.reads, self.refused = {}, [], set()
        self.refuses = lambda d: len(d["metadata"]["name"]) > 128   # what a write is refused for
        self.refusal = 400
        for d in docs:
            self._put(d)

    def _put(self, d):
        m = d["metadata"]
        self.docs[(d["apiVersion"], m.get("namespace"), d["kind"], m["name"].lower())] = d

    def get(self, api, ns, kind, name):
        return self.docs.get((api, ns, kind, name.lower()))

    def list(self, api, ns, kind):
        return [d for (a, n, k, _), d in self.docs.items() if a == api and n == ns and k == kind]

    def statements(self, ns=None, **where):
        out = []
        for (a, n, k, _), d in self.docs.items():
            if a != CTX_API or k != "Statement" or (ns is not None and n != ns):
                continue
            if all(_key(d["spec"].get(f)) == v for f, v in where.items()):
                out.append(d)
        return out

    def apply(self, docs):
        for d in docs:      # one at a time, as the server does: what comes before a refusal is stored, and nothing after it
            if self.refuses(d):
                request = httpx.Request("POST", "http://chthonios/iac/resources")
                response = httpx.Response(self.refusal, text="refused by the schema", request=request)
                raise httpx.HTTPStatusError("refused", request=request, response=response)
            self.applied.append(d)
            self._put(d)

    def delete(self, api, ns, kind, name):
        self.deleted.append((api, ns, kind, name))
        self.docs.pop((api, ns, kind, name.lower()), None)

    def document(self, ns, name):
        self.reads.append((ns, name))
        return self.documents.get((ns, name))

    def absent(self, ns, name):
        return (ns, name) not in self.documents and (ns, name) not in self.refused

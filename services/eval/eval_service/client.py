"""A small client for the chthonios iac API."""

from __future__ import annotations

from urllib.parse import quote

import httpx
import yaml

from .refs import CTX_API, ref_key

PAGE = 1000


class NotChthonios(Exception):
    """A reply that isn't Chthonios's JSON, such as a sign-in page. It says nothing about what was asked."""


def _json(r: httpx.Response) -> dict:
    try:
        body = r.json()
    except ValueError:
        body = None
    if not isinstance(body, dict):
        raise NotChthonios(f"{r.request.method} {r.request.url.path} answered {r.status_code} without JSON: {r.text[:200]}")
    return body


class Chthonios:
    def __init__(self, base: str, http: httpx.Client | None = None, timeout: float = 60.0):
        self.base = base.rstrip("/")
        self.http = http or httpx.Client(timeout=timeout)

    def get(self, api: str, ns: str | None, kind: str, name: str) -> dict | None:
        r = self.http.get(f"{self.base}/namespaces/{ns}/{kind}/{name}", params={"apiVersion": api})
        if r.status_code == 404:
            return None
        r.raise_for_status()
        return _json(r)

    def document(self, ns: str, name: str) -> bytes | None:
        r = self.http.get(f"{self.base}/documents/{quote(ns)}/{quote(name)}")
        if r.status_code in (403, 404):
            return None
        r.raise_for_status()
        return r.content

    def absent(self, ns: str, name: str) -> bool:
        """Whether the server says that it has no such document. `document` gives None for one it may not read, too."""
        return self.http.get(f"{self.base}/documents/{quote(ns)}/{quote(name)}").status_code == 404

    def _paged(self, url: str, params: list[tuple[str, str]]) -> list[dict]:
        out, offset = [], 0
        while True:
            r = self.http.get(url, params=params + [("limit", str(PAGE)), ("offset", str(offset))])
            r.raise_for_status()
            items = _json(r).get("spec", {}).get("items", [])
            out += items
            if len(items) < PAGE:
                return out
            offset += PAGE

    def list(self, api: str, ns: str, kind: str) -> list[dict]:
        return self._paged(f"{self.base}/namespaces/{ns}/{kind}", [("apiVersion", api)])

    def statements(self, ns: str | None = None, **where) -> list[dict]:
        """Statements whose spec fields (subject, predicate, object, context) equal the given index keys."""
        url = f"{self.base}/namespaces/{ns}/Statement" if ns else f"{self.base}/kinds/Statement"
        params = [("apiVersion", CTX_API)] + [("w", f"{f} = {ref_key(v) if isinstance(v, dict) else v}") for f, v in where.items()]
        return self._paged(url, params)

    def apply(self, docs: list[dict]) -> None:
        if not docs:
            return
        body = yaml.safe_dump_all(docs, sort_keys=False, allow_unicode=True)
        r = self.http.post(f"{self.base}/resources", content=body.encode(), headers={"Content-Type": "application/yaml"})
        r.raise_for_status()
        if r.content:
            _json(r)

    def delete(self, api: str, ns: str, kind: str, name: str) -> None:
        r = self.http.delete(f"{self.base}/namespaces/{ns}/{kind}/{name}", params={"apiVersion": api})
        if r.status_code == 404:
            return
        r.raise_for_status()
        if r.content:
            _json(r)

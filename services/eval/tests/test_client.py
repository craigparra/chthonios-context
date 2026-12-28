import httpx
import pytest
import yaml

from eval_service.client import Chthonios, NotChthonios
from eval_service.refs import CTX_API, SUPPORTS


def client_with(handler):
    return Chthonios("http://iac.test/iac/", http=httpx.Client(transport=httpx.MockTransport(handler)))


def test_get_missing_is_none_and_found_is_json():
    seen = []

    def handler(req):
        seen.append(req.url)
        return httpx.Response(404) if req.url.path.endswith("/nope") else httpx.Response(200, json={"kind": "Statement"})

    c = client_with(handler)
    assert c.get(CTX_API, "acme", "Statement", "nope") is None
    assert c.get(CTX_API, "acme", "Statement", "t") == {"kind": "Statement"}
    assert seen[1].path == "/iac/namespaces/acme/Statement/t" and seen[1].params["apiVersion"] == CTX_API


def test_statements_filters_and_pages():
    calls = []

    def handler(req):
        calls.append(req.url)
        offset = int(req.url.params["offset"])
        n = 1000 if offset == 0 else 3
        return httpx.Response(200, json={"spec": {"items": [{"metadata": {"name": f"s{offset + i}"}} for i in range(n)]}})

    c = client_with(handler)
    items = c.statements("acme", predicate=SUPPORTS, object="context.chthonios.org/v1/acme/Statement/t")
    assert len(items) == 1003 and len(calls) == 2
    assert calls[0].path == "/iac/namespaces/acme/Statement"
    assert calls[0].params.get_list("w") == ["predicate = owl.chthonios.org/v1/eval/ObjectProperty/supports",
                                             "object = context.chthonios.org/v1/acme/Statement/t"]


def test_statements_across_namespaces_use_kinds():
    urls = []
    c = client_with(lambda req: urls.append(req.url) or httpx.Response(200, json={"spec": {"items": []}}))
    c.statements(None, predicate="x")
    assert urls[0].path == "/iac/kinds/Statement"


def test_apply_posts_yaml():
    bodies = []

    def handler(req):
        bodies.append((req.url.path, req.headers["content-type"], req.content))
        return httpx.Response(200)

    c = client_with(handler)
    c.apply([{"kind": "A"}, {"kind": "B"}])
    c.apply([])
    assert len(bodies) == 1
    path, ctype, content = bodies[0]
    assert path == "/iac/resources" and ctype == "application/yaml"
    assert [d["kind"] for d in yaml.safe_load_all(content)] == ["A", "B"]


def test_delete_tolerates_missing():
    c = client_with(lambda req: httpx.Response(404))
    c.delete("eval.chthonios.org/v1", "acme", "Assessment", "gone-assessment")


def test_only_a_document_the_server_does_not_have_is_absent():
    for status, absent in ((404, True), (403, False), (200, False), (500, False)):
        c = client_with(lambda req: httpx.Response(status))
        assert c.absent("acme", "a b.md.ledger.json") is absent


def test_document_reads_bytes_and_a_missing_one_is_none():
    def handler(req):
        return httpx.Response(200, content=b"caf\xc3\xa9") if req.url.raw_path == b"/iac/documents/acme/a%20b.md" else httpx.Response(404)

    c = client_with(handler)
    assert c.document("acme", "a b.md") == b"caf\xc3\xa9"
    assert c.document("acme", "nope.md") is None


@pytest.mark.parametrize("call", [lambda c: c.get(CTX_API, "acme", "Statement", "t"), lambda c: c.statements("acme"),
                                  lambda c: c.apply([{"kind": "A"}]), lambda c: c.delete(CTX_API, "acme", "Statement", "t")])
def test_a_reply_that_isnt_json_is_refused(call):
    with pytest.raises(NotChthonios):
        call(client_with(lambda req: httpx.Response(200, text="<html>Sign in</html>")))


def test_a_kind_that_cant_be_listed_raises():
    with pytest.raises(httpx.HTTPStatusError):
        client_with(lambda req: httpx.Response(404)).statements("acme")

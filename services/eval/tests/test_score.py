import pytest

from eval_service.checks import FAILED, NEVER, PASSED, STALE, Check
from eval_service.model import Evidence, Heuristic, Link, Method
from eval_service.score import final_gate, gate, margins, score_node

M = Method.default()
T = "context.chthonios.org/v1/acme/Statement/t"


def ev(name, basis, strength=1.0, source_key=None, heuristic=None):
    return Evidence(name=name, basis=basis, strength=strength, source_key=source_key, heuristic=heuristic)


def run(evidence, links, heuristics=None, node=T):
    return score_node(node, {e.name: e for e in evidence}, links, heuristics or {}, M)


def test_no_evidence_scores_zero():
    r = run([], [])
    assert r.score == 0 and r.support_sources == 0 and r.depth == 0


def test_single_corpus_verbatim():
    r = run([ev("e1", "corpus-verbatim", source_key="s3")], [Link("e1", T, "supports")])
    assert r.score == pytest.approx(0.9)
    assert r.fidelity == pytest.approx(0.9)
    assert r.veracity is None
    assert r.support_sources == 1 and r.depth == 1


def test_same_source_counts_once():
    r = run([ev("e1", "corpus-verbatim", source_key="s3"), ev("e2", "corpus-verbatim", source_key="s3")],
            [Link("e1", T, "supports"), Link("e2", T, "supports")])
    assert r.score == pytest.approx(0.9)
    assert r.support_sources == 1


def test_independent_sources_noisy_or():
    r = run([ev("e1", "model"), ev("e2", "web", source_key="https://example.org/a")],
            [Link("e1", T, "supports"), Link("e2", T, "supports")])
    assert r.score == pytest.approx(1 - 0.6 * 0.4)
    assert r.veracity == pytest.approx(0.76)
    assert r.fidelity is None


def test_refutation():
    r = run([ev("e1", "model"), ev("e2", "web", source_key="a"), ev("e3", "web", source_key="b")],
            [Link("e1", T, "supports"), Link("e2", T, "supports"), Link("e3", T, "refutes")])
    assert r.score == pytest.approx(0.76 * 0.4)
    assert r.refute_sources == 1


def test_chain_refutes_evidence():
    r = run([ev("e1", "web", source_key="a"), ev("e2", "web", source_key="b")],
            [Link("e1", T, "supports"), Link("e2", "e1", "refutes")])
    assert r.score == pytest.approx(0.6 * 0.4)
    assert r.depth == 2


def test_chain_support_raises_evidence():
    r = run([ev("e1", "model"), ev("e2", "web", source_key="b")],
            [Link("e1", T, "supports"), Link("e2", "e1", "supports")])
    assert r.score == pytest.approx(0.4 + 0.6 * 0.6)


def test_cycle_terminates():
    r = run([ev("e1", "model"), ev("e2", "web", source_key="b")],
            [Link("e1", "e2", "supports"), Link("e2", "e1", "supports"), Link("e1", T, "supports")])
    assert 0 < r.score <= 1


def test_unknown_evidence_in_link_ignored():
    r = run([ev("e1", "model")], [Link("e1", T, "supports"), Link("missing", T, "supports")])
    assert r.score == pytest.approx(0.4)


def test_strength_scales_prior():
    r = run([ev("e1", "corpus-verbatim", strength=0.5)], [Link("e1", T, "supports")])
    assert r.score == pytest.approx(0.45)


H = {"contact-only-person": Heuristic("contact-only-person", 0.7, "advisory", ["actor-person"], 50),
     "actor-person": Heuristic("actor-person", 0.7, "advisory", [], 60),
     "fictional-referent": Heuristic("fictional-referent", 0.9, "constraint", [], 90)}


def test_heuristic_weight_is_prior():
    r = run([ev("e1", "heuristic-basis", heuristic="actor-person")], [Link("e1", T, "supports")], H)
    assert r.score == pytest.approx(0.7)
    assert r.fidelity == pytest.approx(0.7)


def test_unless_drops_heuristic():
    r = run([ev("e1", "heuristic-basis", heuristic="contact-only-person", strength=1.0),
             ev("e2", "heuristic-basis", heuristic="actor-person", strength=0.5)],
            [Link("e1", T, "supports"), Link("e2", T, "supports")], H)
    assert r.score == pytest.approx(0.35)
    assert r.support_sources == 1


def test_constraint_veto():
    r = run([ev("e1", "corpus-verbatim"), ev("e2", "heuristic-basis", heuristic="fictional-referent", strength=0.2)],
            [Link("e1", T, "supports"), Link("e2", T, "refutes")], H)
    assert r.score == 0


def test_gate_thresholds():
    assert gate(0.9, 0.9, 0.3, 0, M) == "auto-accepted"
    assert gate(0.9, 0.9, 0.1, 5, M) == "escalated"
    assert gate(0.6, 0.6, 0.6, 2, M) == "insufficient"
    assert gate(0.4, 0.4, 0.4, 9, M) == "insufficient"
    assert gate(0.95, None, 0.9, 0, M) == "insufficient"
    assert gate(0.1, 0.9, 0.3, 0, M) == "auto-accepted"  # others disagree with the source, which still says it


def test_margins():
    m = margins({"a": 0.9, "b": 0.5, "c": 0.7}, {"a": {"b"}, "b": {"a"}})
    assert m == pytest.approx({"a": 0.4, "b": -0.4, "c": 0.7})


def test_default_method_parameters():
    assert M.bases == {"corpus-verbatim": 0.9, "corpus-inferred": 0.6, "heuristic-basis": 0.5, "model": 0.4, "web": 0.6, "authenticated": 0.75, "human": 0.95}
    assert (M.max_depth, M.accept_score, M.accept_margin, M.escalate_score, M.escalate_dependents) == (5, 0.85, 0.2, 0.5, 3)


# 1.2.0: credibility carries its sources, so how evidence is linked doesn't change the score

def test_confirmations_of_model_evidence_count_per_source():
    r = run([ev("e1", "model"), ev("e2", "model"), ev("w1", "web", source_key="a"), ev("w2", "web", source_key="b")],
            [Link("e1", T, "supports"), Link("e2", T, "supports"), Link("w1", "e1", "supports"), Link("w2", "e2", "supports")])
    assert r.score == pytest.approx(1 - 0.6 * 0.4 * 0.4)
    assert r.support_sources == 3


def test_linking_shape_does_not_matter():
    chained = run([ev("e1", "model"), ev("e2", "model"), ev("w1", "web", source_key="a"), ev("w2", "web", source_key="b")],
                  [Link("e1", T, "supports"), Link("e2", T, "supports"), Link("w1", "e1", "supports"), Link("w2", "e2", "supports")])
    direct = run([ev("e1", "model"), ev("e2", "model"), ev("w1", "web", source_key="a"), ev("w2", "web", source_key="b")],
                 [Link("e1", T, "supports"), Link("e2", T, "supports"), Link("w1", T, "supports"), Link("w2", T, "supports")])
    assert chained.score == pytest.approx(direct.score)


def test_confirmation_does_not_raise_bearing():
    r = run([ev("e1", "model", strength=0.5), ev("w1", "web", source_key="a")],
            [Link("e1", T, "supports"), Link("w1", "e1", "supports")])
    assert r.score == pytest.approx(1 - (1 - 0.2) * (1 - 0.3))


def test_same_source_direct_and_chained_counts_once():
    r = run([ev("e1", "model"), ev("w1", "web", source_key="a")],
            [Link("e1", T, "supports"), Link("w1", T, "supports"), Link("w1", "e1", "supports")])
    assert r.score == pytest.approx(1 - 0.6 * 0.4)
    assert r.support_sources == 2


def test_deep_chain_carries_sources_through():
    r = run([ev("e1", "corpus-inferred", source_key="s"), ev("e2", "model"), ev("w", "web", source_key="a")],
            [Link("e1", T, "supports"), Link("e2", "e1", "supports"), Link("w", "e2", "supports")])
    assert r.score == pytest.approx(1 - 0.4 * 0.6 * 0.4)
    assert r.support_sources == 3 and r.depth == 3


def test_authenticated_base():
    m = Method.default()
    assert m.bases["authenticated"] == 0.75
    assert m.version == "3.0.0"


def test_authenticated_is_veracity():
    r = run([ev("e1", "authenticated", source_key="jira:PROJ-1")], [Link("e1", T, "supports")])
    assert r.veracity == pytest.approx(0.75)
    assert r.fidelity is None


# Method 2.0.0: fidelity and veracity follow the kind of each source through chains

def _result(evidence, links):
    return score_node("T", {e.name: e for e in evidence}, links, {}, Method.default())


def test_web_support_for_corpus_evidence_raises_veracity_not_fidelity():
    r = _result([Evidence("c", "corpus-inferred", source_key="s1"), Evidence("w", "web", source_key="http://a")],
                [Link("c", "T", "supports"), Link("w", "c", "supports")])
    assert r.fidelity == pytest.approx(0.6)
    assert r.veracity == pytest.approx(0.6)
    assert r.score == pytest.approx(0.84)


def test_unchecked_is_none_and_refuted_is_zero():
    web = _result([Evidence("w", "web", source_key="http://a")], [Link("w", "T", "supports")])
    assert web.fidelity is None and web.veracity == pytest.approx(0.6)
    nothing = _result([], [])
    assert nothing.fidelity is None and nothing.veracity is None and nothing.score == 0
    against = _result([Evidence("c", "corpus-verbatim", source_key="s1")], [Link("c", "T", "refutes")])
    assert against.fidelity == 0.0 and against.veracity is None


def test_a_web_page_that_disagrees_leaves_fidelity_alone():
    r = _result([Evidence("c", "corpus-verbatim", source_key="s1"), Evidence("w", "web", source_key="http://a")],
                [Link("c", "T", "supports"), Link("w", "c", "refutes"), Link("w", "T", "refutes")])
    assert r.fidelity == pytest.approx(0.9)
    assert r.score < 0.2


# Method 3.0.0: the checks decide, for a Statement that is accepted already

@pytest.mark.parametrize("state, accepted, escalated", [
    (None, "auto-accepted", "escalated"),
    (PASSED, "auto-accepted", "escalated"),
    (FAILED, "insufficient", "insufficient"),
    (STALE, "insufficient", "insufficient"),
    (NEVER, "auto-accepted", "insufficient"),
])
def test_the_gate_the_checks_give(state, accepted, escalated):
    check = Check(state, "") if state else None
    assert [final_gate(g, check, True) for g in ("auto-accepted", "escalated", "insufficient")] == [accepted, escalated, "insufficient"]

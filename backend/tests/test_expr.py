"""Безопасный парсер формул: синтаксис, приоритеты, ошибки, отсутствие eval."""
import json
from pathlib import Path

import pytest

from app.engine.expr import ExprError, evaluate, round_half_up, variables

CASES = json.loads((Path(__file__).parent / "data" / "expr_cases.json").read_text(encoding="utf-8"))


@pytest.mark.parametrize("case", CASES["ok"], ids=[c["expr"] for c in CASES["ok"]])
def test_shared_cases(case):
    """Те же примеры проверяет фронтенд (vitest): движки обязаны совпадать."""
    v = evaluate(case["expr"], CASES["ctx"])
    if isinstance(case["result"], str):
        assert v == case["result"]
    else:
        assert v == pytest.approx(case["result"], abs=1e-9)


@pytest.mark.parametrize("case", CASES["errors"], ids=[c["expr"] for c in CASES["errors"]])
def test_shared_errors(case):
    with pytest.raises(ExprError):
        evaluate(case["expr"], CASES["ctx"])


@pytest.mark.parametrize("src", [
    "__import__('os').system('echo hacked')",
    "().__class__.__bases__[0]",
    "open('/etc/passwd')",
    "eval('1+1')",
    "width.__class__",
    "lambda: 1",
    "[1,2,3]",
    "a = 1",
])
def test_no_code_execution(src):
    with pytest.raises(ExprError):
        evaluate(src, {"width": 10})


def test_round_half_up_matches_school_rules():
    assert round_half_up(2.5) == 3
    assert round_half_up(-2.5) == -3
    assert round_half_up(1.005, 2) == 1.01
    assert round_half_up(128.62, 2) == 128.62


def test_variables_collects_names_from_all_branches():
    assert variables("a > 1 ? b * 2 : max(c, d_label == 'x')") == {"a", "b", "c", "d_label"}


def test_too_long_and_deep():
    with pytest.raises(ExprError):
        evaluate("1+" * 600 + "1", {})
    with pytest.raises(ExprError):
        evaluate("(" * 100 + "1" + ")" * 100, {})


def test_bool_variables_are_numbers():
    assert evaluate("mount * 100", {"mount": True}) == 100
    assert evaluate("not mount", {"mount": False}) == 1

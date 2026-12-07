"""Движок калькулятора на демо-конфигах: смета, нормализация ответов, НДС, проверка конфигов."""
import copy
import json
from pathlib import Path

import pytest

from app.engine.compute import compute, describe_inputs, fmt_num, normalize_inputs
from app.engine.validate import validate_config
from app.services.calculators import load_demo

FIXTURE = Path(__file__).parent / "data" / "compute_cases.json"


@pytest.fixture(scope="module")
def metal():
    return load_demo("metal")


@pytest.mark.parametrize("slug", ["metal", "repair", "vat"])
def test_demo_configs_are_valid(slug):
    assert validate_config(load_demo(slug)) == []


def test_metal_default_estimate(metal):
    r = compute(metal, {})
    keys = [x["key"] for x in r["lines"]]
    assert keys == ["frame", "cover", "gates", "hardware", "fab", "mount", "project", "delivery"]
    assert [g["key"] for g in r["groups"]] == ["materials", "work", "delivery"]
    assert sum(g["amount"] for g in r["groups"]) == r["subtotal"]
    assert r["total"] % 100 == 0                       # округление итога до 100 ₽
    assert abs(r["total"] - r["subtotal"]) <= 50
    assert r["vat"]["rate"] == 22
    assert r["vat"]["amount"] == pytest.approx(r["total"] * 22 / 122, abs=0.01)
    frame = r["lines"][0]
    assert frame["title"] == "Металлокаркас, Грунт-эмаль 2 слоя"
    assert frame["amount"] == round(frame["qty"] * frame["price"])


def test_options_change_price(metal):
    base = compute(metal, {})["total"]
    assert compute(metal, {"frame": "zinc"})["total"] > base
    assert compute(metal, {"cover": "profile"})["total"] < base
    assert compute(metal, {"foundation": True})["total"] > base
    assert compute(metal, {"width": 24})["total"] > base


def test_extras_switch_lines(metal):
    r = compute(metal, {"mount": False, "delivery": False, "project": False})
    keys = {x["key"] for x in r["lines"]}
    assert not keys & {"mount", "delivery", "project"}
    # навес без стен: ворот нет даже если их «заказали»
    r = compute(metal, {"ctype": "canopy", "gates": 3})
    assert "gates" not in {x["key"] for x in r["lines"]}


def test_volume_discount_and_min_order(metal):
    big = compute(metal, {"width": 30, "length": 60})       # 1800 м² > 1000
    assert big["discount_pct"] == 3 and big["discount"] > 0
    assert big["discount_title"] == "Скидка за объём 3%"
    small = compute(metal, {"ctype": "canopy", "width": 6, "length": 6, "height": 3, "mount": False,
                            "project": False, "delivery": False})
    assert small["min_applied"] and small["total"] == 350000


def test_inputs_are_sanitized(metal):
    """Нельзя подсунуть свою цену, невалидный вариант или размер вне диапазона."""
    n = normalize_inputs(metal, {"width": 9999, "length": -5, "height": "abc", "frame": "gold",
                                 "steel_price": 1, "mount": "да", "gates": 2.4, "hack": 1})
    assert n["width"] == 36 and n["length"] == 6 and n["height"] == 6
    assert n["frame"] == "paint"
    assert n["mount"] is True and n["gates"] == 2
    assert "steel_price" not in n and "hack" not in n
    assert compute(metal, {"steel_price": 1})["total"] == compute(metal, {})["total"]


def test_slider_snaps_to_step(metal):
    assert normalize_inputs(metal, {"height": 6.3})["height"] == 6.5
    assert normalize_inputs(metal, {"distance": 122})["distance"] == 120


def test_describe_hides_unchecked_and_hidden_fields(metal):
    d = {x["label"]: x["value"] for x in describe_inputs(metal, normalize_inputs(metal, {"delivery": False}))}
    assert "Расстояние от завода" not in d
    assert d["Тип конструкции"] == "Склад"
    assert "Фундамент под колонны" not in d


@pytest.mark.parametrize("amount,mode,rate,net,vat,gross", [
    (122000, "extract", "22", 100000, 22000, 122000),
    (100000, "add", "22", 100000, 22000, 122000),
    (110, "extract", "10", 100, 10, 110),
    (1000, "add", "7", 1000, 70, 1070),
    (105, "extract", "5", 100, 5, 105),
    (999.99, "extract", "22", 819.66, 180.33, 999.99),
])
def test_vat_calculator(amount, mode, rate, net, vat, gross):
    r = compute(load_demo("vat"), {"amount": amount, "mode": mode, "rate": rate})
    s = {x["key"]: x["value"] for x in r["summary"]}
    assert s["net"] == pytest.approx(net, abs=0.005)
    assert s["vat"] == pytest.approx(vat, abs=0.005)
    assert s["gross"] == pytest.approx(gross, abs=0.005)
    assert s["net"] + s["vat"] == pytest.approx(s["gross"], abs=0.005)
    assert r["summary"][1]["label"] == f"НДС {rate}%"


def test_validator_reports_paths(metal):
    bad = copy.deepcopy(metal)
    bad["lines"][0]["price"] = "steel_price * unknown_k"
    bad["calc"][0]["formula"] = "width *"
    bad["steps"][1]["fields"][0]["min"] = 50
    errs = validate_config(bad)
    paths = {e["path"] for e in errs}
    assert "lines.0.price" in paths
    assert "calc.0.formula" in paths
    assert "steps.1.fields.0.min" in paths
    assert any("unknown_k" in e["message"] for e in errs)


def test_validator_catches_runtime_errors(metal):
    bad = copy.deepcopy(metal)
    bad["calc"].append({"key": "boom", "label": "x", "formula": "ctype == 'canopy' ? 1 / 0 : 1"})
    errs = validate_config(bad)
    assert errs and errs[0]["path"] == "test" and "ctype=canopy" in errs[0]["message"]


def test_validator_rejects_duplicate_names(metal):
    bad = copy.deepcopy(metal)
    bad["params"].append({"key": "width", "value": 1})
    assert any("уже используется" in e["message"] for e in validate_config(bad))


def test_fmt_num():
    assert fmt_num(1234567.891) == "1\u00a0234\u00a0567,89"
    assert fmt_num(17.5, 1) == "17,5"
    assert fmt_num(125000, 2, fixed=True) == "125\u00a0000,00"
    assert fmt_num(-0.5, 0) == "-1"


def test_shared_compute_fixture_is_fresh():
    """Фикстура для фронтенда (vitest) должна совпадать с текущими демо-конфигами."""
    data = json.loads(FIXTURE.read_text(encoding="utf-8"))
    for case in data:
        r = compute(load_demo(case["slug"]), case["inputs"])
        assert r["total"] == case["total"], case
        assert [x["amount"] for x in r["lines"]] == case["amounts"], case
        assert [x["value"] for x in r["summary"]] == pytest.approx(case["summary"]), case

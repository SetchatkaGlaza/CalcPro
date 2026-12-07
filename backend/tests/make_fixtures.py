"""Пересоздаёт общие фикстуры для фронтенда: python -m tests.make_fixtures (из папки backend).

compute_cases.json - итоговые суммы демо-калькуляторов на наборе ответов;
words_cases.json   - суммы прописью (num2words) для сверки с frontend/src/engine/words.ts.
"""
import json
import random
from pathlib import Path

from app.engine.compute import compute
from app.services.calculators import load_demo
from app.services.words import rubles_in_words

DATA = Path(__file__).parent / "data"


def main() -> None:
    rnd = random.Random(7)
    cases = []
    presets = {
        "metal": [{}, {"frame": "zinc", "foundation": True}, {"ctype": "arch", "cover": "tent", "width": 24},
                  {"ctype": "canopy", "width": 6, "length": 6, "height": 3, "mount": False, "project": False,
                   "delivery": False},
                  {"ctype": "workshop", "width": 36, "length": 120, "height": 12, "snow": "8", "distance": 1500},
                  {"width": 30, "length": 60, "gates": 3, "cover": "sandwich150"}],
        "repair": [{}, {"object": "old", "level": "design", "baths": 2, "warm_floor": True},
                   {"level": "cosmetic", "area": 15, "rough": False}, {"object": "office", "area": 250}],
        "vat": [{}, {"amount": 999.99, "mode": "extract", "rate": "22"}, {"amount": 1000, "mode": "add", "rate": "7"},
                {"amount": 0.01, "rate": "5"}],
    }
    for slug, items in presets.items():
        cfg = load_demo(slug)
        for _ in range(6 if slug != "vat" else 4):
            rand = {}
            for st in cfg["steps"]:
                for f in st["fields"]:
                    if f["type"] in ("cards", "select"):
                        rand[f["id"]] = rnd.choice(f["options"])["value"]
                    elif f["type"] == "checkbox":
                        rand[f["id"]] = rnd.random() < 0.5
                    else:
                        rand[f["id"]] = round(rnd.uniform(f["min"], f["max"]), 2)
            items.append(rand)
        for inputs in items:
            r = compute(cfg, inputs)
            cases.append({"slug": slug, "inputs": inputs, "total": r["total"],
                          "amounts": [x["amount"] for x in r["lines"]],
                          "summary": [x["value"] for x in r["summary"]]})
    (DATA / "compute_cases.json").write_text(json.dumps(cases, ensure_ascii=False, indent=1), encoding="utf-8")

    amounts = [0, 0.01, 1, 2, 5, 11, 12, 19, 21, 22, 40, 99, 100, 101.5, 111, 112, 200, 215.07, 999.99, 1000,
               1001, 1121, 2000, 4000, 5000, 11000, 21000, 22540.98, 100000, 125000, 1000000, 1234567.89,
               2000000, 5000000, 8274300, 21000000, 1000000000, 2000000002]
    amounts += [round(rnd.uniform(0, 10 ** rnd.randint(1, 9)), 2) for _ in range(40)]
    words = [{"amount": a, "text": rubles_in_words(a)} for a in amounts]
    (DATA / "words_cases.json").write_text(json.dumps(words, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"compute_cases: {len(cases)}, words_cases: {len(words)}")


if __name__ == "__main__":
    main()

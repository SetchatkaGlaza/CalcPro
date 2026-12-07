"""КП в PDF: генерируется, содержит ключевые данные, переживает длинные тексты."""
from datetime import datetime

import pytest

from app.engine.compute import compute, describe_inputs, fmt_num
from app.services.calculators import load_demo
from app.services.pdf import build_quote_pdf, hex_rgb, ru_date
from app.services.settings_store import DEFAULTS, company_for


def _pdf(slug="metal", inputs=None, **lead):
    cfg = load_demo(slug)
    r = compute(cfg, inputs or {})
    data = {"number": "КП-2600001", "name": "Алексей Смирнов", "contact": "+7 900 000-00-00", "comment": ""}
    data.update(lead)
    return r, build_quote_pdf(company=company_for(cfg, DEFAULTS["company"]), cfg=cfg, result=r, lead=data,
                              params=describe_inputs(cfg, r["inputs"]), online_url="http://test/c/metal?s=x",
                              created=datetime(2026, 11, 30, 12, 0))


def test_pdf_builds():
    _, b = _pdf()
    assert b[:5] == b"%PDF-" and b.rstrip().endswith(b"%%EOF")
    assert b"Manrope" in b                       # шрифт с кириллицей встроен


def test_pdf_with_long_texts_and_many_lines():
    _, b = _pdf("metal", {"foundation": True, "width": 36, "length": 120},
                name="Очень длинное имя клиента " * 4, comment="Длинный комментарий. " * 40)
    assert b[:5] == b"%PDF-" and len(b) > 20000


def test_pdf_repair_with_company_override():
    _, b = _pdf("repair")
    assert b[:5] == b"%PDF-"


def test_pdf_text_content():
    """Если установлен pymupdf, проверяем текст: номер, итог, НДС, прописью, срок действия."""
    fitz = pytest.importorskip("fitz")
    r, b = _pdf()
    doc = fitz.open(stream=b, filetype="pdf")
    assert doc.page_count == 1
    text = doc[0].get_text().replace("\u00a0", " ")
    assert "КП-2600001" in text and "Алексей Смирнов" in text
    assert fmt_num(r["total"]).replace("\u00a0", " ") in text
    assert "НДС 22%" in text and "Сумма прописью" in text
    assert "Действительно до 14 декабря 2026 г." in text


def test_helpers():
    assert hex_rgb("#f97316") == (249, 115, 22)
    assert hex_rgb("0d9") == (0, 221, 153)
    assert hex_rgb("zz", fallback=(1, 2, 3)) == (1, 2, 3)
    assert ru_date(datetime(2026, 3, 8)) == "8 марта 2026 г."

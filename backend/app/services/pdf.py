"""Коммерческое предложение в PDF (fpdf2 + шрифт Manrope с кириллицей).

Чистый Python без системных библиотек: работает одинаково на Windows, Linux и в Docker.
На вход: реквизиты компании, конфиг калькулятора, результат пересчёта на сервере
и данные заявки. На выход: байты PDF.
"""
from __future__ import annotations

import io
from datetime import datetime, timedelta
from pathlib import Path

import qrcode
from fpdf import FPDF
from fpdf.enums import XPos, YPos

from ..config import APP_DIR, settings
from ..engine.compute import fmt_num
from .words import rubles_in_words

FONT_DIR = APP_DIR / "assets" / "fonts"
MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября",
          "октября", "ноября", "декабря"]

INK = (17, 24, 39)
MUTED = (100, 116, 139)
LINE = (226, 232, 240)
SOFT = (248, 250, 252)


def ru_date(d: datetime) -> str:
    return f"{d.day} {MONTHS[d.month - 1]} {d.year} г."


def hex_rgb(h: str, fallback=(249, 115, 22)) -> tuple[int, int, int]:
    h = (h or "").strip().lstrip("#")
    if len(h) == 3:
        h = "".join(c * 2 for c in h)
    try:
        return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))  # type: ignore[return-value]
    except (ValueError, IndexError):
        return fallback


def tint(rgb, k: float) -> tuple[int, int, int]:
    """Смешивает цвет с белым: k=0.9 -> очень светлый оттенок."""
    return tuple(round(c + (255 - c) * k) for c in rgb)  # type: ignore[return-value]


def money(v: float, digits: int = 0) -> str:
    return fmt_num(v, digits, fixed=digits > 0)


class QuotePDF(FPDF):
    def __init__(self, footer_text: str, accent):
        super().__init__(orientation="P", unit="mm", format="A4")
        self.footer_text = footer_text
        self.accent = accent
        self.set_auto_page_break(True, margin=18)
        self.set_margins(16, 14, 16)
        for style, name in (("", "Regular"), ("B", "Bold"), ("I", "SemiBold"), ("BI", "ExtraBold")):
            self.add_font("Manrope", style, str(FONT_DIR / f"Manrope-{name}.ttf"))
        self.set_font("Manrope", "", 9)
        self.alias_nb_pages()

    def footer(self):
        self.set_y(-12)
        self.set_font("Manrope", "", 7.5)
        self.set_text_color(*MUTED)
        self.cell(0, 5, self.footer_text, align="L")
        self.set_x(self.l_margin)
        self.cell(0, 5, f"стр. {self.page_no()} из {{nb}}", align="R")


def _logo(pdf: QuotePDF, company: dict, x: float, y: float) -> float:
    """Логотип компании (файл из админки) или аккуратная монограмма. Возвращает ширину."""
    logo = (company.get("logo") or "").strip()
    if logo:
        p = settings.media_dir / Path(logo).name
        if p.is_file():
            try:
                from PIL import Image

                with Image.open(p) as im:
                    ratio = im.width / max(1, im.height)
                h = 13.0
                w = min(60.0, h * ratio)
                pdf.image(str(p), x=x, y=y, w=w, h=w / ratio)
                return w + 3
            except Exception:  # noqa: BLE001  битый файл не должен ломать КП
                pass
    a = pdf.accent
    pdf.set_fill_color(*a)
    pdf.rect(x, y, 13, 13, style="F", round_corners=True, corner_radius=3)
    pdf.set_draw_color(255, 255, 255)
    pdf.set_line_width(0.9)
    # стилизованная ферма: треугольник с раскосами
    pdf.line(x + 2.6, y + 9.6, x + 6.5, y + 3.4)
    pdf.line(x + 6.5, y + 3.4, x + 10.4, y + 9.6)
    pdf.line(x + 2.6, y + 9.6, x + 10.4, y + 9.6)
    pdf.set_line_width(0.5)
    pdf.line(x + 4.55, y + 6.5, x + 6.5, y + 9.6)
    pdf.line(x + 8.45, y + 6.5, x + 6.5, y + 9.6)
    name = company.get("name", "")
    pdf.set_xy(x + 15.5, y + 0.6)
    pdf.set_font("Manrope", "BI", 13)
    pdf.set_text_color(*INK)
    pdf.cell(80, 7, name)
    pdf.set_xy(x + 15.5, y + 7.2)
    pdf.set_font("Manrope", "", 7.5)
    pdf.set_text_color(*MUTED)
    pdf.cell(80, 4.5, company.get("legal", ""))
    return 0


def _qr_png(url: str) -> io.BytesIO:
    qr = qrcode.QRCode(border=1, box_size=8, error_correction=qrcode.constants.ERROR_CORRECT_M)
    qr.add_data(url)
    qr.make(fit=True)
    img = qr.make_image(fill_color="#111827", back_color="white")
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    buf.seek(0)
    return buf


def build_quote_pdf(*, company: dict, cfg: dict, result: dict, lead: dict, params: list[dict],
                    online_url: str, created: datetime, valid_days: int | None = None) -> bytes:
    """lead: number, name, contact, contact_method_label, comment."""
    q = cfg.get("quote") or {}
    accent = hex_rgb(company.get("accent") or (cfg.get("theme") or {}).get("accent", "#f97316"))
    valid_days = valid_days or int(q.get("valid_days", 14))
    valid_to = created + timedelta(days=valid_days)
    cur = cfg.get("currency", "₽")

    pdf = QuotePDF(f"{company.get('name', '')} · {lead['number']} · сформировано {created:%d.%m.%Y %H:%M}", accent)
    pdf.set_title(f"{q.get('title', 'Коммерческое предложение')} {lead['number']}")
    pdf.set_author(company.get("name", ""))
    pdf.set_creator("CalcPro")
    pdf.add_page()
    W = pdf.w - pdf.l_margin - pdf.r_margin
    L = pdf.l_margin

    # ---- шапка
    _logo(pdf, company, L, 14)
    contacts = [company.get(k, "") for k in ("phone", "email", "site", "address")]
    contacts = [c for c in contacts if c]
    if company.get("inn"):
        contacts.append(f"ИНН {company['inn']}")
    pdf.set_font("Manrope", "", 7.8)
    pdf.set_text_color(*MUTED)
    y = 14.3
    for c in contacts[:5]:
        pdf.set_xy(L + W - 70, y)
        pdf.cell(70, 3.9, c, align="R")
        y += 3.9
    top = max(30.0, y + 2)
    pdf.set_fill_color(*accent)
    pdf.rect(L, top, W, 0.9, style="F")

    # ---- заголовок
    pdf.set_xy(L, top + 5)
    pdf.set_font("Manrope", "BI", 17)
    pdf.set_text_color(*INK)
    pdf.multi_cell(W, 7.5, q.get("title", "Коммерческое предложение"), new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    pdf.set_font("Manrope", "I", 10)
    pdf.set_text_color(*accent)
    pdf.cell(W, 6, f"№ {lead['number']} от {ru_date(created)}", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    pdf.ln(2)

    # карточка клиента и срок действия
    yb = pdf.get_y()
    pdf.set_fill_color(*SOFT)
    pdf.set_draw_color(*LINE)
    pdf.set_line_width(0.25)
    pdf.rect(L, yb, W, 13.5, style="DF", round_corners=True, corner_radius=2.5)
    pdf.set_xy(L + 5, yb + 2.1)
    pdf.set_font("Manrope", "", 7.5)
    pdf.set_text_color(*MUTED)
    pdf.cell(90, 4, "Подготовлено для")
    pdf.set_xy(L + 5, yb + 6.2)
    pdf.set_font("Manrope", "B", 10.5)
    pdf.set_text_color(*INK)
    who = lead["name"]
    if lead.get("contact"):
        who += f"  ·  {lead['contact']}"
    pdf.cell(110, 5.5, who[:70])
    pill = f"Действительно до {ru_date(valid_to)}"
    pdf.set_font("Manrope", "I", 8.5)
    pw = pdf.get_string_width(pill) + 10
    pdf.set_fill_color(*tint(accent, 0.86))
    pdf.rect(L + W - pw - 4, yb + 3.25, pw, 7, style="F", round_corners=True, corner_radius=3.5)
    pdf.set_text_color(*accent)
    pdf.set_xy(L + W - pw - 4, yb + 3.25)
    pdf.cell(pw, 7, pill, align="C")
    pdf.set_y(yb + 17)

    if q.get("intro"):
        pdf.set_font("Manrope", "", 9.5)
        pdf.set_text_color(*INK)
        pdf.multi_cell(W, 5, q["intro"], align="L", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
        pdf.ln(2.5)

    # ---- параметры расчёта (две колонки)
    if params:
        pdf.set_font("Manrope", "BI", 10.5)
        pdf.set_text_color(*INK)
        pdf.cell(W, 6, "Параметры расчёта", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
        pdf.ln(0.5)
        colw = (W - 6) / 2
        rows = (len(params) + 1) // 2
        y0 = pdf.get_y()
        for i, p in enumerate(params):
            col, row = divmod(i, rows)
            x = L + col * (colw + 6)
            yy = y0 + row * 5
            pdf.set_draw_color(*LINE)
            pdf.line(x, yy + 5, x + colw, yy + 5)
            pdf.set_xy(x, yy)
            pdf.set_font("Manrope", "", 8.3)
            pdf.set_text_color(*MUTED)
            pdf.cell(colw * 0.52, 5, p["label"][:40])
            pdf.set_font("Manrope", "I", 8.3)
            pdf.set_text_color(*INK)
            pdf.cell(colw * 0.48, 5, str(p["value"])[:38], align="R")
        pdf.set_y(y0 + rows * 5 + 3.5)

    # показатели
    summary = [s for s in result.get("summary", []) if s.get("text")]
    if summary:
        n = len(summary)
        gap = 4
        bw = (W - gap * (n - 1)) / n
        y0 = pdf.get_y()
        for i, s in enumerate(summary):
            x = L + i * (bw + gap)
            pdf.set_fill_color(*tint(accent, 0.92))
            pdf.rect(x, y0, bw, 12.5, style="F", round_corners=True, corner_radius=2.5)
            pdf.set_xy(x + 4, y0 + 1.6)
            pdf.set_font("Manrope", "", 7.5)
            pdf.set_text_color(*MUTED)
            pdf.cell(bw - 8, 4, s["label"])
            pdf.set_xy(x + 4, y0 + 5.6)
            pdf.set_font("Manrope", "BI", 11.5)
            pdf.set_text_color(*INK)
            pdf.cell(bw - 8, 6, s["text"])
        pdf.set_y(y0 + 16.5)

    # ---- смета
    pdf.set_font("Manrope", "BI", 10.5)
    pdf.set_text_color(*INK)
    pdf.cell(W, 6, "Смета", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    pdf.ln(1)
    widths = (8, W - 8 - 20 - 17 - 25 - 28, 20, 17, 25, 28)
    pdf.set_draw_color(*LINE)
    pdf.set_line_width(0.2)
    pdf.set_font("Manrope", "", 8.5)
    with pdf.table(col_widths=widths, text_align=("CENTER", "LEFT", "RIGHT", "CENTER", "RIGHT", "RIGHT"),
                   line_height=4.1, padding=(1.1, 1.6), borders_layout="HORIZONTAL_LINES",
                   headings_style=None, first_row_as_headings=False, width=W) as table:
        from fpdf.fonts import FontFace
        head = table.row()
        hstyle = FontFace(family="Manrope", emphasis="ITALICS", size_pt=8, color=(255, 255, 255), fill_color=accent)
        for t in ("№", "Наименование", "Кол-во", "Ед.", f"Цена, {cur}", f"Сумма, {cur}"):
            head.cell(t, style=hstyle)
        n = 0
        gstyle = FontFace(family="Manrope", emphasis="BOLD", size_pt=8.5, color=INK, fill_color=tint(accent, 0.9))
        for g in result.get("groups", []):
            r = table.row()
            r.cell(g["title"], colspan=5, style=gstyle, align="L")
            r.cell(money(g["amount"]), style=gstyle)
            for ln in [x for x in result.get("lines", []) if x["group"] == g["key"]]:
                n += 1
                st = FontFace(family="Manrope", emphasis="", size_pt=8.5, color=INK, fill_color=(255, 255, 255) if n % 2 else SOFT)
                r = table.row()
                r.cell(str(n), style=st)
                r.cell(ln["title"], style=st)
                r.cell(fmt_num(ln["qty"], 2), style=st)
                r.cell(ln["unit"], style=st)
                r.cell(money(ln["price"], 2 if ln["price"] % 1 else 0), style=st)
                r.cell(money(ln["amount"]), style=st)

    # ---- итоги (справа) и QR-код онлайн-расчёта (слева)
    pdf.ln(3)
    if pdf.get_y() + 28 > pdf.h - 18:
        pdf.add_page()
    y_start = pdf.get_y()
    tx = L + W - 92
    rows: list[tuple[str, str]] = []
    if result.get("discount"):
        rows.append(("Итого по смете", f"{money(result['subtotal'])} {cur}"))
        rows.append((result.get("discount_title") or "Скидка", f"-{money(result['discount'])} {cur}"))
    if result.get("min_applied"):
        rows.append(("Минимальная сумма заказа", "применена"))
    for label, val in rows:
        pdf.set_x(tx)
        pdf.set_font("Manrope", "", 9)
        pdf.set_text_color(*MUTED)
        pdf.cell(55, 5.6, label)
        pdf.set_font("Manrope", "I", 9)
        pdf.set_text_color(*INK)
        pdf.cell(37, 5.6, val, align="R", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    y0 = pdf.get_y() + 1
    pdf.set_fill_color(*INK)
    pdf.rect(tx, y0, 92, 13, style="F", round_corners=True, corner_radius=2.5)
    pdf.set_xy(tx + 4, y0)
    pdf.set_font("Manrope", "I", 9.5)
    pdf.set_text_color(255, 255, 255)
    pdf.cell(30, 13, "ИТОГО")
    pdf.set_font("Manrope", "BI", 14)
    pdf.set_text_color(*tint(accent, 0.15))
    pdf.set_xy(tx + 30, y0)
    pdf.cell(58, 13, f"{money(result['total'])} {cur}", align="R")
    pdf.set_y(y0 + 14.5)
    vat = result.get("vat")
    if vat:
        pdf.set_x(tx)
        pdf.set_font("Manrope", "", 8.5)
        pdf.set_text_color(*MUTED)
        word = "в т.ч." if vat.get("included", True) else "плюс"
        pdf.cell(92, 5, f"{word} НДС {fmt_num(vat['rate'])}%: {money(vat['amount'], 2)} {cur}", align="R",
                 new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    y_end_totals = pdf.get_y()

    qs = 24
    pdf.image(_qr_png(online_url), x=L, y=y_start, w=qs, h=qs)
    pdf.set_xy(L + qs + 4, y_start + 1.5)
    pdf.set_font("Manrope", "I", 9.5)
    pdf.set_text_color(*INK)
    pdf.cell(60, 5, "Откройте расчёт онлайн")
    pdf.set_xy(L + qs + 4, y_start + 7.5)
    pdf.set_font("Manrope", "", 7.8)
    pdf.set_text_color(*MUTED)
    pdf.multi_cell(W - 92 - qs - 10, 4, align="L",
                   text="Наведите камеру на QR-код: калькулятор откроется с вашими параметрами, "
                        "их можно изменить и получить новое предложение.")
    pdf.set_y(max(y_end_totals, y_start + qs) + 3)
    pdf.set_font("Manrope", "", 8.5)
    pdf.set_text_color(*MUTED)
    pdf.multi_cell(W, 4.6, f"Сумма прописью: {rubles_in_words(result['total'])}.",
                   new_x=XPos.LMARGIN, new_y=YPos.NEXT)

    # ---- условия (слева) и менеджер (справа)
    notes = list(q.get("notes") or [])
    if lead.get("comment"):
        notes.append(f"Комментарий клиента: {lead['comment']}")
    pdf.ln(3)
    if pdf.get_y() + 22 > pdf.h - 18:
        pdf.add_page()
    y_sec = pdf.get_y()
    nw = W - 72
    if notes:
        pdf.set_font("Manrope", "BI", 10.5)
        pdf.set_text_color(*INK)
        pdf.cell(nw, 6, "Условия", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
        pdf.set_font("Manrope", "", 8.6)
        for t in notes:
            yy = pdf.get_y()
            pdf.set_fill_color(*accent)
            pdf.rect(L + 0.6, yy + 1.7, 1.6, 1.6, style="F", round_corners=True, corner_radius=0.8)
            pdf.set_x(L + 4.5)
            pdf.set_text_color(*INK)
            pdf.multi_cell(nw - 4.5, 4.6, t, align="L", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    y_after = pdf.get_y()
    mx, mw = L + W - 64, 64
    pdf.set_fill_color(*SOFT)
    pdf.set_draw_color(*LINE)
    pdf.rect(mx, y_sec + 1, mw, 22, style="DF", round_corners=True, corner_radius=2.5)
    pdf.set_xy(mx + 4, y_sec + 3)
    pdf.set_font("Manrope", "", 7.6)
    pdf.set_text_color(*MUTED)
    pdf.cell(mw - 8, 4.2, company.get("manager_title") or "Ваш менеджер")
    pdf.set_xy(mx + 4, y_sec + 7.2)
    pdf.set_font("Manrope", "BI", 10.5)
    pdf.set_text_color(*INK)
    pdf.cell(mw - 8, 5.5, company.get("manager", ""))
    pdf.set_font("Manrope", "", 8)
    pdf.set_text_color(*MUTED)
    yy = y_sec + 13.2
    for c in [company.get("phone"), company.get("email")]:
        if c:
            pdf.set_xy(mx + 4, yy)
            pdf.cell(mw - 8, 4.3, c)
            yy += 4.4
    pdf.set_y(max(y_after, y_sec + 24))

    return bytes(pdf.output())

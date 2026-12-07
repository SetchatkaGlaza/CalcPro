"""Движок калькулятора: конфиг (JSON) + ответы клиента -> строки сметы и итог.

Эта же логика повторена во фронтенде (frontend/src/engine/compute.ts) для живого
пересчёта в браузере. Сервер всегда пересчитывает заново: цена в КП берётся только
из конфига на сервере, а от клиента принимаются лишь ответы на вопросы, которые
приводятся к допустимым значениям (варианты из списка, числа в границах).
"""
from __future__ import annotations

import math
import re
from typing import Any

from .expr import ExprError, evaluate, evaluate_number, round_half_up

FIELD_TYPES = {'cards', 'select', 'slider', 'number', 'checkbox'}
CHOICE_TYPES = {'cards', 'select'}
NUMERIC_TYPES = {'slider', 'number'}
DEFAULT_GROUPS = {'materials': 'Материалы', 'work': 'Работа', 'delivery': 'Доставка'}

_TPL_RE = re.compile(r'\{([A-Za-z_][A-Za-z0-9_]*)\}')


# ------------------------------------------------------------------ helpers
def iter_fields(cfg: dict):
    for step in cfg.get('steps', []):
        for f in step.get('fields', []):
            yield f


def fmt_num(v: Any, digits: int = 2, fixed: bool = False) -> str:
    """12345.5 -> '12 345,5' (неразрывный пробел между разрядами)."""
    if isinstance(v, str):
        return v
    if isinstance(v, bool):
        v = 1 if v else 0
    x = round_half_up(float(v), digits)
    neg = x < 0
    x = abs(x)
    whole = int(math.floor(x + 1e-9))
    frac = round_half_up(x - whole, digits)
    if frac >= 1:
        whole, frac = whole + 1, 0.0
    s = f'{whole:,}'.replace(',', '\u00a0')
    if digits > 0 and (frac > 0 or fixed):
        fs = f'{frac:.{digits}f}'[2:]
        if not fixed:
            fs = fs.rstrip('0')
        if fs:
            s += ',' + fs
    return ('-' if neg else '') + s


def render_template(text: str, ctx: dict) -> str:
    def rep(m):
        k = m.group(1)
        if k not in ctx:
            return m.group(0)
        return fmt_num(ctx[k])
    return _TPL_RE.sub(rep, text or '')


def param_values(cfg: dict) -> dict[str, float]:
    return {p['key']: float(p.get('value', 0)) for p in cfg.get('params', [])}


# ------------------------------------------------------------------ inputs
def normalize_inputs(cfg: dict, raw: dict | None) -> dict[str, Any]:
    """Приводит ответы клиента к допустимым значениям. Лишние ключи отбрасываются."""
    raw = raw if isinstance(raw, dict) else {}
    out: dict[str, Any] = {}
    for f in iter_fields(cfg):
        fid, ft = f['id'], f['type']
        v = raw.get(fid, None)
        if ft in CHOICE_TYPES:
            values = [str(o['value']) for o in f.get('options', [])]
            default = str(f.get('default', values[0] if values else ''))
            out[fid] = str(v) if v is not None and str(v) in values else default
        elif ft in NUMERIC_TYPES:
            lo = float(f.get('min', 0))
            hi = float(f.get('max', 1e9))
            default = float(f.get('default', lo))
            try:
                x = float(v)
                if math.isnan(x) or math.isinf(x):
                    raise ValueError
            except (TypeError, ValueError):
                x = default
            x = max(lo, min(hi, x))
            step = float(f.get('step', 0) or 0)
            if step > 0:
                x = lo + round_half_up((x - lo) / step) * step
                x = max(lo, min(hi, round(x, 6)))
            out[fid] = x
        elif ft == 'checkbox':
            if v is None:
                out[fid] = bool(f.get('default', False))
            elif isinstance(v, str):
                out[fid] = v.strip().lower() in ('1', 'true', 'yes', 'on', 'да')
            else:
                out[fid] = bool(v)
    return out


def build_context(cfg: dict, inputs: dict) -> dict[str, Any]:
    """Контекст формул: параметры (цены), ответы, данные выбранных вариантов, промежуточные расчёты."""
    ctx: dict[str, Any] = dict(param_values(cfg))
    for f in iter_fields(cfg):
        fid, ft = f['id'], f['type']
        v = inputs.get(fid)
        if ft in CHOICE_TYPES:
            ctx[fid] = v
            opt = next((o for o in f.get('options', []) if str(o['value']) == v), None)
            ctx[f'{fid}_label'] = opt.get('label', '') if opt else ''
            # данные всех вариантов поля объединяются, чтобы переменная существовала всегда
            keys: set[str] = set()
            for o in f.get('options', []):
                keys.update((o.get('data') or {}).keys())
            for k in keys:
                val = (opt.get('data') or {}).get(k, 0) if opt else 0
                ctx[f'{fid}_{k}'] = float(val) if isinstance(val, (int, float)) else val
        elif ft == 'checkbox':
            ctx[fid] = 1.0 if v else 0.0
        else:
            ctx[fid] = float(v)
    for c in cfg.get('calc', []):
        try:
            ctx[c['key']] = evaluate(c['formula'], ctx)
        except ExprError as e:
            raise ExprError(f'Расчёт «{c.get("label") or c["key"]}»: {e}') from None
    return ctx


# ------------------------------------------------------------------ compute
def compute(cfg: dict, raw_inputs: dict | None) -> dict[str, Any]:
    inputs = normalize_inputs(cfg, raw_inputs)
    ctx = build_context(cfg, inputs)
    groups_cfg = {**(cfg.get('groups') or {})}
    for k, v in DEFAULT_GROUPS.items():
        groups_cfg.setdefault(k, v)

    lines: list[dict] = []
    for ln in cfg.get('lines', []):
        label = ln.get('title') or ln['key']
        try:
            if 'when' in ln and str(ln['when']).strip() and not evaluate_number(ln['when'], ctx):
                continue
            qty = evaluate_number(ln.get('qty', 1), ctx)
            price = evaluate_number(ln.get('price', 0), ctx)
        except ExprError as e:
            raise ExprError(f'Строка «{label}»: {e}') from None
        qty = round_half_up(qty, 3)
        price = round_half_up(price, 2)
        amount = round_half_up(qty * price, 0)
        if qty <= 0 or amount == 0:
            continue
        lines.append({
            'key': ln['key'],
            'group': ln.get('group', 'materials'),
            'title': render_template(label, ctx),
            'qty': qty,
            'unit': ln.get('unit', 'шт'),
            'price': price,
            'amount': amount,
        })

    groups = []
    for gkey, gtitle in groups_cfg.items():
        s = sum(x['amount'] for x in lines if x['group'] == gkey)
        if s:
            groups.append({'key': gkey, 'title': gtitle, 'amount': s})
    subtotal = sum(x['amount'] for x in lines)

    tcfg = cfg.get('total') or {}
    discount_pct = 0.0
    discount_title = ''
    if tcfg.get('discount'):
        discount_pct = max(0.0, min(90.0, evaluate_number(tcfg['discount'], ctx)))
        discount_title = render_template(tcfg.get('discount_title', 'Скидка {discount_pct}%'),
                                         {**ctx, 'discount_pct': discount_pct})
    discount = round_half_up(subtotal * discount_pct / 100, 0)
    total = subtotal - discount
    step = float(tcfg.get('round', 0) or 0)
    if step > 0 and total > 0:
        total = round_half_up(total / step) * step
    min_total = evaluate_number(tcfg['min'], ctx) if tcfg.get('min') not in (None, '') else 0
    min_applied = bool(lines) and total < min_total
    if min_applied:
        total = min_total

    vat_cfg = cfg.get('vat') or {}
    vat = None
    if vat_cfg.get('rate'):
        rate = float(vat_cfg['rate'])
        vat = {'rate': rate, 'included': bool(vat_cfg.get('included', True)),
               'amount': round_half_up(total * rate / (100 + rate), 2)}

    summary = []
    sctx = {**ctx, 'total': float(total), 'subtotal': float(subtotal)}
    for s in cfg.get('summary', []):
        try:
            val = evaluate(s['formula'], sctx)
        except ExprError as e:
            raise ExprError(f'Показатель «{s.get("label")}»: {e}') from None
        if 'when' in s and s['when'] and not evaluate_number(s['when'], sctx):
            continue
        if isinstance(val, str):
            text = val
        else:
            text = fmt_num(val, int(s.get('digits', 0)), bool(s.get('fixed')))
        unit = s.get('unit', '')
        summary.append({'key': s.get('key', ''), 'label': render_template(s['label'], sctx),
                        'value': val, 'text': f'{text} {unit}'.strip()})

    return {
        'inputs': inputs,
        'lines': lines,
        'groups': groups,
        'subtotal': subtotal,
        'discount': discount,
        'discount_pct': discount_pct,
        'discount_title': discount_title,
        'total': float(total),
        'min_applied': min_applied,
        'vat': vat,
        'summary': summary,
        'currency': cfg.get('currency', '₽'),
    }


def describe_inputs(cfg: dict, inputs: dict) -> list[dict[str, str]]:
    """Ответы в человекочитаемом виде: для КП, админки и уведомлений."""
    out = []
    ctx = build_context(cfg, inputs)
    for f in iter_fields(cfg):
        if f.get('hidden_in_quote'):
            continue
        if f.get('show_if') and not evaluate_number(f['show_if'], ctx):
            continue
        v = inputs.get(f['id'])
        ft = f['type']
        if ft in CHOICE_TYPES:
            opt = next((o for o in f.get('options', []) if str(o['value']) == v), None)
            text = opt['label'] if opt else str(v)
        elif ft == 'checkbox':
            if not v:
                continue
            text = 'да'
        else:
            text = f'{fmt_num(v)} {f.get("unit", "")}'.strip()
        out.append({'label': f.get('quote_label') or f.get('label') or f['id'], 'value': text})
    return out

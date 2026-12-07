"""Проверка конфига калькулятора перед сохранением из админки.

Возвращает список понятных ошибок с путём до проблемного места, чтобы редактор
мог подсветить нужное поле. Формулы проверяются статически (синтаксис и имена
переменных, в том числе в невыбранных ветках) и пробным расчётом на значениях
по умолчанию и на каждом варианте выбора.
"""
from __future__ import annotations

import re
from typing import Any

from .compute import CHOICE_TYPES, FIELD_TYPES, NUMERIC_TYPES, compute
from .expr import FUNCS, KEYWORDS, ExprError, parse, variables

IDENT = re.compile(r'^[A-Za-z_][A-Za-z0-9_]{0,40}$')
SLUG = re.compile(r'^[a-z0-9][a-z0-9-]{1,40}$')
RESERVED = set(FUNCS) | KEYWORDS | {'discount_pct', 'total', 'subtotal'}


class ConfigError(ValueError):
    def __init__(self, errors: list[dict[str, str]]):
        super().__init__('; '.join(f"{e['path']}: {e['message']}" for e in errors))
        self.errors = errors


def _is_num(v: Any) -> bool:
    return isinstance(v, (int, float)) and not isinstance(v, bool)


def validate_config(cfg: Any) -> list[dict[str, str]]:
    errs: list[dict[str, str]] = []

    def err(path: str, msg: str):
        errs.append({'path': path, 'message': msg})

    if not isinstance(cfg, dict):
        return [{'path': '', 'message': 'Конфиг должен быть объектом JSON'}]
    if not SLUG.match(str(cfg.get('slug', ''))):
        err('slug', 'Адрес: латиница в нижнем регистре, цифры и дефис (2-41 символ)')
    if not str(cfg.get('title', '')).strip():
        err('title', 'Укажите название калькулятора')
    if cfg.get('kind', 'wizard') not in ('wizard', 'simple'):
        err('kind', 'Тип: wizard (по шагам) или simple (одна форма)')

    known: set[str] = set()

    def claim(name: str, path: str):
        if not IDENT.match(name or ''):
            err(path, f'Имя «{name}»: латиница, цифры и _, начинается с буквы')
        elif name in RESERVED:
            err(path, f'Имя «{name}» зарезервировано')
        elif name in known:
            err(path, f'Имя «{name}» уже используется')
        known.add(name)

    for i, p in enumerate(cfg.get('params', []) or []):
        claim(str(p.get('key', '')), f'params.{i}.key')
        if not _is_num(p.get('value')):
            err(f'params.{i}.value', 'Значение должно быть числом')

    steps = cfg.get('steps') or []
    if not steps:
        err('steps', 'Нужен хотя бы один шаг')
    step_ids: set[str] = set()
    for si, st in enumerate(steps):
        sp = f'steps.{si}'
        if not str(st.get('title', '')).strip():
            err(f'{sp}.title', 'Укажите заголовок шага')
        sid = str(st.get('id', ''))
        if not IDENT.match(sid) or sid in step_ids:
            err(f'{sp}.id', 'Уникальный id шага латиницей')
        step_ids.add(sid)
        if not st.get('fields'):
            err(f'{sp}.fields', 'В шаге нет полей')
        for fi, f in enumerate(st.get('fields', []) or []):
            fp = f'{sp}.fields.{fi}'
            fid = str(f.get('id', ''))
            ft = f.get('type')
            claim(fid, f'{fp}.id')
            if ft not in FIELD_TYPES:
                err(f'{fp}.type', f'Тип поля: {", ".join(sorted(FIELD_TYPES))}')
                continue
            if ft in CHOICE_TYPES:
                opts = f.get('options') or []
                if not opts:
                    err(f'{fp}.options', 'Добавьте варианты')
                vals = [str(o.get('value', '')) for o in opts]
                if len(set(vals)) != len(vals) or any(not v for v in vals):
                    err(f'{fp}.options', 'Значения вариантов должны быть уникальны и не пусты')
                data_keys: set[str] = set()
                for oi, o in enumerate(opts):
                    if not str(o.get('label', '')).strip():
                        err(f'{fp}.options.{oi}.label', 'Подпись варианта не заполнена')
                    for k, v in (o.get('data') or {}).items():
                        if not IDENT.match(k):
                            err(f'{fp}.options.{oi}.data', f'Ключ «{k}»: латиница, цифры и _')
                        if not (_is_num(v) or isinstance(v, str)):
                            err(f'{fp}.options.{oi}.data.{k}', 'Значение: число или строка')
                        data_keys.add(k)
                if 'default' in f and str(f['default']) not in vals:
                    err(f'{fp}.default', 'Значение по умолчанию не входит в варианты')
                claim(f'{fid}_label', f'{fp}.id')
                for k in sorted(data_keys):
                    claim(f'{fid}_{k}', f'{fp}.options')
            elif ft in NUMERIC_TYPES:
                lo, hi = f.get('min', 0), f.get('max')
                if not _is_num(lo) or not _is_num(hi) or lo >= hi:
                    err(f'{fp}.min', 'Нужны числа min < max')
                elif 'default' in f and (not _is_num(f['default']) or not lo <= f['default'] <= hi):
                    err(f'{fp}.default', 'Значение по умолчанию вне диапазона')
                if 'step' in f and (not _is_num(f['step']) or f['step'] < 0):
                    err(f'{fp}.step', 'Шаг должен быть положительным числом')

    def check_formula(src: Any, path: str, scope: set[str], allow_number=True):
        if allow_number and _is_num(src):
            return
        if not isinstance(src, str) or not src.strip():
            err(path, 'Пустая формула')
            return
        try:
            parse(src)
            unknown = sorted(variables(src) - scope)
        except ExprError as e:
            err(path, str(e))
            return
        if unknown:
            err(path, 'Неизвестные переменные: ' + ', '.join(unknown))

    # show_if полей видит все переменные, кроме calc (они считаются позже — но для удобства разрешим)
    calc_scope = set(known)
    for ci, c in enumerate(cfg.get('calc', []) or []):
        check_formula(c.get('formula'), f'calc.{ci}.formula', calc_scope)
        claim(str(c.get('key', '')), f'calc.{ci}.key')
        calc_scope.add(str(c.get('key', '')))
    full = set(calc_scope)

    for si, st in enumerate(steps):
        for fi, f in enumerate(st.get('fields', []) or []):
            for attr in ('show_if', 'badge'):
                if f.get(attr):
                    check_formula(f[attr], f'steps.{si}.fields.{fi}.{attr}', full)
            for oi, o in enumerate(f.get('options', []) or []):
                if o.get('badge'):
                    own = {f'opt_{k}' for k in (o.get('data') or {})}
                    check_formula(o['badge'], f'steps.{si}.fields.{fi}.options.{oi}.badge', full | own)

    line_keys: set[str] = set()
    for li, ln in enumerate(cfg.get('lines', []) or []):
        lp = f'lines.{li}'
        k = str(ln.get('key', ''))
        if not IDENT.match(k) or k in line_keys:
            err(f'{lp}.key', 'Уникальный ключ строки латиницей')
        line_keys.add(k)
        if not str(ln.get('title', '')).strip():
            err(f'{lp}.title', 'Название строки не заполнено')
        check_formula(ln.get('qty', 1), f'{lp}.qty', full)
        check_formula(ln.get('price', 0), f'{lp}.price', full)
        if ln.get('when') not in (None, ''):
            check_formula(ln['when'], f'{lp}.when', full)
    sum_scope = full | {'total', 'subtotal'}
    for si, s in enumerate(cfg.get('summary', []) or []):
        check_formula(s.get('formula'), f'summary.{si}.formula', sum_scope)
        if s.get('when'):
            check_formula(s['when'], f'summary.{si}.when', sum_scope)
    tot = cfg.get('total') or {}
    for k in ('discount', 'min'):
        if tot.get(k) not in (None, ''):
            check_formula(tot[k], f'total.{k}', full)
    if not cfg.get('lines') and not cfg.get('summary'):
        err('lines', 'Нужны строки сметы или показатели результата')

    if errs:
        return errs

    # пробный расчёт: по умолчанию и по каждому варианту каждого поля выбора
    trials: list[dict] = [{}]
    for st in steps:
        for f in st.get('fields', []):
            if f['type'] in CHOICE_TYPES:
                trials += [{f['id']: o['value']} for o in f.get('options', [])]
            elif f['type'] == 'checkbox':
                trials += [{f['id']: True}, {f['id']: False}]
            elif f['type'] in NUMERIC_TYPES:
                trials += [{f['id']: f['min']}, {f['id']: f['max']}]
    seen = set()
    for t in trials:
        key = repr(sorted(t.items()))
        if key in seen:
            continue
        seen.add(key)
        try:
            compute(cfg, t)
        except ExprError as e:
            desc = ', '.join(f'{k}={v}' for k, v in t.items()) or 'значения по умолчанию'
            err('test', f'Пробный расчёт ({desc}): {e}')
            break
    return errs


def ensure_valid(cfg: Any) -> dict:
    errs = validate_config(cfg)
    if errs:
        raise ConfigError(errs)
    return cfg

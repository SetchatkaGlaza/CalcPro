"""Безопасный вычислитель формул калькулятора.

Никакого eval: собственный токенизатор и парсер (Pratt). Та же грамматика
реализована во фронтенде (frontend/src/engine/expr.ts), поэтому цена в браузере
и в PDF считается одинаково. Общие тест-кейсы: backend/tests/data/expr_cases.json.

Грамматика:
  числа 12, 3.5 · строки 'arch' или "arch" · переменные width, p_frame
  + - * / %  ^ (степень, правоассоциативная)
  < <= > >= == !=   and or not   true false
  cond ? a : b
  функции: min max round ceil floor abs sqrt if clamp roundup
"""
from __future__ import annotations

import math
import re
from dataclasses import dataclass
from typing import Any, Callable

MAX_LEN = 1000
MAX_DEPTH = 60


class ExprError(ValueError):
    """Ошибка в формуле: текст понятен владельцу калькулятора."""


# ------------------------------------------------------------------ токены
_TOKEN_RE = re.compile(
    r"\s*(?:"
    r"(?P<num>\d+(?:\.\d+)?|\.\d+)"
    r"|(?P<str>'[^']*'|\"[^\"]*\")"
    r"|(?P<name>[A-Za-z_][A-Za-z0-9_]*)"
    r"|(?P<op><=|>=|==|!=|&&|\|\||[-+*/%^()<>?:,!])"
    r")"
)


@dataclass
class Tok:
    kind: str  # num str name op end
    value: Any
    pos: int


def tokenize(src: str) -> list[Tok]:
    if not isinstance(src, str):
        raise ExprError('Формула должна быть строкой')
    if len(src) > MAX_LEN:
        raise ExprError(f'Формула длиннее {MAX_LEN} символов')
    toks: list[Tok] = []
    i = 0
    n = len(src)
    while i < n:
        if src[i].isspace():
            i += 1
            continue
        m = _TOKEN_RE.match(src, i)
        if not m or m.end() == i:
            raise ExprError(f'Непонятный символ «{src[i]}» в позиции {i + 1}')
        start = m.start(m.lastgroup)
        kind = m.lastgroup
        text = m.group(kind)
        if kind == 'num':
            toks.append(Tok('num', float(text), start))
        elif kind == 'str':
            toks.append(Tok('str', text[1:-1], start))
        elif kind == 'name':
            toks.append(Tok('name', text, start))
        else:
            text = {'&&': 'and', '||': 'or', '!': 'not'}.get(text, text)
            toks.append(Tok('op', text, start))
        i = m.end()
    toks.append(Tok('end', None, n))
    return toks


# ------------------------------------------------------------------ AST
# Узлы — кортежи: ('num', v) ('str', v) ('var', name) ('un', op, a)
# ('bin', op, a, b) ('tern', c, a, b) ('call', name, [args])

FUNCS: dict[str, tuple[int, int]] = {  # имя -> (мин. аргументов, макс.)
    'min': (1, 50), 'max': (1, 50), 'round': (1, 2), 'ceil': (1, 1), 'floor': (1, 1),
    'abs': (1, 1), 'sqrt': (1, 1), 'if': (3, 3), 'clamp': (3, 3), 'roundup': (2, 2),
}
KEYWORDS = {'and', 'or', 'not', 'true', 'false'}

_BIN_PREC = {
    'or': 2, 'and': 3,
    '<': 5, '<=': 5, '>': 5, '>=': 5, '==': 5, '!=': 5,
    '+': 6, '-': 6, '*': 7, '/': 7, '%': 7, '^': 9,
}


class _Parser:
    def __init__(self, toks: list[Tok]):
        self.toks = toks
        self.i = 0
        self.depth = 0

    def peek(self) -> Tok:
        return self.toks[self.i]

    def next(self) -> Tok:
        t = self.toks[self.i]
        self.i += 1
        return t

    def expect(self, value: str) -> None:
        t = self.next()
        if t.kind != 'op' or t.value != value:
            raise ExprError(f'Ожидалось «{value}» в позиции {t.pos + 1}')

    def parse(self):
        if self.peek().kind == 'end':
            raise ExprError('Пустая формула')
        node = self.expr(0)
        t = self.peek()
        if t.kind != 'end':
            raise ExprError(f'Лишний фрагмент в позиции {t.pos + 1}')
        return node

    def expr(self, min_prec: int):
        self.depth += 1
        if self.depth > MAX_DEPTH:
            raise ExprError('Слишком сложная формула')
        left = self.prefix()
        while True:
            t = self.peek()
            op = t.value if t.kind in ('op', 'name') else None
            if op == '?' and min_prec <= 1:
                self.next()
                a = self.expr(0)
                self.expect(':')
                b = self.expr(1)
                left = ('tern', left, a, b)
                continue
            prec = _BIN_PREC.get(op) if op is not None else None
            if prec is None or prec < min_prec:
                break
            if t.kind == 'name' and op not in ('and', 'or'):
                break
            self.next()
            right = self.expr(prec if op == '^' else prec + 1)
            left = ('bin', op, left, right)
        self.depth -= 1
        return left

    def prefix(self):
        t = self.next()
        if t.kind == 'num':
            return ('num', t.value)
        if t.kind == 'str':
            return ('str', t.value)
        if t.kind == 'op' and t.value == '(':
            node = self.expr(0)
            self.expect(')')
            return node
        if t.kind == 'op' and t.value in ('-', '+'):
            return ('un', t.value, self.expr(8))
        if (t.kind == 'op' and t.value == 'not') or (t.kind == 'name' and t.value == 'not'):
            return ('un', 'not', self.expr(4))
        if t.kind == 'name':
            name = t.value
            if name == 'true':
                return ('num', 1.0)
            if name == 'false':
                return ('num', 0.0)
            if name in ('and', 'or'):
                raise ExprError(f'Неожиданное «{name}» в позиции {t.pos + 1}')
            nt = self.peek()
            if nt.kind == 'op' and nt.value == '(':
                if name not in FUNCS:
                    raise ExprError(f'Неизвестная функция: {name}')
                self.next()
                args = []
                if not (self.peek().kind == 'op' and self.peek().value == ')'):
                    while True:
                        args.append(self.expr(0))
                        if self.peek().kind == 'op' and self.peek().value == ',':
                            self.next()
                            continue
                        break
                self.expect(')')
                lo, hi = FUNCS[name]
                if not lo <= len(args) <= hi:
                    raise ExprError(f'Функция {name}: неверное число аргументов')
                return ('call', name, args)
            return ('var', name)
        if t.kind == 'end':
            raise ExprError('Формула оборвалась')
        raise ExprError(f'Неожиданное «{t.value}» в позиции {t.pos + 1}')


_cache: dict[str, Any] = {}


def parse(src: str):
    """Разбирает формулу в дерево (с кэшем)."""
    key = src
    if key in _cache:
        return _cache[key]
    node = _Parser(tokenize(src)).parse()
    if len(_cache) > 5000:
        _cache.clear()
    _cache[key] = node
    return node


def variables(src: str) -> set[str]:
    """Имена переменных, на которые ссылается формула."""
    out: set[str] = set()

    def walk(n):
        k = n[0]
        if k == 'var':
            out.add(n[1])
        elif k == 'un':
            walk(n[2])
        elif k == 'bin':
            walk(n[2]); walk(n[3])
        elif k == 'tern':
            walk(n[1]); walk(n[2]); walk(n[3])
        elif k == 'call':
            for a in n[2]:
                walk(a)

    walk(parse(src))
    return out


# ------------------------------------------------------------------ вычисление
def round_half_up(x: float, digits: int = 0) -> float:
    """Округление «как в школе» (0.5 вверх по модулю), одинаково с JS-версией."""
    f = 10.0 ** digits
    v = math.floor(abs(x) * f + 0.5 + 1e-9) / f
    return math.copysign(v, x) if v else 0.0


def _num(v, what='значение') -> float:
    if isinstance(v, bool):
        return 1.0 if v else 0.0
    if isinstance(v, (int, float)):
        return float(v)
    raise ExprError(f'Ожидалось число, а получено «{v}» ({what})')


def _truthy(v) -> bool:
    if isinstance(v, str):
        return v != ''
    return _num(v) != 0


def _eq(a, b) -> bool:
    if isinstance(a, str) or isinstance(b, str):
        return str(a) == str(b) if (isinstance(a, str) and isinstance(b, str)) else False
    return abs(_num(a) - _num(b)) < 1e-9


def _call(name: str, args: list) -> float:
    if name == 'min':
        return min(_num(a) for a in args)
    if name == 'max':
        return max(_num(a) for a in args)
    if name == 'round':
        d = int(_num(args[1])) if len(args) > 1 else 0
        return round_half_up(_num(args[0]), d)
    if name == 'ceil':
        return float(math.ceil(_num(args[0]) - 1e-9))
    if name == 'floor':
        return float(math.floor(_num(args[0]) + 1e-9))
    if name == 'abs':
        return abs(_num(args[0]))
    if name == 'sqrt':
        x = _num(args[0])
        if x < 0:
            raise ExprError('Корень из отрицательного числа')
        return math.sqrt(x)
    if name == 'clamp':
        x, lo, hi = (_num(a) for a in args)
        return max(lo, min(hi, x))
    if name == 'roundup':
        x, step = _num(args[0]), _num(args[1])
        if step <= 0:
            raise ExprError('roundup: шаг должен быть больше нуля')
        return math.ceil(x / step - 1e-9) * step
    raise ExprError(f'Неизвестная функция: {name}')  # pragma: no cover


def _eval(n, ctx: dict):
    k = n[0]
    if k == 'num' or k == 'str':
        return n[1]
    if k == 'var':
        name = n[1]
        if name not in ctx:
            raise ExprError(f'Неизвестная переменная: {name}')
        v = ctx[name]
        if isinstance(v, bool):
            return 1.0 if v else 0.0
        return v
    if k == 'un':
        op, a = n[1], _eval(n[2], ctx)
        if op == '-':
            return -_num(a)
        if op == '+':
            return _num(a)
        return 0.0 if _truthy(a) else 1.0
    if k == 'tern':
        return _eval(n[2], ctx) if _truthy(_eval(n[1], ctx)) else _eval(n[3], ctx)
    if k == 'call':
        name, args = n[1], n[2]
        if name == 'if':  # ленивое вычисление
            return _eval(args[1], ctx) if _truthy(_eval(args[0], ctx)) else _eval(args[2], ctx)
        return _call(name, [_eval(a, ctx) for a in args])
    # bin
    op = n[1]
    if op == 'and':
        return 1.0 if (_truthy(_eval(n[2], ctx)) and _truthy(_eval(n[3], ctx))) else 0.0
    if op == 'or':
        return 1.0 if (_truthy(_eval(n[2], ctx)) or _truthy(_eval(n[3], ctx))) else 0.0
    a, b = _eval(n[2], ctx), _eval(n[3], ctx)
    if op == '==':
        return 1.0 if _eq(a, b) else 0.0
    if op == '!=':
        return 0.0 if _eq(a, b) else 1.0
    x, y = _num(a, op), _num(b, op)
    if op == '+':
        return x + y
    if op == '-':
        return x - y
    if op == '*':
        return x * y
    if op == '/':
        if y == 0:
            raise ExprError('Деление на ноль')
        return x / y
    if op == '%':
        if y == 0:
            raise ExprError('Деление на ноль')
        return math.fmod(x, y)
    if op == '^':
        try:
            r = x ** y
        except (OverflowError, ZeroDivisionError):
            raise ExprError('Слишком большое число') from None
        if isinstance(r, complex):
            raise ExprError('Степень дала комплексное число')
        return r
    if op == '<':
        return 1.0 if x < y else 0.0
    if op == '<=':
        return 1.0 if x <= y + 1e-12 else 0.0
    if op == '>':
        return 1.0 if x > y else 0.0
    if op == '>=':
        return 1.0 if x >= y - 1e-12 else 0.0
    raise ExprError(f'Неизвестная операция {op}')  # pragma: no cover


def evaluate(src: str | int | float, ctx: dict) -> Any:
    """Вычисляет формулу. Число или строку можно передать и не строкой."""
    if isinstance(src, bool):
        return 1.0 if src else 0.0
    if isinstance(src, (int, float)):
        return float(src)
    v = _eval(parse(src), ctx)
    if isinstance(v, float) and (math.isnan(v) or math.isinf(v)):
        raise ExprError('Результат не является числом')
    return v


def evaluate_number(src, ctx: dict) -> float:
    return _num(evaluate(src, ctx), 'результат формулы')


Validator = Callable[[str], None]

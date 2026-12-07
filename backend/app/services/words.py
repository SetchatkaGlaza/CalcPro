"""Сумма прописью для КП и калькулятора НДС: «Сто двадцать пять тысяч рублей 00 копеек».

Целая часть пишется словами через num2words, копейки цифрами (так принято в
счетах и договорах). Фронтенд повторяет логику в frontend/src/engine/words.ts,
совпадение проверяется общим набором примеров (tests/data/words_cases.json).
"""
from __future__ import annotations

from decimal import ROUND_HALF_UP, Decimal

from num2words import num2words


def plural(n: int, one: str, few: str, many: str) -> str:
    n = abs(n) % 100
    if 11 <= n <= 19:
        return many
    n %= 10
    if n == 1:
        return one
    if 2 <= n <= 4:
        return few
    return many


def rubles_in_words(amount: float | int | str | Decimal) -> str:
    d = Decimal(str(amount)).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)
    neg = d < 0
    d = abs(d)
    rub = int(d)
    kop = int((d - rub) * 100)
    words = num2words(rub, lang='ru')
    text = f'{words} {plural(rub, "рубль", "рубля", "рублей")} {kop:02d} {plural(kop, "копейка", "копейки", "копеек")}'
    if neg:
        text = 'минус ' + text
    return text[0].upper() + text[1:]

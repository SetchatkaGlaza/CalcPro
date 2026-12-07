"""Сумма прописью."""
import pytest

from app.services.words import plural, rubles_in_words


@pytest.mark.parametrize("amount,text", [
    (0, "Ноль рублей 00 копеек"),
    (1, "Один рубль 00 копеек"),
    (2.5, "Два рубля 50 копеек"),
    (11.11, "Одиннадцать рублей 11 копеек"),
    (21.01, "Двадцать один рубль 01 копейка"),
    (1121, "Одна тысяча сто двадцать один рубль 00 копеек"),
    (22540.98, "Двадцать две тысячи пятьсот сорок рублей 98 копеек"),
    (8274300, "Восемь миллионов двести семьдесят четыре тысячи триста рублей 00 копеек"),
    (-5, "Минус пять рублей 00 копеек"),
])
def test_rubles_in_words(amount, text):
    assert rubles_in_words(amount) == text


def test_kopecks_rounding():
    assert rubles_in_words(2.005) == "Два рубля 01 копейка"
    assert rubles_in_words("10.999") == "Одиннадцать рублей 00 копеек"


@pytest.mark.parametrize("n,expected", [(1, "a"), (2, "b"), (5, "c"), (11, "c"), (14, "c"), (21, "a"), (104, "b")])
def test_plural(n, expected):
    assert plural(n, "a", "b", "c") == expected

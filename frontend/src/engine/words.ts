/**
 * Сумма прописью: «Сто двадцать пять тысяч рублей 00 копеек».
 * Повторяет backend/app/services/words.py (num2words), сверяется по tests/data/words_cases.json.
 */
const ONES_M = ["", "один", "два", "три", "четыре", "пять", "шесть", "семь", "восемь", "девять"];
const ONES_F = ["", "одна", "две", "три", "четыре", "пять", "шесть", "семь", "восемь", "девять"];
const TEENS = ["десять", "одиннадцать", "двенадцать", "тринадцать", "четырнадцать", "пятнадцать",
  "шестнадцать", "семнадцать", "восемнадцать", "девятнадцать"];
const TENS = ["", "", "двадцать", "тридцать", "сорок", "пятьдесят", "шестьдесят", "семьдесят", "восемьдесят", "девяносто"];
const HUNDREDS = ["", "сто", "двести", "триста", "четыреста", "пятьсот", "шестьсот", "семьсот", "восемьсот", "девятьсот"];
// [один, два-четыре, много], женский род
const SCALES: [string, string, string, boolean][] = [
  ["", "", "", false],
  ["тысяча", "тысячи", "тысяч", true],
  ["миллион", "миллиона", "миллионов", false],
  ["миллиард", "миллиарда", "миллиардов", false],
  ["триллион", "триллиона", "триллионов", false],
];

export function plural(n: number, one: string, few: string, many: string): string {
  n = Math.abs(n) % 100;
  if (n >= 11 && n <= 19) return many;
  n %= 10;
  if (n === 1) return one;
  if (n >= 2 && n <= 4) return few;
  return many;
}

function triad(n: number, female: boolean): string[] {
  const out: string[] = [];
  const h = Math.floor(n / 100), t = Math.floor((n % 100) / 10), o = n % 10;
  if (h) out.push(HUNDREDS[h]);
  if (t === 1) out.push(TEENS[o]);
  else {
    if (t) out.push(TENS[t]);
    if (o) out.push((female ? ONES_F : ONES_M)[o]);
  }
  return out;
}

export function intInWords(n: number): string {
  if (n === 0) return "ноль";
  const parts: string[] = [];
  let i = 0;
  while (n > 0) {
    const chunk = n % 1000;
    if (chunk) {
      const [one, few, many, female] = SCALES[i];
      const words = triad(chunk, female);
      if (i > 0) words.push(plural(chunk, one, few, many));
      parts.unshift(words.join(" "));
    }
    n = Math.floor(n / 1000);
    i++;
  }
  return parts.join(" ");
}

export function rublesInWords(amount: number): string {
  const cents = Math.round(Math.abs(amount) * 100 + 1e-6);
  const neg = amount < 0 && cents > 0;
  const rub = Math.floor(cents / 100);
  const kop = cents % 100;
  let text = `${intInWords(rub)} ${plural(rub, "рубль", "рубля", "рублей")} ${String(kop).padStart(2, "0")} ${plural(kop, "копейка", "копейки", "копеек")}`;
  if (neg) text = "минус " + text;
  return text[0].toUpperCase() + text.slice(1);
}

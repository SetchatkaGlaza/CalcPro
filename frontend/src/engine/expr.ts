/**
 * Безопасный вычислитель формул (без eval). Копия backend/app/engine/expr.py:
 * та же грамматика и те же правила округления, общие тест-кейсы в
 * backend/tests/data/expr_cases.json проверяются и pytest, и vitest.
 */
export class ExprError extends Error {}

export type Value = number | string;
export type Ctx = Record<string, Value | boolean>;

type Tok = { kind: "num" | "str" | "name" | "op" | "end"; value: any; pos: number };
type Node =
  | ["num", number]
  | ["str", string]
  | ["var", string]
  | ["un", string, Node]
  | ["bin", string, Node, Node]
  | ["tern", Node, Node, Node]
  | ["call", string, Node[]];

const MAX_LEN = 1000;
const MAX_DEPTH = 60;

export const FUNCS: Record<string, [number, number]> = {
  min: [1, 50], max: [1, 50], round: [1, 2], ceil: [1, 1], floor: [1, 1],
  abs: [1, 1], sqrt: [1, 1], if: [3, 3], clamp: [3, 3], roundup: [2, 2],
};

const BIN_PREC: Record<string, number> = {
  or: 2, and: 3, "<": 5, "<=": 5, ">": 5, ">=": 5, "==": 5, "!=": 5,
  "+": 6, "-": 6, "*": 7, "/": 7, "%": 7, "^": 9,
};

const TOKEN_RE =
  /\s*(?:(\d+(?:\.\d+)?|\.\d+)|('[^']*'|"[^"]*")|([A-Za-z_][A-Za-z0-9_]*)|(<=|>=|==|!=|&&|\|\||[-+*/%^()<>?:,!]))/y;

export function tokenize(src: string): Tok[] {
  if (typeof src !== "string") throw new ExprError("Формула должна быть строкой");
  if (src.length > MAX_LEN) throw new ExprError(`Формула длиннее ${MAX_LEN} символов`);
  const toks: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    if (/\s/.test(src[i])) { i++; continue; }
    TOKEN_RE.lastIndex = i;
    const m = TOKEN_RE.exec(src);
    if (!m || TOKEN_RE.lastIndex === i) throw new ExprError(`Непонятный символ «${src[i]}» в позиции ${i + 1}`);
    const start = m.index + m[0].length - (m[1] ?? m[2] ?? m[3] ?? m[4]).length;
    if (m[1] !== undefined) toks.push({ kind: "num", value: parseFloat(m[1]), pos: start });
    else if (m[2] !== undefined) toks.push({ kind: "str", value: m[2].slice(1, -1), pos: start });
    else if (m[3] !== undefined) toks.push({ kind: "name", value: m[3], pos: start });
    else {
      const t = ({ "&&": "and", "||": "or", "!": "not" } as Record<string, string>)[m[4]] ?? m[4];
      toks.push({ kind: "op", value: t, pos: start });
    }
    i = TOKEN_RE.lastIndex;
  }
  toks.push({ kind: "end", value: null, pos: src.length });
  return toks;
}

class Parser {
  i = 0;
  depth = 0;
  constructor(private toks: Tok[]) {}
  peek() { return this.toks[this.i]; }
  next() { return this.toks[this.i++]; }
  expect(v: string) {
    const t = this.next();
    if (t.kind !== "op" || t.value !== v) throw new ExprError(`Ожидалось «${v}» в позиции ${t.pos + 1}`);
  }
  parse(): Node {
    if (this.peek().kind === "end") throw new ExprError("Пустая формула");
    const n = this.expr(0);
    const t = this.peek();
    if (t.kind !== "end") throw new ExprError(`Лишний фрагмент в позиции ${t.pos + 1}`);
    return n;
  }
  expr(minPrec: number): Node {
    if (++this.depth > MAX_DEPTH) throw new ExprError("Слишком сложная формула");
    let left = this.prefix();
    for (;;) {
      const t = this.peek();
      const op = t.kind === "op" || t.kind === "name" ? (t.value as string) : null;
      if (op === "?" && minPrec <= 1) {
        this.next();
        const a = this.expr(0);
        this.expect(":");
        const b = this.expr(1);
        left = ["tern", left, a, b];
        continue;
      }
      const prec = op !== null ? BIN_PREC[op] : undefined;
      if (prec === undefined || prec < minPrec) break;
      if (t.kind === "name" && op !== "and" && op !== "or") break;
      this.next();
      const right = this.expr(op === "^" ? prec : prec + 1);
      left = ["bin", op!, left, right];
    }
    this.depth--;
    return left;
  }
  prefix(): Node {
    const t = this.next();
    if (t.kind === "num") return ["num", t.value];
    if (t.kind === "str") return ["str", t.value];
    if (t.kind === "op" && t.value === "(") {
      const n = this.expr(0);
      this.expect(")");
      return n;
    }
    if (t.kind === "op" && (t.value === "-" || t.value === "+")) return ["un", t.value, this.expr(8)];
    if ((t.kind === "op" || t.kind === "name") && t.value === "not") return ["un", "not", this.expr(4)];
    if (t.kind === "name") {
      const name = t.value as string;
      if (name === "true") return ["num", 1];
      if (name === "false") return ["num", 0];
      if (name === "and" || name === "or") throw new ExprError(`Неожиданное «${name}» в позиции ${t.pos + 1}`);
      const nt = this.peek();
      if (nt.kind === "op" && nt.value === "(") {
        if (!(name in FUNCS)) throw new ExprError(`Неизвестная функция: ${name}`);
        this.next();
        const args: Node[] = [];
        if (!(this.peek().kind === "op" && this.peek().value === ")")) {
          for (;;) {
            args.push(this.expr(0));
            if (this.peek().kind === "op" && this.peek().value === ",") { this.next(); continue; }
            break;
          }
        }
        this.expect(")");
        const [lo, hi] = FUNCS[name];
        if (args.length < lo || args.length > hi) throw new ExprError(`Функция ${name}: неверное число аргументов`);
        return ["call", name, args];
      }
      return ["var", name];
    }
    if (t.kind === "end") throw new ExprError("Формула оборвалась");
    throw new ExprError(`Неожиданное «${t.value}» в позиции ${t.pos + 1}`);
  }
}

const cache = new Map<string, Node>();
export function parse(src: string): Node {
  const hit = cache.get(src);
  if (hit) return hit;
  const n = new Parser(tokenize(src)).parse();
  if (cache.size > 5000) cache.clear();
  cache.set(src, n);
  return n;
}

export function variables(src: string): Set<string> {
  const out = new Set<string>();
  const walk = (n: Node): void => {
    switch (n[0]) {
      case "var": out.add(n[1]); break;
      case "un": walk(n[2]); break;
      case "bin": walk(n[2]); walk(n[3]); break;
      case "tern": walk(n[1]); walk(n[2]); walk(n[3]); break;
      case "call": n[2].forEach(walk); break;
    }
  };
  walk(parse(src));
  return out;
}

export function roundHalfUp(x: number, digits = 0): number {
  const f = 10 ** digits;
  const v = Math.floor(Math.abs(x) * f + 0.5 + 1e-9) / f;
  return v === 0 ? 0 : Math.sign(x) * v;
}

function num(v: unknown, what = "значение"): number {
  if (typeof v === "boolean") return v ? 1 : 0;
  if (typeof v === "number") return v;
  throw new ExprError(`Ожидалось число, а получено «${String(v)}» (${what})`);
}
const truthy = (v: unknown) => (typeof v === "string" ? v !== "" : num(v) !== 0);
function eq(a: unknown, b: unknown): boolean {
  if (typeof a === "string" || typeof b === "string") return typeof a === "string" && typeof b === "string" && a === b;
  return Math.abs(num(a) - num(b)) < 1e-9;
}

function call(name: string, args: Value[]): number {
  const n = args.map((a) => num(a));
  switch (name) {
    case "min": return Math.min(...n);
    case "max": return Math.max(...n);
    case "round": return roundHalfUp(n[0], n.length > 1 ? Math.trunc(n[1]) : 0);
    case "ceil": return Math.ceil(n[0] - 1e-9);
    case "floor": return Math.floor(n[0] + 1e-9);
    case "abs": return Math.abs(n[0]);
    case "sqrt":
      if (n[0] < 0) throw new ExprError("Корень из отрицательного числа");
      return Math.sqrt(n[0]);
    case "clamp": return Math.max(n[1], Math.min(n[2], n[0]));
    case "roundup":
      if (n[1] <= 0) throw new ExprError("roundup: шаг должен быть больше нуля");
      return Math.ceil(n[0] / n[1] - 1e-9) * n[1];
  }
  throw new ExprError(`Неизвестная функция: ${name}`);
}

function ev(n: Node, ctx: Ctx): Value {
  switch (n[0]) {
    case "num": case "str": return n[1];
    case "var": {
      if (!(n[1] in ctx)) throw new ExprError(`Неизвестная переменная: ${n[1]}`);
      const v = ctx[n[1]];
      return typeof v === "boolean" ? (v ? 1 : 0) : v;
    }
    case "un": {
      const a = ev(n[2], ctx);
      if (n[1] === "-") return -num(a);
      if (n[1] === "+") return num(a);
      return truthy(a) ? 0 : 1;
    }
    case "tern": return truthy(ev(n[1], ctx)) ? ev(n[2], ctx) : ev(n[3], ctx);
    case "call": {
      const [, name, args] = n;
      if (name === "if") return truthy(ev(args[0], ctx)) ? ev(args[1], ctx) : ev(args[2], ctx);
      return call(name, args.map((a) => ev(a, ctx)));
    }
    case "bin": {
      const op = n[1];
      if (op === "and") return truthy(ev(n[2], ctx)) && truthy(ev(n[3], ctx)) ? 1 : 0;
      if (op === "or") return truthy(ev(n[2], ctx)) || truthy(ev(n[3], ctx)) ? 1 : 0;
      const a = ev(n[2], ctx), b = ev(n[3], ctx);
      if (op === "==") return eq(a, b) ? 1 : 0;
      if (op === "!=") return eq(a, b) ? 0 : 1;
      const x = num(a, op), y = num(b, op);
      switch (op) {
        case "+": return x + y;
        case "-": return x - y;
        case "*": return x * y;
        case "/": if (y === 0) throw new ExprError("Деление на ноль"); return x / y;
        case "%": if (y === 0) throw new ExprError("Деление на ноль"); return x % y;
        case "^": {
          const r = x ** y;
          if (Number.isNaN(r)) throw new ExprError("Степень дала комплексное число");
          if (!Number.isFinite(r)) throw new ExprError("Слишком большое число");
          return r;
        }
        case "<": return x < y ? 1 : 0;
        case "<=": return x <= y + 1e-12 ? 1 : 0;
        case ">": return x > y ? 1 : 0;
        case ">=": return x >= y - 1e-12 ? 1 : 0;
      }
    }
  }
  throw new ExprError("Неизвестная операция");
}

export function evaluate(src: string | number | boolean, ctx: Ctx): Value {
  if (typeof src === "boolean") return src ? 1 : 0;
  if (typeof src === "number") return src;
  const v = ev(parse(src), ctx);
  if (typeof v === "number" && !Number.isFinite(v)) throw new ExprError("Результат не является числом");
  return v;
}

export const evaluateNumber = (src: string | number | boolean, ctx: Ctx) => num(evaluate(src, ctx), "результат формулы");

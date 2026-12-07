/**
 * Движок калькулятора для живого пересчёта в браузере.
 * Зеркало backend/app/engine/compute.py: итог в браузере и в PDF совпадает до рубля
 * (проверяется на общей фикстуре backend/tests/data/compute_cases.json).
 * Окончательную цену для КП всё равно считает сервер.
 */
import { ExprError, evaluate, evaluateNumber, roundHalfUp, type Ctx } from "./expr";
import type { Config, Field, Result, ResultLine } from "./types";

export const CHOICE = new Set(["cards", "select"]);
export const NUMERIC = new Set(["slider", "number"]);
const DEFAULT_GROUPS: Record<string, string> = { materials: "Материалы", work: "Работа", delivery: "Доставка" };

export function* iterFields(cfg: Config): Generator<Field> {
  for (const s of cfg.steps ?? []) for (const f of s.fields ?? []) yield f;
}

export function fmtNum(v: unknown, digits = 2, fixed = false): string {
  if (typeof v === "string") return v;
  let x = roundHalfUp(typeof v === "boolean" ? (v ? 1 : 0) : Number(v), digits);
  const neg = x < 0;
  x = Math.abs(x);
  let whole = Math.floor(x + 1e-9);
  let frac = roundHalfUp(x - whole, digits);
  if (frac >= 1) { whole += 1; frac = 0; }
  let s = String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0");
  if (digits > 0 && (frac > 0 || fixed)) {
    let fs = frac.toFixed(digits).slice(2);
    if (!fixed) fs = fs.replace(/0+$/, "");
    if (fs) s += "," + fs;
  }
  return (neg ? "-" : "") + s;
}

export function renderTemplate(text: string, ctx: Ctx): string {
  return (text ?? "").replace(/\{([A-Za-z_][A-Za-z0-9_]*)\}/g, (m, k) => (k in ctx ? fmtNum(ctx[k]) : m));
}

export function normalizeInputs(cfg: Config, raw: Record<string, any> = {}): Record<string, any> {
  const out: Record<string, any> = {};
  for (const f of iterFields(cfg)) {
    const v = raw?.[f.id];
    if (CHOICE.has(f.type)) {
      const values = (f.options ?? []).map((o) => String(o.value));
      const def = String(f.default ?? values[0] ?? "");
      out[f.id] = v !== undefined && v !== null && values.includes(String(v)) ? String(v) : def;
    } else if (NUMERIC.has(f.type)) {
      const lo = Number(f.min ?? 0), hi = Number(f.max ?? 1e9);
      const def = Number(f.default ?? lo);
      let x = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
      if (!Number.isFinite(x)) x = def;
      x = Math.max(lo, Math.min(hi, x));
      const step = Number(f.step ?? 0) || 0;
      if (step > 0) {
        x = lo + roundHalfUp((x - lo) / step) * step;
        x = Math.max(lo, Math.min(hi, Math.round(x * 1e6) / 1e6));
      }
      out[f.id] = x;
    } else if (f.type === "checkbox") {
      if (v === undefined || v === null) out[f.id] = Boolean(f.default ?? false);
      else if (typeof v === "string") out[f.id] = ["1", "true", "yes", "on", "да"].includes(v.trim().toLowerCase());
      else out[f.id] = Boolean(v);
    }
  }
  return out;
}

export function buildContext(cfg: Config, inputs: Record<string, any>): Ctx {
  const ctx: Ctx = {};
  for (const p of cfg.params ?? []) ctx[p.key] = Number(p.value ?? 0);
  for (const f of iterFields(cfg)) {
    const v = inputs[f.id];
    if (CHOICE.has(f.type)) {
      ctx[f.id] = v;
      const opt = (f.options ?? []).find((o) => String(o.value) === v);
      ctx[`${f.id}_label`] = opt?.label ?? "";
      const keys = new Set<string>();
      for (const o of f.options ?? []) Object.keys(o.data ?? {}).forEach((k) => keys.add(k));
      for (const k of keys) {
        const val = opt ? (opt.data ?? {})[k] ?? 0 : 0;
        ctx[`${f.id}_${k}`] = typeof val === "number" ? val : val;
      }
    } else if (f.type === "checkbox") ctx[f.id] = v ? 1 : 0;
    else ctx[f.id] = Number(v);
  }
  for (const c of cfg.calc ?? []) {
    try {
      ctx[c.key] = evaluate(c.formula, ctx);
    } catch (e) {
      throw new ExprError(`Расчёт «${c.label || c.key}»: ${(e as Error).message}`);
    }
  }
  return ctx;
}

export function compute(cfg: Config, rawInputs: Record<string, any> = {}): Result & { ctx: Ctx } {
  const inputs = normalizeInputs(cfg, rawInputs);
  const ctx = buildContext(cfg, inputs);
  const groupsCfg: Record<string, string> = { ...(cfg.groups ?? {}) };
  for (const [k, v] of Object.entries(DEFAULT_GROUPS)) if (!(k in groupsCfg)) groupsCfg[k] = v;

  const lines: ResultLine[] = [];
  for (const ln of cfg.lines ?? []) {
    const label = ln.title || ln.key;
    let qty: number, price: number;
    try {
      if (ln.when !== undefined && String(ln.when).trim() && !evaluateNumber(ln.when, ctx)) continue;
      qty = evaluateNumber(ln.qty ?? 1, ctx);
      price = evaluateNumber(ln.price ?? 0, ctx);
    } catch (e) {
      throw new ExprError(`Строка «${label}»: ${(e as Error).message}`);
    }
    qty = roundHalfUp(qty, 3);
    price = roundHalfUp(price, 2);
    const amount = roundHalfUp(qty * price, 0);
    if (qty <= 0 || amount === 0) continue;
    lines.push({ key: ln.key, group: ln.group ?? "materials", title: renderTemplate(label, ctx), qty, unit: ln.unit ?? "шт", price, amount });
  }
  const groups = Object.entries(groupsCfg)
    .map(([key, title]) => ({ key, title, amount: lines.filter((x) => x.group === key).reduce((s, x) => s + x.amount, 0) }))
    .filter((g) => g.amount);
  const subtotal = lines.reduce((s, x) => s + x.amount, 0);

  const t = cfg.total ?? {};
  let discountPct = 0, discountTitle = "";
  if (t.discount) {
    discountPct = Math.max(0, Math.min(90, evaluateNumber(t.discount, ctx)));
    discountTitle = renderTemplate(t.discount_title ?? "Скидка {discount_pct}%", { ...ctx, discount_pct: discountPct });
  }
  const discount = roundHalfUp((subtotal * discountPct) / 100, 0);
  let total = subtotal - discount;
  const step = Number(t.round ?? 0) || 0;
  if (step > 0 && total > 0) total = roundHalfUp(total / step) * step;
  const minTotal = t.min !== undefined && t.min !== "" ? evaluateNumber(t.min, ctx) : 0;
  const minApplied = lines.length > 0 && total < minTotal;
  if (minApplied) total = minTotal;

  let vat: Result["vat"] = null;
  if (cfg.vat?.rate) {
    const rate = Number(cfg.vat.rate);
    vat = { rate, included: cfg.vat.included ?? true, amount: roundHalfUp((total * rate) / (100 + rate), 2) };
  }

  const sctx: Ctx = { ...ctx, total, subtotal };
  const summary: Result["summary"] = [];
  for (const s of cfg.summary ?? []) {
    let val: number | string;
    try {
      val = evaluate(s.formula, sctx);
    } catch (e) {
      throw new ExprError(`Показатель «${s.label}»: ${(e as Error).message}`);
    }
    if (s.when && !evaluateNumber(s.when, sctx)) continue;
    const text = typeof val === "string" ? val : fmtNum(val, s.digits ?? 0, Boolean(s.fixed));
    summary.push({ key: s.key ?? "", label: renderTemplate(s.label, sctx), value: val, text: `${text} ${s.unit ?? ""}`.trim() });
  }

  return {
    inputs, lines, groups, subtotal, discount, discount_pct: discountPct, discount_title: discountTitle,
    total, min_applied: minApplied, vat, summary, currency: cfg.currency ?? "₽", ctx,
  };
}

/** Показывать ли поле: show_if считается по полному контексту (с промежуточными расчётами). */
export function fieldVisible(f: Field, ctx: Ctx): boolean {
  if (!f.show_if) return true;
  try {
    return Boolean(evaluateNumber(f.show_if, ctx));
  } catch {
    return true;
  }
}

/** Значок цены у варианта или галочки: «+84 000 ₽», «128 ₽/кг». */
export function badgeText(formula: string | undefined, ctx: Ctx, unit = "₽", data?: Record<string, any>): string | null {
  if (!formula) return null;
  try {
    const local: Ctx = { ...ctx };
    for (const [k, v] of Object.entries(data ?? {})) local[`opt_${k}`] = v;
    const v = evaluateNumber(formula, local);
    return `${fmtNum(v, v < 100 && v % 1 ? 2 : 0)} ${unit}`;
  } catch {
    return null;
  }
}

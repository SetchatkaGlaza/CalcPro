import { CHOICE } from "../engine/compute";
import { parse, variables } from "../engine/expr";
import type { Config } from "../engine/types";

/** Переменные, доступные в формулах: параметры, поля, данные вариантов, промежуточные расчёты. */
export function knownVars(cfg: Config) {
  const groups: { title: string; items: { name: string; hint: string }[] }[] = [];
  groups.push({ title: "Цены и коэффициенты", items: (cfg.params ?? []).map((p) => ({ name: p.key, hint: p.label })) });
  const fields: { name: string; hint: string }[] = [];
  for (const s of cfg.steps ?? []) for (const f of s.fields ?? []) {
    fields.push({ name: f.id, hint: f.label });
    if (CHOICE.has(f.type)) {
      fields.push({ name: `${f.id}_label`, hint: `${f.label}: подпись` });
      const keys = new Set<string>();
      (f.options ?? []).forEach((o) => Object.keys(o.data ?? {}).forEach((k) => keys.add(k)));
      keys.forEach((k) => fields.push({ name: `${f.id}_${k}`, hint: `${f.label}: ${k}` }));
    }
  }
  groups.push({ title: "Ответы клиента", items: fields });
  groups.push({ title: "Промежуточные расчёты", items: (cfg.calc ?? []).map((c) => ({ name: c.key, hint: c.label ?? "" })) });
  return groups;
}

export function checkFormula(src: unknown, scope: Set<string>): string | null {
  if (typeof src === "number") return null;
  if (typeof src !== "string" || !src.trim()) return "Пустая формула";
  try {
    parse(src);
    const unknown = [...variables(src)].filter((v) => !scope.has(v));
    return unknown.length ? `Неизвестные переменные: ${unknown.join(", ")}` : null;
  } catch (e: any) {
    return e.message;
  }
}

export function scopes(cfg: Config) {
  const base = new Set<string>();
  knownVars(cfg).slice(0, 2).forEach((g) => g.items.forEach((i) => base.add(i.name)));
  const calcScopes: Set<string>[] = [];
  const running = new Set(base);
  for (const c of cfg.calc ?? []) {
    calcScopes.push(new Set(running));
    running.add(c.key);
  }
  return { calcScopes, full: running, summary: new Set([...running, "total", "subtotal"]) };
}

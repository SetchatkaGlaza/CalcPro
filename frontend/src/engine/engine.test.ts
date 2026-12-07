import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { compute, normalizeInputs } from "./compute";
import { ExprError, evaluate } from "./expr";
import type { Config } from "./types";
import { rublesInWords } from "./words";

const data = (p: string) => JSON.parse(readFileSync(resolve(__dirname, "../../../backend", p), "utf-8"));
const exprCases = data("tests/data/expr_cases.json");
const computeCases = data("tests/data/compute_cases.json");
const wordsCases = data("tests/data/words_cases.json");
const demo = (slug: string): Config => data(`app/demos/${slug}.json`);

describe("формулы: общие кейсы с бэкендом", () => {
  for (const c of exprCases.ok) {
    it(c.expr, () => {
      const v = evaluate(c.expr, exprCases.ctx);
      if (typeof c.result === "string") expect(v).toBe(c.result);
      else expect(v as number).toBeCloseTo(c.result, 9);
    });
  }
  for (const c of exprCases.errors) {
    it(`ошибка: ${c.expr || "(пусто)"}`, () => {
      expect(() => evaluate(c.expr, exprCases.ctx)).toThrow(ExprError);
    });
  }
});

describe("расчёт совпадает с сервером до рубля", () => {
  computeCases.forEach((c: any, i: number) => {
    it(`${c.slug} #${i}`, () => {
      const r = compute(demo(c.slug), c.inputs);
      expect(r.total).toBe(c.total);
      expect(r.lines.map((x) => x.amount)).toEqual(c.amounts);
      r.summary.forEach((s, j) => expect(s.value as number).toBeCloseTo(c.summary[j], 6));
    });
  });
});

describe("сумма прописью совпадает с num2words", () => {
  it("все примеры", () => {
    for (const c of wordsCases) expect(rublesInWords(c.amount)).toBe(c.text);
  });
});

describe("нормализация ответов", () => {
  it("границы, шаг и варианты", () => {
    const n = normalizeInputs(demo("metal"), { width: 9999, height: 6.3, frame: "gold", mount: "да" });
    expect(n.width).toBe(36);
    expect(n.height).toBe(6.5);
    expect(n.frame).toBe("paint");
    expect(n.mount).toBe(true);
  });
});

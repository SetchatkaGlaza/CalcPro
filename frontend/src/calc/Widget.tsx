import { ArrowLeft, ArrowRight, Check, ClipboardCheck, Copy, FileText, RotateCcw } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "zustand";
import { compute, fieldVisible, fmtNum } from "../engine/compute";
import type { Config } from "../engine/types";
import { rublesInWords } from "../engine/words";
import { track } from "../lib/track";
import { FieldView } from "./fields";
import { AnimatedNumber } from "./AnimatedNumber";
import { QuoteForm } from "./QuoteForm";
import { createCalcStore } from "./store";
import { Summary } from "./Summary";

type Props = {
  cfg: Config;
  initial?: Record<string, any>;
  embedded?: boolean;     // во фрейме на чужом сайте
  preview?: boolean;      // предпросмотр в админке: события не отправляются
  header?: boolean;
};

export function CalcWidget({ cfg, initial, embedded, preview, header = true }: Props) {
  const storeRef = useRef<ReturnType<typeof createCalcStore> | null>(null);
  if (!storeRef.current) storeRef.current = createCalcStore(cfg, initial);
  const store = storeRef.current;
  const { inputs, step, maxStep, formOpen, set, go, openForm, reset } = useStore(store);
  const accent = cfg.theme?.accent ?? "#f97316";

  const calc = useMemo(() => {
    try {
      return { r: compute(cfg, inputs), err: "" };
    } catch (e: any) {
      return { r: null, err: e.message as string };
    }
  }, [cfg, inputs]);

  useEffect(() => track(cfg.slug, "view", 0, preview), [cfg.slug, preview]);

  const steps = cfg.steps ?? [];
  const simple = cfg.kind === "simple";
  const onQuote = () => {
    track(cfg.slug, "form", 0, preview);
    openForm(true);
    if (embedded) window.parent?.postMessage({ type: "calcpro:scroll", slug: cfg.slug }, "*");
  };
  const goStep = (i: number) => {
    go(i);
    if (i > 0 && i < steps.length) track(cfg.slug, "step", i, preview);
    if (i === steps.length) track(cfg.slug, "result", 0, preview);
    if (embedded) window.parent?.postMessage({ type: "calcpro:scroll", slug: cfg.slug }, "*");
  };

  if (!calc.r) {
    return <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-700"><b>Ошибка в настройках калькулятора.</b><br />{calc.err}</div>;
  }
  const r = calc.r;
  const ctx = r.ctx;

  return (
    <div className="cp relative" style={{ ["--accent" as any]: accent }}>
      {header && (
        <div className="mb-5">
          <h2 className="text-[26px] font-extrabold leading-tight tracking-tight text-slate-900 sm:text-[30px]">{cfg.title}</h2>
          {cfg.subtitle && <p className="mt-1.5 max-w-2xl text-[15px] text-slate-500">{cfg.subtitle}</p>}
        </div>
      )}
      {simple ? (
        <SimpleLayout cfg={cfg} r={r} inputs={inputs} set={(id, v) => { set(id, v); track(cfg.slug, "result", 0, preview); }} />
      ) : (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="min-w-0 rounded-3xl border border-slate-200 bg-white p-4 shadow-[var(--shadow-card)] sm:p-6">
            <Progress steps={steps.map((s) => s.title)} step={step} maxStep={maxStep} onGo={goStep} />
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={step} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.22, ease: [0.2, 0.7, 0.2, 1] }} className="mt-6">
                {step < steps.length ? (
                  <>
                    <div className="mb-5">
                      <div className="acc text-[12px] font-extrabold uppercase tracking-wider">Шаг {step + 1} из {steps.length}</div>
                      <h3 className="mt-0.5 text-[22px] font-extrabold tracking-tight text-slate-900">{steps[step].title}</h3>
                      {steps[step].hint && <p className="mt-0.5 text-sm text-slate-500">{steps[step].hint}</p>}
                    </div>
                    <div className="space-y-6">
                      {steps[step].fields.filter((f) => fieldVisible(f, ctx)).map((f) => (
                        <motion.div key={f.id} layout="position">
                          <FieldView f={f} value={inputs[f.id]} onChange={(v) => set(f.id, v)} ctx={ctx} />
                        </motion.div>
                      ))}
                    </div>
                  </>
                ) : (
                  <Review cfg={cfg} r={r} onQuote={onQuote} />
                )}
              </motion.div>
            </AnimatePresence>
            <div className="mt-7 flex items-center justify-between gap-3 border-t border-slate-100 pt-5">
              {step > 0 ? (
                <button onClick={() => goStep(step - 1)} className="flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-100"><ArrowLeft className="size-4" /> Назад</button>
              ) : <span />}
              {step < steps.length - 1 && (
                <button onClick={() => goStep(step + 1)} className="btn-acc flex items-center gap-2 rounded-xl px-5 py-3 text-[15px] font-extrabold transition">Далее <ArrowRight className="size-4.5" /></button>
              )}
              {step === steps.length - 1 && (
                <button onClick={() => goStep(steps.length)} className="btn-acc flex items-center gap-2 rounded-xl px-5 py-3 text-[15px] font-extrabold transition">Смета <ArrowRight className="size-4.5" /></button>
              )}
              {step === steps.length && (
                <button onClick={() => { reset(cfg); }} className="flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-sm font-bold text-slate-500 hover:bg-slate-100"><RotateCcw className="size-4" /> Начать заново</button>
              )}
            </div>
          </div>
          <div className="lg:sticky lg:top-4 lg:self-start">
            <Summary cfg={cfg} r={r} ctx={ctx} onQuote={onQuote} />
          </div>
        </div>
      )}
      <AnimatePresence>
        {formOpen && <QuoteForm cfg={cfg} inputs={inputs} total={r.total} onClose={() => openForm(false)} preview={preview} embedded={embedded} />}
      </AnimatePresence>
    </div>
  );
}

function Progress({ steps, step, maxStep, onGo }: { steps: string[]; step: number; maxStep: number; onGo: (i: number) => void }) {
  const all = [...steps, "Смета"];
  const pct = (Math.min(step, all.length - 1) / (all.length - 1)) * 100;
  return (
    <div className="relative">
      <div className="absolute left-4 right-4 top-4 h-1 rounded-full bg-slate-100" />
      <motion.div className="acc-bg absolute left-4 top-4 h-1 rounded-full" animate={{ width: `calc((100% - 2rem) * ${pct / 100})` }} transition={{ type: "spring", stiffness: 140, damping: 22 }} />
      <div className="relative flex justify-between">
        {all.map((t, i) => {
          const done = i < step, active = i === step, reachable = i <= maxStep;
          return (
            <button key={t} disabled={!reachable} onClick={() => onGo(i)} className="group flex w-16 flex-col items-center gap-1.5 disabled:cursor-default sm:w-24">
              <span className={`grid size-9 place-items-center rounded-full border-[3px] text-sm font-extrabold transition-all ${active ? "acc-bg acc-border text-white acc-ring" : done ? "acc-bg acc-border text-white" : "border-slate-200 bg-white text-slate-400"}`}>
                {done ? <Check className="size-4" strokeWidth={3} /> : i + 1}
              </span>
              <span className={`hidden text-center text-[12px] font-bold leading-tight sm:block ${active ? "text-slate-900" : "text-slate-400"}`}>{t}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Review({ cfg, r, onQuote }: { cfg: Config; r: ReturnType<typeof compute>; onQuote: () => void }) {
  const cur = r.currency;
  return (
    <div>
      <div className="acc text-[12px] font-extrabold uppercase tracking-wider">Готово</div>
      <h3 className="mt-0.5 text-[22px] font-extrabold tracking-tight">Смета по вашим параметрам</h3>
      <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200">
        <table className="w-full text-[13.5px]">
          <tbody>
            {r.groups.map((g) => (
              <GroupRows key={g.key} title={g.title} amount={g.amount} cur={cur} lines={r.lines.filter((x) => x.group === g.key)} />
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-3 space-y-1 text-right text-sm tnum">
        {r.discount > 0 && <div className="text-slate-500">{r.discount_title}: <b className="acc">-{fmtNum(r.discount, 0)} {cur}</b></div>}
        <div className="text-lg font-extrabold">Итого: {fmtNum(r.total, 0)} {cur}</div>
        <div className="text-[12.5px] text-slate-400">{rublesInWords(r.total)}</div>
      </div>
      {cfg.quote?.enabled !== false && (
        <div className="acc-soft mt-5 flex flex-col items-start gap-3 rounded-2xl p-4 sm:flex-row sm:items-center">
          <FileText className="acc size-8 shrink-0" />
          <div className="flex-1 text-sm"><b>Сохраните расчёт в PDF</b><div className="text-slate-600">С реквизитами, сроком действия цены и QR-кодом для повторного расчёта.</div></div>
          <button onClick={onQuote} className="btn-acc shrink-0 rounded-xl px-4 py-2.5 text-sm font-extrabold">Получить КП</button>
        </div>
      )}
    </div>
  );
}

function GroupRows({ title, amount, lines, cur }: { title: string; amount: number; lines: ReturnType<typeof compute>["lines"]; cur: string }) {
  return (
    <>
      <tr className="acc-soft"><td className="px-3.5 py-2 font-extrabold" colSpan={2}>{title}</td><td className="px-3.5 py-2 text-right font-extrabold tnum">{fmtNum(amount, 0)} {cur}</td></tr>
      {lines.map((l) => (
        <tr key={l.key} className="border-t border-slate-100">
          <td className="px-3.5 py-2 text-slate-700">{l.title}</td>
          <td className="whitespace-nowrap px-2 py-2 text-right text-slate-400 tnum">{fmtNum(l.qty, 2)} {l.unit} × {fmtNum(l.price, 2)}</td>
          <td className="whitespace-nowrap px-3.5 py-2 text-right font-bold tnum">{fmtNum(l.amount, 0)}</td>
        </tr>
      ))}
    </>
  );
}

/** Одна форма: калькулятор НДС и подобные. Результаты справа, с суммой прописью и копированием. */
function SimpleLayout({ cfg, r, inputs, set }: { cfg: Config; r: ReturnType<typeof compute>; inputs: Record<string, any>; set: (id: string, v: any) => void }) {
  const [copied, setCopied] = useState("");
  const fields = cfg.steps.flatMap((s) => s.fields);
  const copy = (key: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopied(key);
    setTimeout(() => setCopied(""), 1400);
  };
  const items = cfg.summary ?? [];
  const all = r.summary.map((s) => `${s.label}: ${s.text.replace(/\u00a0/g, " ")}`).join("\n");
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <div className="space-y-6 rounded-3xl border border-slate-200 bg-white p-5 shadow-[var(--shadow-card)] sm:p-6">
        {fields.map((f) => <FieldView key={f.id} f={f} value={inputs[f.id]} onChange={(v) => set(f.id, v)} ctx={r.ctx} />)}
      </div>
      <div className="space-y-2.5">
        {r.summary.map((s, i) => {
          const def = items[i];
          const primary = def?.primary;
          const value = typeof s.value === "number" ? s.value : 0;
          const plain = fmtNum(value, def?.digits ?? 2, true).replace(/\u00a0/g, " ");
          return (
            <motion.div layout key={s.key} className={`rounded-2xl p-4 sm:p-5 ${primary ? "bg-slate-900 text-white" : "border border-slate-200 bg-white"}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className={`text-[12.5px] font-bold uppercase tracking-wider ${primary ? "text-slate-400" : "text-slate-500"}`}>{s.label}</div>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <AnimatedNumber value={value} digits={def?.digits ?? 2} fixed className={`font-extrabold tracking-tight tnum ${primary ? "text-[32px]" : "text-[24px]"}`} />
                    <span className={`text-lg font-bold ${primary ? "text-slate-400" : "text-slate-400"}`}>{r.currency}</span>
                  </div>
                </div>
                <button onClick={() => copy(s.key, plain)} className={`flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${primary ? "bg-white/10 hover:bg-white/20" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}>
                  {copied === s.key ? <ClipboardCheck className="size-4" /> : <Copy className="size-4" />}{copied === s.key ? "Скопировано" : "Копировать"}
                </button>
              </div>
              {def?.words && (
                <button onClick={() => copy(s.key + "w", rublesInWords(value))} title="Скопировать прописью" className={`mt-2 block text-left text-[13px] leading-snug ${primary ? "text-slate-300 hover:text-white" : "text-slate-500 hover:text-slate-800"}`}>
                  {copied === s.key + "w" ? "Скопировано" : rublesInWords(value)}
                </button>
              )}
            </motion.div>
          );
        })}
        <button onClick={() => copy("all", all)} className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 py-3 text-sm font-bold text-slate-600 hover:border-slate-400">
          {copied === "all" ? <ClipboardCheck className="size-4" /> : <Copy className="size-4" />} {copied === "all" ? "Скопировано в буфер" : "Скопировать весь расчёт"}
        </button>
      </div>
    </div>
  );
}


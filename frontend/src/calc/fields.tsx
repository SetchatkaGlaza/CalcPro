import { Check, Minus, Plus } from "lucide-react";
import { motion } from "motion/react";
import { badgeText, fmtNum } from "../engine/compute";
import type { Ctx } from "../engine/expr";
import type { Field } from "../engine/types";
import { OptIcon } from "./icons";

type P = { f: Field; value: any; onChange: (v: any) => void; ctx: Ctx };

export function FieldView(p: P) {
  switch (p.f.type) {
    case "cards": return <Cards {...p} />;
    case "select": return <Select {...p} />;
    case "slider": return <Slider {...p} />;
    case "number": return <NumberInput {...p} />;
    case "checkbox": return <Checkbox {...p} />;
  }
}

function Label({ f, right }: { f: Field; right?: React.ReactNode }) {
  return (
    <div className="mb-2.5 flex items-baseline justify-between gap-3">
      <div className="text-[13px] font-bold uppercase tracking-wide text-slate-500">{f.label}</div>
      {right}
    </div>
  );
}

function Cards({ f, value, onChange, ctx }: P) {
  const opts = f.options ?? [];
  const withIcons = opts.some((o) => o.icon);
  const cols = opts.length >= 4 ? (withIcons ? "sm:grid-cols-4 grid-cols-2" : "sm:grid-cols-2 grid-cols-1") : opts.length === 3 ? "sm:grid-cols-3 grid-cols-1" : "grid-cols-2";
  return (
    <div>
      <Label f={f} />
      <div className={`grid gap-2.5 ${cols}`}>
        {opts.map((o) => {
          const active = String(value) === String(o.value);
          const badge = badgeText(o.badge, ctx, o.badge_unit ?? "₽", o.data);
          return (
            <button
              key={o.value}
              type="button"
              onClick={() => onChange(o.value)}
              className={`group relative rounded-2xl border-2 bg-white p-3.5 text-left transition-all ${active ? "acc-border acc-soft" : "border-slate-200 hover:border-slate-300"} ${withIcons ? "pt-4" : ""}`}
            >
              {active && (
                <motion.span layoutId={`chk-${f.id}`} className="acc-bg absolute right-2.5 top-2.5 grid size-5 place-items-center rounded-full text-white">
                  <Check className="size-3.5" strokeWidth={3} />
                </motion.span>
              )}
              {withIcons && (
                <span className={`mb-2.5 grid size-11 place-items-center rounded-xl transition ${active ? "acc-bg text-white" : "bg-slate-100 text-slate-600 group-hover:bg-slate-200"}`}>
                  <OptIcon name={o.icon} className="size-6" />
                </span>
              )}
              <div className="pr-6 text-[15px] font-bold leading-tight text-slate-900">{o.label}</div>
              {o.hint && <div className="mt-1 text-[12.5px] leading-snug text-slate-500">{o.hint}</div>}
              {badge && <div className={`mt-2 inline-block rounded-lg px-2 py-0.5 text-[12.5px] font-bold tnum ${active ? "acc bg-white" : "bg-slate-100 text-slate-700"}`}>{badge}</div>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Select({ f, value, onChange }: P) {
  return (
    <div>
      <Label f={f} />
      <div className="flex flex-wrap gap-1.5">
        {(f.options ?? []).map((o) => {
          const active = String(value) === String(o.value);
          return (
            <button key={o.value} type="button" onClick={() => onChange(o.value)}
              className={`rounded-xl border-2 px-3 py-1.5 text-sm font-semibold transition ${active ? "acc-border acc-soft acc" : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"}`}>
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Slider({ f, value, onChange }: P) {
  const lo = f.min ?? 0, hi = f.max ?? 100;
  const pct = ((Number(value) - lo) / (hi - lo)) * 100;
  const digits = (f.step ?? 1) % 1 ? 2 : 0;
  return (
    <div>
      <Label f={f} right={
        <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white pl-2.5 pr-2 fw-acc">
          <input
            type="number" inputMode="decimal" min={lo} max={hi} step={f.step}
            value={Number(value)}
            onChange={(e) => e.target.value !== "" && onChange(Number(e.target.value))}
            onBlur={(e) => onChange(Math.max(lo, Math.min(hi, Number(e.target.value) || lo)))}
            className="w-20 bg-transparent py-1.5 text-right text-[17px] font-extrabold text-slate-900 outline-none tnum"
          />
          <span className="text-sm font-semibold text-slate-400">{f.unit}</span>
        </div>
      } />
      <input type="range" min={lo} max={hi} step={f.step ?? 1} value={Number(value)} style={{ ["--p" as any]: `${pct}%` }}
        onChange={(e) => onChange(Number(e.target.value))} aria-label={f.label} />
      <div className="mt-0.5 flex justify-between text-[11.5px] font-semibold text-slate-400 tnum">
        <span>{fmtNum(lo, digits)} {f.unit}</span>
        <span>{fmtNum(hi, digits)} {f.unit}</span>
      </div>
    </div>
  );
}

function NumberInput({ f, value, onChange }: P) {
  const lo = f.min ?? 0, hi = f.max ?? 1e12, step = f.step ?? 1;
  const isMoney = (f.max ?? 0) > 1e6;
  if (isMoney) {
    return (
      <div>
        <Label f={f} />
        <div className="flex items-center rounded-2xl border-2 border-slate-200 bg-white px-4 transition fw-acc">
          <input
            type="text" inputMode="decimal"
            defaultValue={fmtNum(Number(value), 2)}
            onChange={(e) => {
              const v = Number(e.target.value.replace(/[\s\u00a0]/g, "").replace(",", "."));
              if (Number.isFinite(v)) onChange(Math.max(lo, Math.min(hi, v)));
            }}
            onBlur={(e) => (e.target.value = fmtNum(Number(value), 2))}
            className="w-full bg-transparent py-3.5 text-[26px] font-extrabold tracking-tight text-slate-900 outline-none tnum"
            aria-label={f.label}
          />
          <span className="text-xl font-bold text-slate-400">{f.unit}</span>
        </div>
      </div>
    );
  }
  return (
    <div className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white px-4 py-3">
      <div>
        <div className="text-[15px] font-bold text-slate-900">{f.label}</div>
        {f.hint && <div className="text-[12.5px] text-slate-500">{f.hint}</div>}
      </div>
      <div className="flex items-center gap-1">
        <button type="button" onClick={() => onChange(Math.max(lo, Number(value) - step))} className="grid size-9 place-items-center rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 disabled:opacity-40" disabled={Number(value) <= lo} aria-label="Меньше"><Minus className="size-4" /></button>
        <span className="w-12 text-center text-lg font-extrabold tnum">{fmtNum(Number(value), 0)}</span>
        <button type="button" onClick={() => onChange(Math.min(hi, Number(value) + step))} className="grid size-9 place-items-center rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 disabled:opacity-40" disabled={Number(value) >= hi} aria-label="Больше"><Plus className="size-4" /></button>
        {f.unit && <span className="ml-1 text-sm font-semibold text-slate-400">{f.unit}</span>}
      </div>
    </div>
  );
}

function Checkbox({ f, value, onChange, ctx }: P) {
  const badge = badgeText(f.badge, ctx, f.badge_unit ?? "₽");
  return (
    <button type="button" onClick={() => onChange(!value)}
      className={`flex w-full items-center gap-3.5 rounded-2xl border-2 bg-white px-4 py-3 text-left transition ${value ? "acc-border acc-soft" : "border-slate-200 hover:border-slate-300"}`}>
      <span className={`grid size-6 shrink-0 place-items-center rounded-lg border-2 transition ${value ? "acc-bg acc-border text-white" : "border-slate-300 bg-white"}`}>
        {value && <Check className="size-4" strokeWidth={3} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-bold text-slate-900">{f.label}</span>
        {f.hint && <span className="block text-[12.5px] text-slate-500">{f.hint}</span>}
      </span>
      {badge && <span className={`shrink-0 rounded-lg px-2 py-1 text-[13px] font-bold tnum ${value ? "acc bg-white" : "bg-slate-100 text-slate-500"}`}>+{badge}</span>}
    </button>
  );
}

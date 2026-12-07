import { FileText, Info, ShieldCheck } from "lucide-react";
import { motion } from "motion/react";
import { fmtNum } from "../engine/compute";
import type { Ctx } from "../engine/expr";
import type { Config, Result } from "../engine/types";
import { AnimatedNumber } from "./AnimatedNumber";
import { Schema } from "./Schema";

const TONES = [1, 0.62, 0.34];

/** Правая панель: схема, итог со счётчиком, разбивка материалы/работа/доставка, кнопка КП. */
export function Summary({ cfg, r, ctx, onQuote, compact }: { cfg: Config; r: Result; ctx: Ctx; onQuote: () => void; compact?: boolean }) {
  const cur = r.currency;
  const quote = cfg.quote?.enabled !== false;
  const schema = cfg.theme?.schema;
  return (
    <div className="flex flex-col gap-3">
      {schema && schema !== "none" && !compact && (
        <div className="grid-bg rounded-2xl border border-slate-200 bg-white p-2">
          <Schema kind={schema} ctx={ctx} />
        </div>
      )}
      <div className="rounded-2xl bg-slate-900 p-5 text-white">
        <div className="flex items-center justify-between text-[12px] font-bold uppercase tracking-wider text-slate-400">
          <span>Предварительно</span>
          {r.discount > 0 && (
            <motion.span initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="acc-bg rounded-full px-2 py-0.5 text-[11px] normal-case tracking-normal text-white">{r.discount_title}</motion.span>
          )}
        </div>
        <div className="mt-1.5 flex items-baseline gap-2">
          <AnimatedNumber value={r.total} className="text-[34px] font-extrabold leading-none tracking-tight tnum sm:text-[38px]" />
          <span className="text-2xl font-bold text-slate-400">{cur}</span>
        </div>
        {r.discount > 0 && <div className="mt-1 text-sm text-slate-400 line-through tnum">{fmtNum(r.subtotal, 0)} {cur}</div>}
        {r.vat && <div className="mt-1.5 text-[12.5px] text-slate-400 tnum">в т.ч. НДС {fmtNum(r.vat.rate)}%: {fmtNum(r.vat.amount, 0)} {cur}</div>}
        {r.min_applied && <div className="mt-2 flex items-center gap-1.5 text-[12.5px] text-amber-300"><Info className="size-3.5" /> Применена минимальная сумма заказа</div>}

        {r.groups.length > 0 && (
          <>
            <div className="mt-4 flex h-2.5 overflow-hidden rounded-full bg-white/10">
              {r.groups.map((g, i) => (
                <motion.div key={g.key} className="acc-bg h-full" style={{ opacity: TONES[i] ?? 0.3 }} animate={{ width: `${(g.amount / Math.max(1, r.subtotal)) * 100}%` }} transition={{ type: "spring", stiffness: 120, damping: 20 }} />
              ))}
            </div>
            <div className="mt-3 space-y-1.5">
              {r.groups.map((g, i) => (
                <div key={g.key} className="flex items-center justify-between text-[13.5px]">
                  <span className="flex items-center gap-2 text-slate-300"><span className="acc-bg size-2.5 rounded-sm" style={{ opacity: TONES[i] ?? 0.3 }} />{g.title}</span>
                  <AnimatedNumber value={g.amount} className="font-bold tnum" />
                </div>
              ))}
            </div>
          </>
        )}
        {r.summary.length > 0 && (
          <div className="mt-4 grid grid-cols-3 gap-2 border-t border-white/10 pt-3.5">
            {r.summary.slice(0, 3).map((s) => (
              <div key={s.key} className="min-w-0">
                <div className="truncate text-[11px] font-semibold text-slate-400">{s.label}</div>
                <div className="truncate text-[14px] font-extrabold tnum">{s.text}</div>
              </div>
            ))}
          </div>
        )}
      </div>
      {quote && (
        <>
          <button onClick={onQuote} className="btn-acc flex items-center justify-center gap-2 rounded-2xl py-4 text-[15.5px] font-extrabold transition">
            <FileText className="size-5" /> Получить КП в PDF
          </button>
          <div className="flex items-center justify-center gap-1.5 text-[12px] font-semibold text-slate-400"><ShieldCheck className="size-3.5" /> Без звонков: PDF откроется сразу</div>
        </>
      )}
    </div>
  );
}

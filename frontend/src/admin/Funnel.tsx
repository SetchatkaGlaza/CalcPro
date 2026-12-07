import { AlertTriangle, Lightbulb, TrendingDown } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { api } from "../lib/api";
import { num } from "../lib/format";
import { Card, PageHead, Segmented } from "./ui";

const TIPS: Record<string, string> = {
  step1: "На шаге размеров уходят те, кто не знает точных цифр. Подставьте типовые размеры по умолчанию и подсказку «можно примерно».",
  step2: "Много вариантов материалов пугают. Отметьте самый популярный вариант и покажите цену за единицу.",
  step3: "Перед итогом не должно быть сложных вопросов. Дополнительные опции лучше включить по умолчанию.",
  result: "Итог виден, но смету не открывают: добавьте призыв на кнопке «Смета» и покажите выгоду.",
  form: "Посетители видят цену, но не открывают форму. Добавьте выгоду: «PDF с фиксированной ценой на 14 дней».",
  lead: "Форму открывают, но не отправляют: оставьте только имя и один контакт, способ связи на выбор.",
};

export default function Funnel() {
  const [days, setDays] = useState(30);
  const [calc, setCalc] = useState<number | null>(null);
  const [d, setD] = useState<any>(null);
  useEffect(() => {
    const p = new URLSearchParams({ days: String(days) });
    if (calc) p.set("calculator_id", String(calc));
    api(`/api/admin/funnel?${p}`).then((r) => { setD(r); if (!calc) setCalc(r.calculator?.id); });
  }, [days, calc]);
  if (!d) return <div className="skeleton h-96" />;
  const worst = d.stages.find((s: any) => s.key === d.worst);
  return (
    <>
      <PageHead title="Воронка по шагам" sub="Сколько посетителей дошли до каждого шага и где теряется больше всего">
        <Segmented value={days} onChange={setDays} items={[{ value: 7, label: "7 дней" }, { value: 30, label: "30 дней" }, { value: 90, label: "90 дней" }]} />
      </PageHead>
      <div className="mb-4 flex flex-wrap gap-1.5">
        {d.calculators.map((c: any) => (
          <button key={c.id} onClick={() => setCalc(c.id)} className={`rounded-xl px-3.5 py-2 text-sm font-bold transition ${calc === c.id ? "bg-ink text-white" : "bg-white text-muted ring-1 ring-line hover:text-ink"}`}>{c.title}</button>
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <Card className="p-5 sm:p-6">
          <div className="space-y-2.5">
            {d.stages.map((s: any, i: number) => {
              const isWorst = s.key === d.worst;
              return (
                <div key={s.key}>
                  {i > 0 && s.drop > 0 && (
                    <div className={`my-1 flex items-center gap-1.5 pl-3 text-xs font-bold ${isWorst ? "text-red-600" : "text-slate-400"}`}><TrendingDown className="size-3.5" /> ушли {num(s.drop)} ({num(s.drop_pct, 1)}%){isWorst && " - самый большой отток"}</div>
                  )}
                  <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-4">
                    <div className="text-sm font-bold sm:w-[230px] sm:shrink-0">{s.title}</div>
                    <div className="relative h-11 w-full overflow-hidden sm:flex-1 rounded-xl bg-slate-100">
                      <motion.div initial={{ width: 0 }} animate={{ width: `${Math.max(s.pct, 1.5)}%` }} transition={{ duration: 0.7, delay: i * 0.06, ease: [0.2, 0.7, 0.2, 1] }}
                        className={`h-full rounded-xl ${isWorst ? "bg-gradient-to-r from-red-400 to-red-500" : "brand-grad"}`} style={{ opacity: 1 - i * 0.06 }} />
                      <div className="absolute inset-0 flex items-center justify-between px-3.5 text-sm font-extrabold">
                        <span className={s.pct > 18 ? "text-white" : "text-ink"}>{num(s.count)}</span>
                        <span className="text-ink-2">{num(s.pct, 1)}%</span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
        <div className="space-y-3">
          <Card className="p-5">
            <div className="text-xs font-bold uppercase tracking-wider text-muted">Конверсия в КП</div>
            <div className="mt-1 text-[38px] font-extrabold tracking-tight brand-text">{num(d.conversion, 1)}%</div>
            <div className="text-sm text-muted">от открывших калькулятор за {d.days} дн.</div>
          </Card>
          {worst && (
            <Card className="border-red-100 p-5">
              <div className="flex items-center gap-2 font-extrabold text-red-600"><AlertTriangle className="size-4" /> Узкое место</div>
              <div className="mt-1 text-sm font-bold">{worst.title}</div>
              <div className="mt-0.5 text-sm text-muted">Теряется {num(worst.drop_pct, 1)}% посетителей предыдущего этапа</div>
              {TIPS[worst.key] && <div className="mt-3 flex gap-2 rounded-xl bg-amber-50 p-3 text-[13px] leading-relaxed text-amber-900"><Lightbulb className="mt-0.5 size-4 shrink-0" />{TIPS[worst.key]}</div>}
            </Card>
          )}
          <Card className="p-5 text-[13px] leading-relaxed text-muted">
            События отправляет сам виджет: открытие, переход на каждый шаг, просмотр сметы, открытие формы и заявка. Персональные данные в событиях не хранятся.
          </Card>
        </div>
      </div>
    </>
  );
}

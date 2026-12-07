import { BookOpen } from "lucide-react";
import { CalcLoader } from "../components/CalcLoader";
import { DemoRibbon } from "./DemoRibbon";

const RATES = [
  ["22%", "Основная ставка с 1 января 2026 года (Федеральный закон № 425-ФЗ от 28.11.2025)"],
  ["10%", "Льготная: отдельные продовольственные и детские товары, лекарства и медизделия"],
  ["5%", "УСН с доходом от 20 до 272,5 млн ₽, без права на вычеты"],
  ["7%", "УСН с доходом от 272,5 до 490,5 млн ₽, без права на вычеты"],
  ["20%", "Для отгрузок, выполненных до 1 января 2026 года: ставка определяется датой отгрузки"],
];

export default function DemoVat() {
  return (
    <div className="min-h-screen bg-[#f6f7fb]">
      <DemoRibbon text="Демо: калькулятор НДС на сайте бухгалтерского сервиса" />
      <header className="bg-white">
        <div className="mx-auto flex max-w-[1180px] items-center gap-2.5 px-5 py-4">
          <span className="grid size-10 place-items-center rounded-xl bg-indigo-600 text-white"><BookOpen className="size-5" /></span>
          <span className="text-[19px] font-extrabold tracking-tight">Бух<span className="text-indigo-600">Справка</span></span>
          <span className="ml-auto hidden text-sm font-semibold text-slate-400 sm:block">Калькуляторы · Налоги 2026 · Формы</span>
        </div>
      </header>
      <main className="mx-auto max-w-[1180px] px-4 py-10">
        <CalcLoader slug="vat" />
        <article className="mt-12 grid gap-8 lg:grid-cols-[1.3fr_1fr]">
          <div className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8">
            <h2 className="text-[22px] font-extrabold tracking-tight">Ставки НДС в 2026 году</h2>
            <div className="mt-4 divide-y divide-slate-100">
              {RATES.map(([r, t]) => (
                <div key={r} className="flex gap-4 py-3"><span className="w-14 shrink-0 text-lg font-extrabold text-indigo-600">{r}</span><span className="text-[14.5px] leading-relaxed text-slate-600">{t}</span></div>
              ))}
            </div>
            <p className="mt-4 text-xs text-slate-400">Справочная информация. Перед применением ставки проверьте условия для вашей ситуации.</p>
          </div>
          <div className="rounded-3xl bg-slate-900 p-6 text-white sm:p-8">
            <h2 className="text-[20px] font-extrabold">Формулы</h2>
            <div className="mt-4 space-y-4 text-[14.5px]">
              <div><div className="text-slate-400">Выделить НДС из суммы</div><code className="mt-1 block rounded-xl bg-white/10 px-3 py-2">НДС = Сумма × Ставка / (100 + Ставка)</code></div>
              <div><div className="text-slate-400">Начислить НДС сверху</div><code className="mt-1 block rounded-xl bg-white/10 px-3 py-2">НДС = Сумма × Ставка / 100</code></div>
              <div className="text-slate-400">Копейки округляются по математическим правилам, сумма прописью формируется в формате для счетов и договоров.</div>
            </div>
          </div>
        </article>
      </main>
    </div>
  );
}

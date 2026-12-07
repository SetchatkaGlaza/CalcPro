import { BadgeCheck, CalendarCheck, Phone, Ruler } from "lucide-react";
import { CalcLoader } from "../components/CalcLoader";
import { DemoRibbon } from "./DemoRibbon";

export default function DemoRepair() {
  return (
    <div className="min-h-screen bg-[#f3f7f6]">
      <DemoRibbon text="Демо: сайт ремонтной бригады с калькулятором сметы" />
      <header className="border-b border-teal-900/5 bg-white">
        <div className="mx-auto flex max-w-[1180px] items-center justify-between px-5 py-4">
          <span className="flex items-center gap-2.5">
            <span className="grid size-10 place-items-center rounded-xl bg-teal-600 text-lg font-extrabold text-white">Р</span>
            <span className="text-[19px] font-extrabold tracking-tight">Ремонт<span className="text-teal-600">Про</span></span>
          </span>
          <nav className="hidden gap-6 text-sm font-semibold text-slate-500 md:flex"><span>Услуги</span><span>Портфолио</span><span className="text-slate-900">Смета онлайн</span><span>Отзывы</span></nav>
          <span className="flex items-center gap-2 text-sm font-bold"><Phone className="size-4 text-teal-600" /> 8 800 000-00-01</span>
        </div>
      </header>
      <section className="mx-auto max-w-[1180px] px-5 pb-4 pt-12">
        <h1 className="max-w-3xl text-[34px] font-extrabold leading-tight tracking-tight sm:text-[44px]">Ремонт квартир с фиксированной сметой</h1>
        <div className="mt-5 flex flex-wrap gap-2.5">
          {[[Ruler, "Бесплатный замер"], [CalendarCheck, "Сроки в договоре"], [BadgeCheck, "Гарантия 2 года"]].map(([I, t]: any) => (
            <span key={t} className="flex items-center gap-2 rounded-full bg-white px-3.5 py-2 text-sm font-bold shadow-sm"><I className="size-4 text-teal-600" />{t}</span>
          ))}
        </div>
      </section>
      <main className="mx-auto max-w-[1180px] px-4 py-8">
        <CalcLoader slug="repair" />
      </main>
      <footer className="py-8 text-center text-xs text-slate-400">РемонтПро - вымышленная компания для демонстрации калькулятора</footer>
    </div>
  );
}

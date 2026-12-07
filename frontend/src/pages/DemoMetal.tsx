import { Award, Clock, Factory, Phone, Ruler, ShieldCheck, Truck } from "lucide-react";
import { CalcLoader } from "../components/CalcLoader";
import { DemoRibbon } from "./DemoRibbon";

function TrussLogo() {
  return (
    <span className="flex items-center gap-2.5">
      <span className="grid size-10 place-items-center rounded-xl bg-orange-500">
        <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="white" strokeWidth="2" strokeLinejoin="round"><path d="M3 18 12 5l9 13Z" /><path d="M7.5 11.5 12 18l4.5-6.5" strokeWidth="1.4" /></svg>
      </span>
      <span className="leading-none"><span className="block text-[19px] font-extrabold tracking-tight text-white">ПромКаркас</span><span className="text-[11px] font-semibold text-slate-400">завод металлоконструкций</span></span>
    </span>
  );
}

function HeroArt() {
  // каркас склада в перспективе: рамы, фермы, прогоны
  const N = 7, W = 230, H = 120, R = 52, X0 = 40, Y0 = 284, DX = 36, DY = -17;
  const pt = (i: number, x: number, y: number) => `${X0 + i * DX + x} ${Y0 + i * DY - y}`;
  const frames = Array.from({ length: N }, (_, i) => N - 1 - i);
  const runs: [number, number][] = [[0, 0], [0, H], [W / 2, H + R], [W, H], [W, 0], [W / 4, H + R / 2], [(3 * W) / 4, H + R / 2]];
  return (
    <svg viewBox="0 0 520 322" className="h-auto w-full max-w-[540px] justify-self-end" aria-hidden>
      <path d={`M${pt(0, -30, 0)} L${pt(N - 1, -30, 0)} M${pt(0, W + 30, 0)} L${pt(N - 1, W + 30, 0)} M${pt(0, -30, 0)} L${pt(0, W + 30, 0)}`} stroke="#334155" strokeWidth="1.5" fill="none" />
      {runs.map(([x, y], k) => <line key={k} x1={X0 + x} y1={Y0 - y} x2={X0 + (N - 1) * DX + x} y2={Y0 + (N - 1) * DY - y} stroke="#f97316" strokeOpacity={y === 0 ? 0.25 : 0.45} strokeWidth="1.4" />)}
      {frames.map((i) => (
        <g key={i} fill="none" stroke="#f97316" strokeLinejoin="round" opacity={0.3 + (0.7 * (N - 1 - i)) / (N - 1)}>
          <path d={`M${pt(i, 0, 0)} L${pt(i, 0, H)} L${pt(i, W / 2, H + R)} L${pt(i, W, H)} L${pt(i, W, 0)}`} strokeWidth={i === 0 ? 3.2 : 2.4} />
          <path d={`M${pt(i, 0, H)} L${pt(i, W, H)} M${pt(i, W / 4, H)} L${pt(i, W / 4, H + R / 2)} M${pt(i, W / 2, H)} L${pt(i, W / 2, H + R)} M${pt(i, (3 * W) / 4, H)} L${pt(i, (3 * W) / 4, H + R / 2)} M${pt(i, 0, H)} L${pt(i, W / 4, H + R / 2)} M${pt(i, W / 4, H)} L${pt(i, W / 2, H + R)} M${pt(i, W, H)} L${pt(i, (3 * W) / 4, H + R / 2)} M${pt(i, (3 * W) / 4, H)} L${pt(i, W / 2, H + R)}`} strokeWidth="1.1" />
        </g>
      ))}
      <g fill="#f97316">{[0, W].map((x) => <circle key={x} cx={X0 + x} cy={Y0} r="4" />)}</g>
      <g fill="#94a3b8" fontSize="11" fontWeight="700" fontFamily="Manrope, sans-serif">
        <line x1={X0} y1={Y0 + 18} x2={X0 + W} y2={Y0 + 18} stroke="#64748b" strokeWidth="1" />
        <text x={X0 + W / 2} y={Y0 + 32} textAnchor="middle">18 м</text>
      </g>
    </svg>
  );
}

export default function DemoMetal() {
  return (
    <div className="min-h-screen bg-slate-50">
      <DemoRibbon text="Демо: сайт вымышленного завода со встроенным калькулятором CalcPro" />
      <div className="bg-[#0f1623] text-white">
        <header className="mx-auto flex max-w-[1180px] items-center justify-between px-5 py-4">
          <TrussLogo />
          <nav className="hidden items-center gap-6 text-sm font-semibold text-slate-300 md:flex">
            <span>Продукция</span><span>Проекты</span><span className="text-white">Калькулятор</span><span>Доставка</span><span>Контакты</span>
          </nav>
          <span className="hidden items-center gap-2 rounded-xl bg-white/10 px-3.5 py-2 text-sm font-bold sm:flex"><Phone className="size-4 text-orange-400" /> 8 800 000-00-00</span>
        </header>
        <section className="mx-auto grid max-w-[1180px] items-center gap-8 px-5 pb-14 pt-6 lg:grid-cols-[1fr_1fr]">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-orange-500/15 px-3 py-1 text-xs font-bold text-orange-300"><Factory className="size-3.5" /> Собственное производство</div>
            <h1 className="mt-4 text-[36px] font-extrabold leading-[1.08] tracking-tight sm:text-[48px]">Склады, ангары и навесы <span className="text-orange-400">под ключ</span></h1>
            <p className="mt-4 max-w-lg text-[16.5px] leading-relaxed text-slate-300">Проектируем, изготавливаем и монтируем металлоконструкции. Рассчитайте стоимость за минуту и получите коммерческое предложение в PDF.</p>
            <div className="mt-7 grid max-w-lg grid-cols-3 gap-3">
              {[[Ruler, "Проект КМ/КМД"], [Truck, "Доставка"], [ShieldCheck, "Гарантия 5 лет"]].map(([I, t]: any) => (
                <div key={t} className="rounded-2xl border border-white/10 bg-white/5 p-3 text-sm font-bold"><I className="mb-2 size-5 text-orange-400" />{t}</div>
              ))}
            </div>
          </div>
          <HeroArt />
        </section>
      </div>
      <main id="calc" className="mx-auto max-w-[1180px] px-4 py-12">
        <CalcLoader slug="metal" />
      </main>
      <section className="mx-auto grid max-w-[1180px] gap-4 px-5 pb-14 sm:grid-cols-3">
        {[[Clock, "От 20 рабочих дней", "Изготовление каркаса после аванса"], [Award, "Сварка по ГОСТ", "Контроль качества каждой партии"], [Truck, "Своя техника", "Длинномеры и манипуляторы"]].map(([I, a, b]: any) => (
          <div key={a} className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-5">
            <I className="size-6 shrink-0 text-orange-500" /><div><div className="font-extrabold">{a}</div><div className="text-sm text-slate-500">{b}</div></div>
          </div>
        ))}
      </section>
      <footer className="bg-[#0f1623] py-6 text-center text-xs text-slate-500">ПромКаркас - вымышленная компания для демонстрации калькулятора</footer>
    </div>
  );
}

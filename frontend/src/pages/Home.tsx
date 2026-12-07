import { ArrowRight, BarChart3, Code2, FileText, Lock, Percent, SlidersHorizontal, Sparkles, Warehouse, Wrench, Zap } from "lucide-react";
import { Link } from "react-router";
import { Logo } from "../components/Logo";

const DEMOS = [
  { to: "/demo/metal", icon: Warehouse, color: "#f97316", title: "Металлоконструкции", text: "Ангар, склад, навес или цех: 4 шага, схема здания с размерами, КП в PDF.", tag: "Сайт завода" },
  { to: "/demo/repair", icon: Wrench, color: "#0d9488", title: "Ремонт квартиры", text: "Площадь, класс ремонта, состав работ. Смета с материалами и сроком.", tag: "Сайт бригады" },
  { to: "/demo/vat", icon: Percent, color: "#6366f1", title: "Калькулятор НДС 2026", text: "Выделить или начислить НДС 22, 10, 7, 5%. Сумма прописью и копирование.", tag: "Сервис для бухгалтера" },
];

const FEATURES = [
  { icon: Zap, title: "Живой расчёт", text: "Итог пересчитывается при каждом движении ползунка, со схемой и разбивкой." },
  { icon: FileText, title: "КП в PDF за секунду", text: "Логотип, смета, срок действия цены, QR-код. Ссылка хранится 30 дней." },
  { icon: Lock, title: "Цену не подделать", text: "Сервер пересчитывает смету сам: из браузера принимаются только ответы." },
  { icon: SlidersHorizontal, title: "Цены без программиста", text: "Редактор коэффициентов, вариантов и формул с проверкой и историей версий." },
  { icon: BarChart3, title: "Воронка по шагам", text: "Видно, на каком шаге уходят посетители и сколько получили КП." },
  { icon: Code2, title: "Одна строка кода", text: "Встраивается в Tilda, WordPress, OpenCart и любой сайт через widget.js." },
];

export default function Home() {
  return (
    <div className="min-h-screen bg-white">
      <section className="relative overflow-hidden bg-[#0b1020] text-white">
        <div className="pointer-events-none absolute -right-40 -top-40 size-[560px] rounded-full bg-indigo-600/30 blur-[120px]" />
        <div className="pointer-events-none absolute -left-32 bottom-0 size-[420px] rounded-full bg-cyan-500/20 blur-[110px]" />
        <div className="relative mx-auto max-w-[1180px] px-5">
          <header className="flex items-center justify-between py-5">
            <Logo dark />
            <nav className="flex items-center gap-2 text-sm font-semibold">
              <a href="#demo" className="hidden rounded-xl px-3 py-2 text-slate-300 hover:text-white sm:block">Демо</a>
              <a href="#embed" className="hidden rounded-xl px-3 py-2 text-slate-300 hover:text-white sm:block">Встраивание</a>
              <Link to="/admin" className="rounded-xl bg-white/10 px-4 py-2 hover:bg-white/15">Админка</Link>
            </nav>
          </header>
          <div className="grid items-center gap-10 py-14 lg:grid-cols-[1.1fr_1fr] lg:py-20">
            <div className="stagger">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-bold text-cyan-200"><Sparkles className="size-3.5" /> Калькулятор стоимости для сайта</div>
              <h1 className="mt-5 text-[40px] font-extrabold leading-[1.05] tracking-tight sm:text-[56px]">
                Клиент считает цену сам и <span className="brand-text">уходит с КП в PDF</span>
              </h1>
              <p className="mt-5 max-w-xl text-[17px] leading-relaxed text-slate-300">
                Пошаговый калькулятор со схемой и живым итогом. Заявка приходит менеджеру в Telegram вместе с готовым коммерческим предложением, а цены меняются в админке без программиста.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link to="/demo/metal" className="brand-grad flex items-center gap-2 rounded-2xl px-6 py-3.5 font-extrabold shadow-lg shadow-indigo-900/40">Открыть демо <ArrowRight className="size-5" /></Link>
                <Link to="/admin" className="rounded-2xl border border-white/20 px-6 py-3.5 font-bold hover:bg-white/5">Админка: admin / admin123</Link>
              </div>
            </div>
            <HeroMock />
          </div>
        </div>
      </section>

      <section id="demo" className="mx-auto max-w-[1180px] px-5 py-16">
        <h2 className="text-[30px] font-extrabold tracking-tight">Три калькулятора на одном движке</h2>
        <p className="mt-2 max-w-2xl text-slate-500">Шаги, поля и формулы описаны в конфиге. Новый калькулятор под другую нишу собирается в редакторе, без новой программы.</p>
        <div className="stagger mt-8 grid gap-4 md:grid-cols-3">
          {DEMOS.map((d) => (
            <Link key={d.to} to={d.to} className="lift group rounded-3xl border border-slate-200 bg-white p-6">
              <div className="flex items-center justify-between">
                <span className="grid size-12 place-items-center rounded-2xl text-white" style={{ background: d.color }}><d.icon className="size-6" /></span>
                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11.5px] font-bold text-slate-500">{d.tag}</span>
              </div>
              <h3 className="mt-5 text-lg font-extrabold">{d.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-500">{d.text}</p>
              <div className="mt-5 flex items-center gap-1.5 text-sm font-extrabold" style={{ color: d.color }}>Попробовать <ArrowRight className="size-4 transition group-hover:translate-x-1" /></div>
            </Link>
          ))}
        </div>
      </section>

      <section className="bg-slate-50 py-16">
        <div className="mx-auto grid max-w-[1180px] gap-4 px-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="rounded-3xl border border-slate-200 bg-white p-6">
              <f.icon className="size-7 text-indigo-500" strokeWidth={1.8} />
              <h3 className="mt-4 font-extrabold">{f.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-500">{f.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="embed" className="mx-auto max-w-[1180px] px-5 py-16">
        <div className="grid items-center gap-8 lg:grid-cols-2">
          <div>
            <h2 className="text-[30px] font-extrabold tracking-tight">Встраивание одной строкой</h2>
            <p className="mt-3 text-slate-500">Вставьте код в блок HTML на Tilda, в виджет WordPress или шаблон OpenCart. Высота подстраивается сама, заявки и события воронки приходят в эту админку.</p>
            <a href="/demo-site.html" className="mt-5 inline-flex items-center gap-1.5 font-extrabold text-indigo-600">Пример стороннего сайта с виджетом <ArrowRight className="size-4" /></a>
          </div>
          <pre className="overflow-x-auto whitespace-pre-wrap rounded-3xl bg-[#0b1020] p-6 text-[12.5px] leading-relaxed text-slate-200"><code>{`<!-- калькулятор в блоке страницы -->
<div data-calcpro="metal"></div>
<script src="https://calc.example.ru/widget.js" async></script>

<!-- или плавающая кнопка с окном -->
<script src="https://calc.example.ru/widget.js"
  data-calc="metal" data-mode="button"
  data-label="Рассчитать стоимость" async></script>`}</code></pre>
        </div>
      </section>

      <footer className="border-t border-slate-100 py-8">
        <div className="mx-auto flex max-w-[1180px] flex-wrap items-center justify-between gap-3 px-5 text-sm text-slate-400">
          <Logo />
          <span>Демо-проект. Компании и заявки в примерах вымышлены.</span>
        </div>
      </footer>
    </div>
  );
}

function HeroMock() {
  return (
    <div className="relative">
      <div className="rounded-3xl border border-white/10 bg-white p-5 text-slate-900 shadow-2xl shadow-black/40">
        <div className="flex items-center justify-between">
          {["Тип", "Размеры", "Материалы", "Опции", "Смета"].map((t, i) => (
            <div key={t} className="flex flex-col items-center gap-1">
              <span className={`grid size-7 place-items-center rounded-full text-[11px] font-extrabold ${i < 2 ? "bg-orange-500 text-white" : i === 2 ? "bg-orange-500 text-white ring-4 ring-orange-100" : "border-2 border-slate-200 text-slate-400"}`}>{i + 1}</span>
              <span className="text-[10px] font-bold text-slate-400">{t}</span>
            </div>
          ))}
        </div>
        <div className="mt-5 grid grid-cols-3 gap-2">
          {[["Грунт ГФ-021", "118 ₽/кг"], ["Грунт-эмаль", "129 ₽/кг"], ["Цинкование", "156 ₽/кг"]].map(([a, b], i) => (
            <div key={a} className={`rounded-xl border-2 p-2.5 ${i === 1 ? "border-orange-500 bg-orange-50" : "border-slate-200"}`}>
              <div className="text-[12px] font-bold leading-tight">{a}</div>
              <div className="mt-1.5 inline-block rounded bg-white px-1.5 text-[11px] font-bold text-orange-600">{b}</div>
            </div>
          ))}
        </div>
        <div className="mt-4 rounded-2xl bg-slate-900 p-4 text-white">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Предварительно</div>
          <div className="mt-1 text-[30px] font-extrabold tnum">8 274 300 <span className="text-slate-400">₽</span></div>
          <div className="mt-3 flex h-2 overflow-hidden rounded-full bg-white/10">
            <div className="h-full w-[75%] bg-orange-500" /><div className="h-full w-[24%] bg-orange-500/60" /><div className="h-full w-[1%] bg-orange-500/30" />
          </div>
        </div>
        <div className="mt-3 rounded-2xl bg-orange-500 py-3 text-center text-sm font-extrabold text-white">Получить КП в PDF</div>
      </div>
      <div className="absolute -bottom-[72px] -left-8 hidden rotate-[-3deg] rounded-2xl bg-white p-3.5 text-slate-900 shadow-2xl sm:block">
        <div className="flex items-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-xl bg-red-500 text-white"><FileText className="size-5" /></span>
          <div><div className="text-[13px] font-extrabold">КП-2600118.pdf</div><div className="text-[11px] text-slate-500">отправлено менеджеру в Telegram</div></div>
        </div>
      </div>
    </div>
  );
}

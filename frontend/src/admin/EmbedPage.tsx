import { Check, Copy } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { api } from "../lib/api";
import { Card, Field, inputCls, PageHead, Segmented } from "./ui";

const GUIDES = [
  { name: "Tilda", text: "Добавьте блок T123 «HTML-код» и вставьте код. Опубликуйте страницу." },
  { name: "WordPress", text: "Блок «Произвольный HTML» в редакторе Gutenberg или виджет «HTML» в сайдбаре." },
  { name: "OpenCart", text: "Модуль «HTML-содержимое» или шаблон information/information.twig." },
  { name: "Битрикс, Wix, свой сайт", text: "Любое место, где можно вставить HTML. Кнопка-окно подключается одной строкой перед </body>." },
];

export default function EmbedPage() {
  const [params] = useSearchParams();
  const [calcs, setCalcs] = useState<any[]>([]);
  const [slug, setSlug] = useState(params.get("calc") || "metal");
  const [mode, setMode] = useState<"block" | "button">("block");
  const [header, setHeader] = useState(true);
  const [label, setLabel] = useState("Рассчитать стоимость");
  const [color, setColor] = useState("#f97316");
  const [copied, setCopied] = useState(false);
  const [frameH, setFrameH] = useState(760);
  const frameRef = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    const on = (e: MessageEvent) => {
      if (e.source === frameRef.current?.contentWindow && e.data?.type === "calcpro:height" && e.data.height > 0) setFrameH(e.data.height);
    };
    window.addEventListener("message", on);
    return () => window.removeEventListener("message", on);
  }, []);
  useEffect(() => { api("/api/admin/calculators").then(setCalcs); }, []);
  useEffect(() => { const c = calcs.find((x) => x.slug === slug); if (c?.accent) setColor(c.accent); }, [slug, calcs]);
  const origin = location.origin;
  const code = mode === "block"
    ? `<div data-calcpro="${slug}"${header ? "" : ' data-header="0"'}></div>\n<script src="${origin}/widget.js" async></script>`
    : `<script src="${origin}/widget.js" data-calc="${slug}" data-mode="button"\n  data-label="${label}" data-color="${color}" async></script>`;
  const copy = () => { navigator.clipboard?.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 1500); };
  return (
    <>
      <PageHead title="Встраивание на сайт" sub="Скопируйте код и вставьте на любую страницу. Высота подстраивается автоматически" />
      <div className="grid gap-4 xl:grid-cols-[420px_minmax(0,1fr)]">
        <div className="space-y-4">
          <Card className="space-y-4 p-5">
            <Field label="Калькулятор"><select className={inputCls} value={slug} onChange={(e) => setSlug(e.target.value)}>{calcs.filter((c) => c.is_active).map((c) => <option key={c.id} value={c.slug}>{c.title}</option>)}</select></Field>
            <Field label="Вид"><Segmented value={mode} onChange={setMode} items={[{ value: "block", label: "Блок на странице" }, { value: "button", label: "Кнопка и окно" }]} /></Field>
            {mode === "block" ? (
              <label className="flex items-center gap-2 text-sm font-bold"><input type="checkbox" checked={header} onChange={(e) => setHeader(e.target.checked)} className="size-4" /> Показывать заголовок калькулятора</label>
            ) : (
              <div className="grid grid-cols-[1fr_120px] gap-3">
                <Field label="Текст кнопки"><input className={inputCls} value={label} onChange={(e) => setLabel(e.target.value)} /></Field>
                <Field label="Цвет"><input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-10 w-full cursor-pointer rounded-xl border border-line" /></Field>
              </div>
            )}
            <div className="relative">
              <pre className="whitespace-pre-wrap break-all rounded-2xl bg-[#0b1020] p-4 pr-12 text-[12.5px] leading-relaxed text-slate-200"><code>{code}</code></pre>
              <button onClick={copy} className="absolute right-2.5 top-2.5 grid size-9 place-items-center rounded-xl bg-white/10 text-white hover:bg-white/20">{copied ? <Check className="size-4" /> : <Copy className="size-4" />}</button>
            </div>
            <div className="text-xs text-muted">Прямая ссылка без сайта: <a className="font-bold text-brand" href={`/c/${slug}`} target="_blank">{origin}/c/{slug}</a></div>
          </Card>
          <Card className="divide-y divide-line">
            {GUIDES.map((g) => <div key={g.name} className="p-4"><div className="font-extrabold">{g.name}</div><div className="mt-0.5 text-sm text-muted">{g.text}</div></div>)}
          </Card>
        </div>
        <Card className="overflow-hidden">
          <div className="flex items-center gap-1.5 border-b border-line bg-slate-50 px-4 py-2.5">
            <span className="size-3 rounded-full bg-red-300" /><span className="size-3 rounded-full bg-amber-300" /><span className="size-3 rounded-full bg-emerald-300" />
            <span className="ml-3 flex-1 truncate rounded-lg bg-white px-3 py-1 text-xs text-muted ring-1 ring-line">ваш-сайт.ru/raschet</span>
          </div>
          {mode === "block" ? (
            <div className="bg-slate-50 p-5"><iframe ref={frameRef} key={slug + header} src={`/embed/${slug}?header=${header ? 1 : 0}`} style={{ height: frameH }} className="w-full border-0 transition-[height]" title="Предпросмотр" /></div>
          ) : (
            <div className="relative h-[520px] bg-[repeating-linear-gradient(0deg,#fff,#fff_38px,#f1f5f9_38px,#f1f5f9_40px)] p-8">
              <div className="h-6 w-1/2 rounded bg-slate-200" /><div className="mt-4 h-4 w-3/4 rounded bg-slate-100" /><div className="mt-2 h-4 w-2/3 rounded bg-slate-100" />
              <span className="absolute bottom-6 right-6 rounded-2xl px-5 py-3.5 text-[15px] font-bold text-white shadow-xl" style={{ background: color }}>{label}</span>
            </div>
          )}
        </Card>
      </div>
    </>
  );
}

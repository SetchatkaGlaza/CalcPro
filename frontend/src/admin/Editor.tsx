import { AlertTriangle, ArrowLeft, Braces, Calculator, CheckCircle2, Eye, History, ListChecks, Plus, RotateCcw, Save, SlidersHorizontal, Tags, Trash2, Undo2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router";
import { CalcWidget } from "../calc/Widget";
import { CHOICE, NUMERIC, compute, fmtNum } from "../engine/compute";
import type { Config } from "../engine/types";
import { api } from "../lib/api";
import { dateTime, money } from "../lib/format";
import { Button, Card, Empty, Field, inputCls, Modal, useToast } from "./ui";
import { checkFormula, knownVars, scopes } from "./validate";

type Tab = "prices" | "options" | "formulas" | "steps" | "total" | "json" | "history";
const TABS: { id: Tab; label: string; icon: any }[] = [
  { id: "prices", label: "Цены", icon: SlidersHorizontal },
  { id: "options", label: "Варианты", icon: Tags },
  { id: "formulas", label: "Формулы и смета", icon: Calculator },
  { id: "steps", label: "Шаги и поля", icon: ListChecks },
  { id: "total", label: "Итог и КП", icon: CheckCircle2 },
  { id: "json", label: "JSON", icon: Braces },
  { id: "history", label: "История", icon: History },
];

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const numVal = (v: string) => (v.trim() === "" ? 0 : Number(v.replace(",", ".")));

export default function Editor() {
  const { id } = useParams();
  const toast = useToast();
  const [meta, setMeta] = useState<any>(null);
  const [saved, setSaved] = useState<Config | null>(null);
  const [draft, setDraft] = useState<Config | null>(null);
  const [tab, setTab] = useState<Tab>("prices");
  const [serverErrors, setServerErrors] = useState<{ path: string; message: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(false);
  const [comment, setComment] = useState("");

  const load = () => api(`/api/admin/calculators/${id}`).then((r) => { setMeta(r); setSaved(r.config); setDraft(clone(r.config)); setServerErrors([]); });
  useEffect(() => { load(); }, [id]);

  const dirty = useMemo(() => JSON.stringify(saved) !== JSON.stringify(draft), [saved, draft]);
  const test = useMemo(() => {
    if (!draft) return null;
    try { return { r: compute(draft, {}), err: "" }; } catch (e: any) { return { r: null, err: e.message as string }; }
  }, [draft]);
  const before = useMemo(() => { try { return saved ? compute(saved, {}).total : 0; } catch { return 0; } }, [saved]);

  if (!draft || !meta) return <div className="skeleton h-[600px]" />;
  const upd = (fn: (c: Config) => void) => setDraft((d) => { const c = clone(d!); fn(c); return c; });

  async function save() {
    setBusy(true);
    try {
      const r = await api(`/api/admin/calculators/${id}`, { method: "PUT", json: { config: draft, comment } });
      setMeta(r); setSaved(r.config); setDraft(clone(r.config)); setServerErrors([]); setComment("");
      toast(`Сохранено, версия ${r.version}. Сайт уже считает по новым ценам`);
    } catch (e: any) {
      setServerErrors(e.data?.errors ?? [{ path: "", message: e.message }]);
      toast("Есть ошибки, изменения не сохранены", "err");
    } finally { setBusy(false); }
  }

  const delta = test?.r ? test.r.total - before : 0;
  return (
    <>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Link to="/admin/calculators" className="grid size-10 place-items-center rounded-xl border border-line bg-white hover:border-slate-300"><ArrowLeft className="size-4" /></Link>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="size-3 rounded-full" style={{ background: draft.theme?.accent }} />
            <h1 className="truncate text-[22px] font-extrabold tracking-tight">{draft.title}</h1>
            <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-xs font-bold text-muted">v{meta.version}</span>
          </div>
          <div className="text-sm text-muted">{test?.r && <span className="mr-2 font-bold text-ink tnum">{money(test.r.total, test.r.currency)}</span>}{dirty ? <span className="font-bold text-amber-600">Есть несохранённые изменения</span> : "Все изменения сохранены"}</div>
        </div>
        <Button icon={<Eye className="size-4" />} onClick={() => setPreview(true)}>Предпросмотр</Button>
        {dirty && <Button variant="ghost" icon={<Undo2 className="size-4" />} onClick={() => { setDraft(clone(saved!)); setServerErrors([]); }}>Отменить</Button>}
        <Button variant="primary" icon={<Save className="size-4" />} busy={busy} disabled={!dirty} onClick={save}>Сохранить</Button>
      </div>

      <div className="no-scrollbar mb-4 flex gap-1 overflow-x-auto rounded-2xl border border-line bg-white p-1">
        {TABS.map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)} className={`flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-bold transition ${tab === t.id ? "bg-ink text-white" : "text-muted hover:text-ink"}`}><t.icon className="size-4" />{t.label}</button>
        ))}
      </div>

      <div className={`grid gap-4 ${tab === "formulas" || tab === "json" ? "" : "xl:grid-cols-[minmax(0,1fr)_340px]"}`}>
        <div className="min-w-0">
          {serverErrors.length > 0 && (
            <Card className="mb-4 border-red-200 bg-red-50 p-4">
              <div className="mb-2 flex items-center gap-2 font-extrabold text-red-700"><AlertTriangle className="size-4" /> Сервер не принял конфиг</div>
              <ul className="space-y-1 text-sm text-red-700">{serverErrors.map((e, i) => <li key={i}><code className="rounded bg-white px-1.5 text-xs">{e.path || "конфиг"}</code> {e.message}</li>)}</ul>
            </Card>
          )}
          {test?.err && (tab === "formulas" || tab === "json") && (
            <div className="mb-4 flex items-center gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700"><AlertTriangle className="size-4 shrink-0" /> Расчёт не выполняется: {test.err}</div>
          )}
          {tab === "prices" && <PricesTab cfg={draft} upd={upd} />}
          {tab === "options" && <OptionsTab cfg={draft} upd={upd} />}
          {tab === "formulas" && <FormulasTab cfg={draft} upd={upd} ctx={test?.r?.ctx} />}
          {tab === "steps" && <StepsTab cfg={draft} upd={upd} />}
          {tab === "total" && <TotalTab cfg={draft} upd={upd} />}
          {tab === "json" && <JsonTab cfg={draft} onApply={(c) => { setDraft(c); toast("JSON применён к черновику"); }} />}
          {tab === "history" && <HistoryTab id={Number(id)} isDemo={meta.is_demo} version={meta.version} onRestored={load} />}
        </div>
        <div className={`space-y-3 xl:sticky xl:top-4 xl:self-start ${tab === "formulas" || tab === "json" ? "hidden" : ""}`}>
          <Card className="p-5">
            <div className="text-xs font-bold uppercase tracking-wider text-muted">Проверочный расчёт</div>
            <div className="text-xs text-muted">на значениях по умолчанию</div>
            {test?.r ? (
              <>
                <div className="mt-3 text-[30px] font-extrabold tracking-tight tnum">{money(test.r.total, test.r.currency)}</div>
                {dirty && delta !== 0 && <div className={`text-sm font-bold ${delta > 0 ? "text-emerald-600" : "text-red-600"}`}>{delta > 0 ? "+" : ""}{fmtNum(delta, 0)} ₽ к сохранённой версии</div>}
                <div className="mt-3 space-y-1.5">
                  {test.r.groups.map((g) => <div key={g.key} className="flex justify-between text-sm"><span className="text-muted">{g.title}</span><b className="tnum">{fmtNum(g.amount, 0)}</b></div>)}
                  {test.r.summary.map((s) => <div key={s.key} className="flex justify-between text-sm"><span className="text-muted">{s.label}</span><b className="tnum">{s.text}</b></div>)}
                </div>
                {test.r.lines.length > 0 && (
                  <details className="mt-3 text-sm">
                    <summary className="cursor-pointer font-bold text-brand">Строки сметы ({test.r.lines.length})</summary>
                    <div className="mt-2 space-y-1.5">{test.r.lines.map((l) => <div key={l.key} className="flex justify-between gap-2 text-[12.5px]"><span className="text-muted">{l.title}</span><b className="shrink-0 tnum">{fmtNum(l.amount, 0)}</b></div>)}</div>
                  </details>
                )}
              </>
            ) : (
              <div className="mt-3 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{test?.err}</div>
            )}
          </Card>
          {dirty && (
            <Card className="p-4">
              <Field label="Комментарий к версии"><input className={inputCls} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Металл подорожал на 6%" /></Field>
            </Card>
          )}
          <Card className="p-4 text-[13px] leading-relaxed text-muted">
            Цены проверяются сервером при сохранении. Клиенты увидят новый расчёт сразу, а уже выданные КП сохраняют цены на момент заявки.
          </Card>
        </div>
      </div>
      <Modal open={preview} onClose={() => setPreview(false)} title="Предпросмотр черновика" wide>
        <div className="max-h-[78vh] overflow-y-auto rounded-2xl bg-slate-50 p-4">{test?.r ? <CalcWidget key={JSON.stringify(draft).length} cfg={draft} preview /> : <Empty>Исправьте ошибки, чтобы открыть предпросмотр</Empty>}</div>
      </Modal>
    </>
  );
}

type TabP = { cfg: Config; upd: (fn: (c: Config) => void) => void };

function PricesTab({ cfg, upd }: TabP) {
  const groups = [...new Set((cfg.params ?? []).map((p) => p.group || "Прочее"))];
  const [adding, setAdding] = useState(false);
  const [np, setNp] = useState({ key: "", label: "", value: "0", unit: "₽", group: groups[0] || "Прочее" });
  if (!cfg.params?.length) return <Empty>У этого калькулятора нет редактируемых цен: все значения заданы в вариантах и формулах.</Empty>;
  return (
    <div className="space-y-4">
      {groups.map((g) => (
        <Card key={g} className="overflow-hidden">
          <div className="border-b border-line bg-slate-50/70 px-5 py-3 font-extrabold">{g}</div>
          <div className="divide-y divide-line">
            {cfg.params.map((p, i) => (p.group || "Прочее") !== g ? null : (
              <div key={p.key} className="grid items-center gap-3 px-5 py-3 sm:grid-cols-[1fr_180px_40px]">
                <div className="min-w-0">
                  <input value={p.label} onChange={(e) => upd((c) => { c.params[i].label = e.target.value; })} className="w-full bg-transparent text-sm font-bold outline-none" />
                  <code className="text-xs text-slate-400">{p.key}</code>
                </div>
                <div className="flex items-center rounded-xl border border-line bg-white pr-3 focus-within:border-brand">
                  <input type="number" step="any" value={p.value} onChange={(e) => upd((c) => { c.params[i].value = numVal(e.target.value); })} className="w-full bg-transparent px-3 py-2 text-right font-extrabold outline-none tnum" />
                  <span className="shrink-0 text-xs font-bold text-muted">{p.unit}</span>
                </div>
                <button onClick={() => upd((c) => { c.params.splice(i, 1); })} className="grid size-9 place-items-center rounded-xl text-slate-400 hover:bg-red-50 hover:text-red-600" title="Удалить"><Trash2 className="size-4" /></button>
              </div>
            ))}
          </div>
        </Card>
      ))}
      {!adding ? <Button icon={<Plus className="size-4" />} onClick={() => setAdding(true)}>Добавить параметр</Button> : (
        <Card className="grid gap-3 p-4 sm:grid-cols-5">
          <Field label="Ключ (для формул)"><input className={inputCls} value={np.key} onChange={(e) => setNp({ ...np, key: e.target.value.replace(/[^A-Za-z0-9_]/g, "") })} placeholder="paint_price" /></Field>
          <Field label="Название" className="sm:col-span-2"><input className={inputCls} value={np.label} onChange={(e) => setNp({ ...np, label: e.target.value })} /></Field>
          <Field label="Значение"><input className={inputCls} value={np.value} onChange={(e) => setNp({ ...np, value: e.target.value })} /></Field>
          <Field label="Группа"><input className={inputCls} value={np.group} onChange={(e) => setNp({ ...np, group: e.target.value })} /></Field>
          <div className="flex gap-2 sm:col-span-5">
            <Button variant="primary" disabled={!np.key || !np.label} onClick={() => { upd((c) => { c.params.push({ key: np.key, label: np.label, value: numVal(np.value), unit: np.unit, group: np.group }); }); setAdding(false); }}>Добавить</Button>
            <Button variant="ghost" onClick={() => setAdding(false)}>Отмена</Button>
          </div>
        </Card>
      )}
    </div>
  );
}

function OptionsTab({ cfg, upd }: TabP) {
  const list: { si: number; fi: number }[] = [];
  cfg.steps.forEach((s, si) => s.fields.forEach((f, fi) => CHOICE.has(f.type) && list.push({ si, fi })));
  return (
    <div className="space-y-4">
      {list.map(({ si, fi }) => {
        const f = cfg.steps[si].fields[fi];
        const keys = [...new Set((f.options ?? []).flatMap((o) => Object.keys(o.data ?? {})))];
        return (
          <Card key={f.id} className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-line bg-slate-50/70 px-5 py-3">
              <div><span className="font-extrabold">{f.label}</span> <code className="ml-1 text-xs text-slate-400">{f.id}</code></div>
              <span className="text-xs font-bold text-muted">Шаг {si + 1}</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="text-left text-[11px] font-bold uppercase tracking-wide text-muted"><th className="px-4 py-2">Подпись</th><th className="px-2 py-2">Подсказка</th>{keys.map((k) => <th key={k} className="px-2 py-2 text-right font-mono normal-case">{f.id}_{k}</th>)}<th /></tr></thead>
                <tbody>
                  {(f.options ?? []).map((o, oi) => (
                    <tr key={oi} className="border-t border-line">
                      <td className="px-4 py-2"><input className={`${inputCls} !py-1.5 min-w-[150px] font-bold`} value={o.label} onChange={(e) => upd((c) => { c.steps[si].fields[fi].options![oi].label = e.target.value; })} /></td>
                      <td className="px-2 py-2"><input className={`${inputCls} !py-1.5 min-w-[130px] text-slate-500`} value={o.hint ?? ""} onChange={(e) => upd((c) => { c.steps[si].fields[fi].options![oi].hint = e.target.value; })} /></td>
                      {keys.map((k) => (
                        <td key={k} className="px-2 py-2"><input type="number" step="any" className={`${inputCls} !w-20 !py-1.5 text-right font-extrabold tnum`} value={Number(o.data?.[k] ?? 0)} onChange={(e) => upd((c) => { const op = c.steps[si].fields[fi].options![oi]; op.data = { ...(op.data ?? {}), [k]: numVal(e.target.value) }; })} /></td>
                      ))}
                      <td className="px-2"><button disabled={(f.options ?? []).length <= 1} onClick={() => upd((c) => { const fl = c.steps[si].fields[fi]; fl.options!.splice(oi, 1); if (!fl.options!.some((x) => x.value === fl.default)) fl.default = fl.options![0].value; })} className="grid size-8 place-items-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30"><Trash2 className="size-4" /></button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="border-t border-line px-4 py-2.5">
              <button className="flex items-center gap-1.5 text-sm font-bold text-brand" onClick={() => upd((c) => { const fl = c.steps[si].fields[fi]; const base = fl.options![fl.options!.length - 1]; fl.options!.push({ ...clone(base), value: `opt${Date.now().toString(36)}`, label: "Новый вариант", badge: base.badge }); })}><Plus className="size-4" /> Вариант</button>
            </div>
          </Card>
        );
      })}
    </div>
  );
}

function FormulaInput({ value, onChange, scope, placeholder }: { value: any; onChange: (v: string) => void; scope: Set<string>; placeholder?: string }) {
  const err = checkFormula(value, scope);
  return (
    <div className="min-w-0">
      <input value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} spellCheck={false}
        className={`w-full rounded-lg border bg-slate-50 px-2.5 py-1.5 font-mono text-[12.5px] outline-none transition focus:bg-white ${err ? "border-red-300 text-red-700" : "border-line focus:border-brand"}`} />
      {err && <div className="mt-0.5 text-[11.5px] font-semibold text-red-600">{err}</div>}
    </div>
  );
}

function FormulasTab({ cfg, upd, ctx }: TabP & { ctx?: Record<string, any> }) {
  const sc = scopes(cfg);
  const vars = knownVars(cfg);
  const groups = { materials: "Материалы", work: "Работа", delivery: "Доставка", ...(cfg.groups ?? {}) };
  const asFormula = (v: string) => (v.trim() !== "" && !Number.isNaN(Number(v)) ? Number(v) : v);
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_280px]">
      <div className="min-w-0 space-y-4">
        <Card className="overflow-hidden">
          <div className="border-b border-line bg-slate-50/70 px-5 py-3"><b>Промежуточные расчёты</b><div className="text-xs text-muted">Считаются по порядку, каждый можно использовать в следующих и в смете</div></div>
          <div className="divide-y divide-line">
            {(cfg.calc ?? []).map((c, i) => (
              <div key={i} className="grid items-start gap-2 px-4 py-2.5 md:grid-cols-[170px_minmax(0,1fr)_110px_32px]">
                <div><input value={c.label ?? ""} onChange={(e) => upd((x) => { x.calc[i].label = e.target.value; })} className="w-full bg-transparent text-sm font-bold outline-none" /><code className="text-[11.5px] text-slate-400">{c.key}</code></div>
                <FormulaInput value={c.formula} scope={sc.calcScopes[i]} onChange={(v) => upd((x) => { x.calc[i].formula = v; })} />
                <div className="pt-1.5 text-right text-sm font-extrabold text-ink-2 tnum">{ctx && c.key in ctx ? fmtNum(ctx[c.key], 2) : "-"}</div>
                <button onClick={() => upd((x) => { x.calc.splice(i, 1); })} className="grid size-8 place-items-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="size-4" /></button>
              </div>
            ))}
          </div>
          <div className="border-t border-line px-4 py-2.5"><button className="flex items-center gap-1.5 text-sm font-bold text-brand" onClick={() => upd((x) => { x.calc.push({ key: `calc_${(x.calc?.length ?? 0) + 1}`, label: "Новый расчёт", formula: "0" }); })}><Plus className="size-4" /> Расчёт</button></div>
        </Card>
        <Card className="overflow-hidden">
          <div className="border-b border-line bg-slate-50/70 px-5 py-3"><b>Строки сметы</b><div className="text-xs text-muted">Сумма строки = количество × цена. «Условие» скрывает строку, если результат 0</div></div>
          <div className="divide-y divide-line">
            {(cfg.lines ?? []).map((l, i) => (
              <div key={i} className="space-y-2 px-4 py-3">
                <div className="flex gap-2">
                  <input value={l.title} onChange={(e) => upd((x) => { x.lines[i].title = e.target.value; })} className={`${inputCls} !py-1.5 font-bold`} />
                  <select value={l.group ?? "materials"} onChange={(e) => upd((x) => { x.lines[i].group = e.target.value; })} className={`${inputCls} !w-36 !py-1.5`}>{Object.entries(groups).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                  <button onClick={() => upd((x) => { x.lines.splice(i, 1); })} className="grid size-9 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="size-4" /></button>
                </div>
                <div className="grid gap-2 md:grid-cols-[1fr_70px_1fr_1fr]">
                  <label className="text-[11px] font-bold text-muted">Количество<FormulaInput value={l.qty ?? 1} scope={sc.full} onChange={(v) => upd((x) => { x.lines[i].qty = asFormula(v); })} /></label>
                  <label className="text-[11px] font-bold text-muted">Ед.<input value={l.unit ?? ""} onChange={(e) => upd((x) => { x.lines[i].unit = e.target.value; })} className="w-full rounded-lg border border-line px-2 py-1.5 text-[12.5px]" /></label>
                  <label className="text-[11px] font-bold text-muted">Цена за ед.<FormulaInput value={l.price ?? 0} scope={sc.full} onChange={(v) => upd((x) => { x.lines[i].price = asFormula(v); })} /></label>
                  <label className="text-[11px] font-bold text-muted">Условие<FormulaInput value={l.when ?? "1"} scope={sc.full} onChange={(v) => upd((x) => { x.lines[i].when = v; })} placeholder="всегда" /></label>
                </div>
              </div>
            ))}
          </div>
          <div className="border-t border-line px-4 py-2.5"><button className="flex items-center gap-1.5 text-sm font-bold text-brand" onClick={() => upd((x) => { x.lines.push({ key: `line_${Date.now().toString(36)}`, group: "work", title: "Новая работа", qty: 1, unit: "усл.", price: 0 }); })}><Plus className="size-4" /> Строка сметы</button></div>
        </Card>
      </div>
      <Card className="h-fit p-4 xl:sticky xl:top-4">
        <div className="font-extrabold">Переменные</div>
        <div className="mb-2 text-xs text-muted">Функции: min, max, round, ceil, floor, roundup(x, шаг), clamp, if. Условие: a &gt; 1 ? x : y</div>
        <div className="max-h-[60vh] space-y-3 overflow-y-auto pr-1">
          {vars.map((g) => g.items.length ? (
            <div key={g.title}>
              <div className="mb-1 text-[11px] font-bold uppercase tracking-wide text-slate-400">{g.title}</div>
              <div className="flex flex-wrap gap-1">{g.items.map((v) => <button key={v.name} title={v.hint} onClick={() => navigator.clipboard?.writeText(v.name)} className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[11.5px] text-ink-2 hover:bg-brand-soft">{v.name}</button>)}</div>
            </div>
          ) : null)}
        </div>
      </Card>
    </div>
  );
}

function StepsTab({ cfg, upd }: TabP) {
  return (
    <div className="space-y-4">
      {cfg.steps.map((s, si) => (
        <Card key={s.id} className="p-5">
          <div className="grid gap-3 sm:grid-cols-[60px_1fr_1.4fr]">
            <div className="grid size-12 place-items-center rounded-2xl bg-ink text-lg font-extrabold text-white">{si + 1}</div>
            <Field label="Заголовок шага"><input className={inputCls} value={s.title} onChange={(e) => upd((c) => { c.steps[si].title = e.target.value; })} /></Field>
            <Field label="Подсказка"><input className={inputCls} value={s.hint ?? ""} onChange={(e) => upd((c) => { c.steps[si].hint = e.target.value; })} /></Field>
          </div>
          <div className="mt-4 space-y-2">
            {s.fields.map((f, fi) => (
              <div key={f.id} className="grid items-end gap-2 rounded-2xl bg-slate-50 p-3 md:grid-cols-[1.4fr_repeat(4,minmax(0,1fr))]">
                <Field label={`${f.type === "cards" ? "Карточки" : f.type === "select" ? "Список" : f.type === "slider" ? "Ползунок" : f.type === "number" ? "Число" : "Галочка"} · ${f.id}`}>
                  <input className={inputCls} value={f.label} onChange={(e) => upd((c) => { c.steps[si].fields[fi].label = e.target.value; })} />
                </Field>
                {NUMERIC.has(f.type) ? (
                  <>
                    {(["min", "max", "step", "default"] as const).map((k) => (
                      <Field key={k} label={{ min: "Мин.", max: "Макс.", step: "Шаг", default: "По умолчанию" }[k]}>
                        <input type="number" step="any" className={inputCls} value={Number(f[k] ?? 0)} onChange={(e) => upd((c) => { (c.steps[si].fields[fi] as any)[k] = numVal(e.target.value); })} />
                      </Field>
                    ))}
                  </>
                ) : f.type === "checkbox" ? (
                  <label className="flex items-center gap-2 pb-3 text-sm font-bold md:col-span-4"><input type="checkbox" checked={Boolean(f.default)} onChange={(e) => upd((c) => { c.steps[si].fields[fi].default = e.target.checked; })} className="size-4" /> Отмечено по умолчанию</label>
                ) : (
                  <Field label="По умолчанию" className="md:col-span-4">
                    <select className={inputCls} value={String(f.default ?? "")} onChange={(e) => upd((c) => { c.steps[si].fields[fi].default = e.target.value; })}>{(f.options ?? []).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
                  </Field>
                )}
              </div>
            ))}
          </div>
        </Card>
      ))}
      <div className="text-sm text-muted">Структура шагов и новые типы полей меняются во вкладке JSON: например, добавить вопрос «Утепление пола» с собственной ценой.</div>
    </div>
  );
}

function TotalTab({ cfg, upd }: TabP) {
  const sc = scopes(cfg);
  const q = cfg.quote ?? {};
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="space-y-3 p-5">
        <h3 className="font-extrabold">Калькулятор</h3>
        <Field label="Название"><input className={inputCls} value={cfg.title} onChange={(e) => upd((c) => { c.title = e.target.value; })} /></Field>
        <Field label="Подзаголовок"><input className={inputCls} value={cfg.subtitle ?? ""} onChange={(e) => upd((c) => { c.subtitle = e.target.value; })} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Цвет"><div className="flex gap-2"><input type="color" value={cfg.theme?.accent ?? "#f97316"} onChange={(e) => upd((c) => { c.theme = { ...(c.theme ?? {}), accent: e.target.value }; })} className="h-10 w-12 cursor-pointer rounded-lg border border-line" /><input className={inputCls} value={cfg.theme?.accent ?? ""} onChange={(e) => upd((c) => { c.theme = { ...(c.theme ?? {}), accent: e.target.value }; })} /></div></Field>
          <Field label="Схема"><select className={inputCls} value={cfg.theme?.schema ?? "none"} onChange={(e) => upd((c) => { c.theme = { ...(c.theme ?? {}), schema: e.target.value as any }; })}><option value="building">Здание (фасад и план)</option><option value="rooms">План квартиры</option><option value="none">Без схемы</option></select></Field>
        </div>
      </Card>
      <Card className="space-y-3 p-5">
        <h3 className="font-extrabold">Итог</h3>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Округлять итог до, ₽"><input type="number" className={inputCls} value={cfg.total?.round ?? 0} onChange={(e) => upd((c) => { c.total = { ...(c.total ?? {}), round: numVal(e.target.value) }; })} /></Field>
          <Field label="Минимальный заказ (формула)"><FormulaInput value={cfg.total?.min ?? ""} scope={sc.full} onChange={(v) => upd((c) => { c.total = { ...(c.total ?? {}), min: v }; })} /></Field>
        </div>
        <Field label="Скидка, % (формула)" hint="Например: area >= 1000 ? 3 : 0"><FormulaInput value={cfg.total?.discount ?? "0"} scope={sc.full} onChange={(v) => upd((c) => { c.total = { ...(c.total ?? {}), discount: v }; })} /></Field>
        <Field label="Подпись скидки"><input className={inputCls} value={cfg.total?.discount_title ?? ""} onChange={(e) => upd((c) => { c.total = { ...(c.total ?? {}), discount_title: e.target.value }; })} placeholder="Скидка {discount_pct}%" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="НДС в цене, %"><select className={inputCls} value={String(cfg.vat?.rate ?? 0)} onChange={(e) => upd((c) => { const r = Number(e.target.value); c.vat = r ? { rate: r, included: true } : undefined; })}>{[0, 22, 10, 7, 5].map((r) => <option key={r} value={r}>{r ? `${r}%` : "не выделять"}</option>)}</select></Field>
        </div>
      </Card>
      <Card className="space-y-3 p-5 lg:col-span-2">
        <div className="flex items-center justify-between"><h3 className="font-extrabold">Коммерческое предложение (PDF)</h3>
          <label className="flex items-center gap-2 text-sm font-bold"><input type="checkbox" checked={q.enabled !== false} onChange={(e) => upd((c) => { c.quote = { ...(c.quote ?? {}), enabled: e.target.checked }; })} className="size-4" /> Выдавать КП</label></div>
        <div className="grid gap-3 sm:grid-cols-[1fr_160px]">
          <Field label="Заголовок КП"><input className={inputCls} value={q.title ?? ""} onChange={(e) => upd((c) => { c.quote = { ...(c.quote ?? {}), title: e.target.value }; })} /></Field>
          <Field label="Цена действует, дней"><input type="number" className={inputCls} value={q.valid_days ?? 14} onChange={(e) => upd((c) => { c.quote = { ...(c.quote ?? {}), valid_days: numVal(e.target.value) }; })} /></Field>
        </div>
        <Field label="Вступление"><textarea rows={2} className={inputCls} value={q.intro ?? ""} onChange={(e) => upd((c) => { c.quote = { ...(c.quote ?? {}), intro: e.target.value }; })} /></Field>
        <Field label="Условия (каждое с новой строки)"><textarea rows={4} className={inputCls} value={(q.notes ?? []).join("\n")} onChange={(e) => upd((c) => { c.quote = { ...(c.quote ?? {}), notes: e.target.value.split("\n").filter((x) => x.trim()) }; })} /></Field>
      </Card>
    </div>
  );
}

function JsonTab({ cfg, onApply }: { cfg: Config; onApply: (c: Config) => void }) {
  const [text, setText] = useState(() => JSON.stringify(cfg, null, 2));
  const [err, setErr] = useState("");
  useEffect(() => setText(JSON.stringify(cfg, null, 2)), [cfg]);
  return (
    <Card className="p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="text-sm text-muted">Полный конфиг: шаги, поля, формулы. Изменения применяются к черновику, сохранение кнопкой сверху.</div>
        <Button variant="primary" onClick={() => { try { const c = JSON.parse(text); setErr(""); onApply(c); } catch (e: any) { setErr(e.message); } }}>Применить</Button>
      </div>
      {err && <div className="mb-2 rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600">{err}</div>}
      <textarea value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} className="h-[65vh] w-full rounded-2xl bg-[#0b1020] p-4 font-mono text-[12.5px] leading-relaxed text-slate-200 outline-none" />
    </Card>
  );
}

function HistoryTab({ id, isDemo, version, onRestored }: { id: number; isDemo: boolean; version: number; onRestored: () => void }) {
  const toast = useToast();
  const [list, setList] = useState<any[]>([]);
  useEffect(() => { api(`/api/admin/calculators/${id}/versions`).then(setList); }, [id, version]);
  const restore = async (v: any) => {
    if (!confirm(`Вернуть цены и формулы версии ${v.version}?`)) return;
    await api(`/api/admin/calculators/${id}/versions/${v.id}/restore`, { method: "POST" });
    toast(`Восстановлена версия ${v.version}`);
    onRestored();
  };
  const reset = async () => {
    if (!confirm("Вернуть демо-настройки этого калькулятора?")) return;
    await api(`/api/admin/calculators/${id}/reset`, { method: "POST" });
    toast("Демо-настройки восстановлены");
    onRestored();
  };
  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between border-b border-line px-5 py-3"><b>Версии конфига</b>{isDemo && <Button variant="ghost" icon={<RotateCcw className="size-4" />} onClick={reset}>Сбросить к демо</Button>}</div>
      <div className="divide-y divide-line">
        {list.map((v) => (
          <div key={v.id} className="flex items-center gap-3 px-5 py-3">
            <span className={`grid size-10 place-items-center rounded-xl text-sm font-extrabold ${v.version === version ? "bg-ink text-white" : "bg-slate-100"}`}>v{v.version}</span>
            <div className="min-w-0 flex-1"><div className="truncate font-bold">{v.comment}</div><div className="text-xs text-muted">{dateTime(v.created_at)} · {v.author}</div></div>
            {v.version !== version ? <Button onClick={() => restore(v)} icon={<Undo2 className="size-4" />}>Вернуть</Button> : <span className="text-xs font-bold text-emerald-600">текущая</span>}
          </div>
        ))}
      </div>
    </Card>
  );
}

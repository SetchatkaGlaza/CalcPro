import { Code2, Copy, ExternalLink, Layers, Pencil, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { api } from "../lib/api";
import { Button, Card, Field, inputCls, Modal, PageHead, useToast } from "./ui";

const stats = (c: any): [number | string, string][] =>
  c.kind === "wizard"
    ? [[c.steps, "шагов"], [c.params, "цен"], [c.lines, "строк сметы"]]
    : [[c.fields, "полей"], [c.calc, "формул"], [c.lines || "-", "смета"]];

export default function Calculators() {
  const toast = useToast();
  const nav = useNavigate();
  const [list, setList] = useState<any[] | null>(null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ from_slug: "metal", slug: "", title: "" });
  const load = () => api("/api/admin/calculators").then(setList);
  useEffect(() => { load(); }, []);

  const toggle = async (c: any) => {
    await api(`/api/admin/calculators/${c.id}`, { method: "PATCH", json: { is_active: !c.is_active } });
    toast(c.is_active ? "Калькулятор скрыт с сайтов" : "Калькулятор снова работает");
    load();
  };
  const create = async () => {
    try {
      const r = await api("/api/admin/calculators", { method: "POST", json: form });
      toast("Копия создана");
      nav(`/admin/calculators/${r.id}`);
    } catch (e: any) {
      toast(e.message, "err");
    }
  };

  return (
    <>
      <PageHead title="Калькуляторы" sub="Один движок, разные ниши: шаги, поля и формулы задаются в конфиге">
        <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>Новый калькулятор</Button>
      </PageHead>
      <div className="stagger grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {(list ?? []).map((c) => (
          <Card key={c.id} className={`lift overflow-hidden ${c.is_active ? "" : "opacity-60"}`}>
            <div className="h-1.5" style={{ background: c.accent }} />
            <div className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="line-clamp-2 min-h-[44px] text-[17px] font-extrabold leading-snug">{c.title}</h3>
                  <div className="mt-0.5 font-mono text-xs text-muted">/{c.slug} · v{c.version}</div>
                </div>
                <button onClick={() => toggle(c)} className={`relative h-6 w-11 shrink-0 rounded-full transition ${c.is_active ? "bg-emerald-500" : "bg-slate-300"}`} title={c.is_active ? "Включён" : "Выключен"}>
                  <span className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-all ${c.is_active ? "left-[22px]" : "left-0.5"}`} />
                </button>
              </div>
              <p className="mt-2 line-clamp-2 min-h-[40px] text-sm text-muted">{c.subtitle}</p>
              <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                {stats(c).map(([v, l]) => (
                  <div key={String(l)} className="rounded-xl bg-slate-50 py-2"><div className="font-extrabold">{v}</div><div className="text-[11px] font-semibold text-muted">{l}</div></div>
                ))}
              </div>
              <div className="mt-4 flex gap-2">
                <Link to={`/admin/calculators/${c.id}`} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-ink py-2.5 text-sm font-bold text-white hover:bg-ink-2"><Pencil className="size-4" /> Цены и формулы</Link>
                <a href={`/c/${c.slug}`} target="_blank" className="grid w-11 place-items-center rounded-xl border border-line hover:border-slate-300" title="Открыть"><ExternalLink className="size-4" /></a>
                <Link to={`/admin/embed?calc=${c.slug}`} className="grid w-11 place-items-center rounded-xl border border-line hover:border-slate-300" title="Код для сайта"><Code2 className="size-4" /></Link>
              </div>
            </div>
          </Card>
        ))}
        <button onClick={() => setCreating(true)} className="flex min-h-[260px] flex-col items-center justify-center gap-3 rounded-3xl border-2 border-dashed border-line text-muted transition hover:border-slate-300 hover:text-ink">
          <span className="grid size-12 place-items-center rounded-2xl bg-white shadow-sm"><Layers className="size-6" /></span>
          <span className="font-bold">Собрать калькулятор на основе готового</span>
        </button>
      </div>
      <Modal open={creating} onClose={() => setCreating(false)} title="Новый калькулятор">
        <div className="space-y-3">
          <Field label="На основе">
            <select className={inputCls} value={form.from_slug} onChange={(e) => setForm({ ...form, from_slug: e.target.value })}>
              {(list ?? []).map((c) => <option key={c.id} value={c.slug}>{c.title}</option>)}
            </select>
          </Field>
          <Field label="Название"><input className={inputCls} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Расчёт навеса для автомобиля" /></Field>
          <Field label="Адрес (латиницей)" hint={`Ссылка: /c/${form.slug || "naves"}`}><input className={inputCls} value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") })} placeholder="naves" /></Field>
          <Button variant="primary" className="w-full" icon={<Copy className="size-4" />} onClick={create} disabled={!form.slug || form.title.length < 2}>Создать копию</Button>
        </div>
      </Modal>
    </>
  );
}

import { Copy, Download, ExternalLink, FileText, Mail, MessageCircle, Phone, Search, Send, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { fmtNum } from "../engine/compute";
import { api, withToken } from "../lib/api";
import { dateTime, money } from "../lib/format";
import { Button, Card, Empty, inputCls, PageHead, STATUS, StatusPill, useToast } from "./ui";

const METHOD_ICON: Record<string, any> = { phone: Phone, telegram: Send, whatsapp: MessageCircle, email: Mail };

function contactHref(method: string, c: string) {
  const digits = c.replace(/\D/g, "");
  if (method === "email") return `mailto:${c}`;
  if (method === "telegram") return c.startsWith("@") ? `https://t.me/${c.slice(1)}` : `https://t.me/+${digits}`;
  if (method === "whatsapp") return `https://wa.me/${digits}`;
  return `tel:+${digits}`;
}

export default function Leads() {
  const [params, setParams] = useSearchParams();
  const [calcs, setCalcs] = useState<any[]>([]);
  const [data, setData] = useState<any>(null);
  const [status, setStatus] = useState("");
  const [calc, setCalc] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const openId = Number(params.get("open")) || 0;

  const load = () => {
    const p = new URLSearchParams({ page: String(page), size: "15" });
    if (status) p.set("status", status);
    if (calc) p.set("calculator_id", calc);
    if (q) p.set("q", q);
    api(`/api/admin/leads?${p}`).then(setData);
  };
  useEffect(() => { api("/api/admin/calculators").then(setCalcs); }, []);
  useEffect(load, [status, calc, page]);
  useEffect(() => { const t = setTimeout(() => { setPage(1); load(); }, 300); return () => clearTimeout(t); }, [q]);

  const csv = () => {
    const p = new URLSearchParams();
    if (status) p.set("status", status);
    if (calc) p.set("calculator_id", calc);
    if (q) p.set("q", q);
    location.href = withToken(`/api/admin/leads.csv?${p}`);
  };
  const pages = data ? Math.max(1, Math.ceil(data.total / data.size)) : 1;

  return (
    <>
      <PageHead title="Заявки и КП" sub="Каждая заявка: пересчитанная сервером смета и PDF, который получил клиент">
        <Button icon={<Download className="size-4" />} onClick={csv}>Выгрузить CSV</Button>
      </PageHead>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1.5">
          {[["", "Все"], ...Object.entries(STATUS).map(([k, v]) => [k, v.label])].map(([k, l]) => (
            <button key={k} onClick={() => { setStatus(k); setPage(1); }} className={`rounded-xl px-3 py-2 text-sm font-bold transition ${status === k ? "bg-ink text-white" : "bg-white text-muted ring-1 ring-line hover:text-ink"}`}>
              {l}{k && data?.statuses ? <span className="ml-1.5 opacity-60">{data.statuses[k]}</span> : null}
            </button>
          ))}
        </div>
        <select value={calc} onChange={(e) => { setCalc(e.target.value); setPage(1); }} className={`${inputCls} !w-auto max-w-[260px]`}>
          <option value="">Все калькуляторы</option>
          {calcs.filter((c) => c.slug !== "vat").map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
        </select>
        <div className="relative ml-auto w-full min-w-[200px] sm:w-auto sm:max-w-xs sm:flex-1">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Имя, телефон, комментарий" className={`${inputCls} pl-9`} />
        </div>
      </div>
      <Card className="overflow-hidden">
        {!data ? <div className="skeleton m-5 h-64" /> : data.items.length === 0 ? <div className="p-5"><Empty>Заявок не найдено</Empty></div> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs font-bold uppercase tracking-wide text-muted"><th className="px-5 py-3">Номер</th><th className="px-3 py-3">Клиент</th><th className="px-3 py-3">Калькулятор</th><th className="px-3 py-3 text-right">Сумма</th><th className="px-3 py-3">Статус</th><th className="px-5 py-3 text-right">PDF</th></tr></thead>
              <tbody>
                {data.items.map((l: any) => {
                  const I = METHOD_ICON[l.contact_method] ?? Phone;
                  return (
                    <tr key={l.id} onClick={() => setParams({ open: String(l.id) })} className="cursor-pointer border-t border-line transition hover:bg-slate-50">
                      <td className="px-5 py-3"><div className="font-extrabold">{l.number}</div><div className="text-xs text-muted">{dateTime(l.created_at)}</div></td>
                      <td className="px-3 py-3"><div className="whitespace-nowrap font-bold">{l.name}</div><div className="flex items-center gap-1.5 whitespace-nowrap text-xs text-muted"><I className="size-3.5" />{l.contact}</div></td>
                      <td className="px-3 py-3 text-muted">{l.calculator}</td>
                      <td className="px-3 py-3 whitespace-nowrap text-right font-extrabold tnum">{money(l.total)}</td>
                      <td className="px-3 py-3"><StatusPill s={l.status} /></td>
                      <td className="px-5 py-3 text-right">
                        <a onClick={(e) => e.stopPropagation()} href={withToken(`/api/admin/leads/${l.id}/pdf`)} target="_blank" className="inline-grid size-9 place-items-center rounded-xl bg-red-50 text-red-600 hover:bg-red-100" title={l.expired ? "Ссылка у клиента истекла, менеджеру PDF доступен" : "Открыть КП"}><FileText className="size-4" /></a>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {data && pages > 1 && (
          <div className="flex items-center justify-between border-t border-line px-5 py-3 text-sm">
            <span className="text-muted">Всего {data.total}</span>
            <div className="flex gap-1">
              <Button variant="ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>Назад</Button>
              <span className="px-2 py-2.5 font-bold">{page} / {pages}</span>
              <Button variant="ghost" disabled={page >= pages} onClick={() => setPage(page + 1)}>Дальше</Button>
            </div>
          </div>
        )}
      </Card>
      <AnimatePresence>{openId > 0 && <LeadDrawer id={openId} onClose={() => setParams({})} onChange={load} />}</AnimatePresence>
    </>
  );
}

function LeadDrawer({ id, onClose, onChange }: { id: number; onClose: () => void; onChange: () => void }) {
  const toast = useToast();
  const [l, setL] = useState<any>(null);
  const [note, setNote] = useState("");
  useEffect(() => { api(`/api/admin/leads/${id}`).then((x) => { setL(x); setNote(x.manager_note || ""); }); }, [id]);
  const patch = async (body: any) => {
    await api(`/api/admin/leads/${id}`, { method: "PATCH", json: body });
    setL((x: any) => ({ ...x, ...body }));
    onChange();
    toast(body.status ? `Статус: ${STATUS[body.status].label}` : "Заметка сохранена");
  };
  const I = l ? METHOD_ICON[l.contact_method] ?? Phone : Phone;
  return (
    <>
      <motion.div className="fixed inset-0 z-40 bg-slate-900/30" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
      <motion.aside initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }} transition={{ type: "spring", stiffness: 300, damping: 32 }} className="fixed inset-y-0 right-0 z-50 w-full max-w-[560px] overflow-y-auto bg-white shadow-[var(--shadow-pop)]">
        {!l ? <div className="skeleton m-6 h-80" /> : (
          <div className="p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-muted">{l.calculator}</div>
                <h2 className="text-[24px] font-extrabold tracking-tight">{l.number}</h2>
                <div className="text-sm text-muted">{dateTime(l.created_at)} · версия цен {l.config_version}</div>
              </div>
              <button onClick={onClose} className="grid size-9 place-items-center rounded-full bg-slate-100 hover:bg-slate-200"><X className="size-4" /></button>
            </div>
            <div className="mt-5 rounded-2xl bg-slate-50 p-4">
              <div className="text-lg font-extrabold">{l.name}</div>
              <a href={contactHref(l.contact_method, l.contact)} target="_blank" className="mt-1 inline-flex items-center gap-2 font-bold text-brand"><I className="size-4" /> {l.contact}</a>
              {l.comment && <div className="mt-3 rounded-xl bg-white p-3 text-sm text-ink-2 ring-1 ring-line">«{l.comment}»</div>}
              <div className="mt-3 flex flex-wrap gap-1.5 text-xs text-muted">
                {l.utm?.utm_source && <span className="rounded-lg bg-white px-2 py-1 ring-1 ring-line">источник: {l.utm.utm_source}</span>}
                {l.source_url && <span className="truncate rounded-lg bg-white px-2 py-1 ring-1 ring-line">{l.source_url}</span>}
              </div>
            </div>
            <div className="mt-4 grid grid-cols-4 gap-1.5">
              {Object.entries(STATUS).map(([k, v]) => (
                <button key={k} onClick={() => patch({ status: k })} className={`rounded-xl py-2 text-sm font-bold transition ${l.status === k ? v.cls + " ring-2 ring-current" : "bg-white text-muted ring-1 ring-line hover:text-ink"}`}>{v.label}</button>
              ))}
            </div>
            <div className="mt-4 flex gap-2">
              <a href={withToken(`/api/admin/leads/${l.id}/pdf`)} target="_blank" className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-ink py-2.5 text-sm font-bold text-white"><FileText className="size-4" /> Открыть КП</a>
              <a href={l.online_url} target="_blank" className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-line py-2.5 text-sm font-bold"><ExternalLink className="size-4" /> Расчёт онлайн</a>
              <button onClick={() => { navigator.clipboard?.writeText(l.pdf_url); toast("Ссылка на КП скопирована"); }} className="grid w-11 place-items-center rounded-xl border border-line" title="Копировать ссылку для клиента"><Copy className="size-4" /></button>
            </div>
            <div className={`mt-2 text-xs ${l.expired ? "text-amber-600" : "text-muted"}`}>{l.expired ? "Срок ссылки для клиента истёк, PDF доступен только менеджеру" : `Ссылка для клиента действует до ${new Date(l.expires_at).toLocaleDateString("ru-RU")}`}</div>

            <h3 className="mt-6 font-extrabold">Параметры</h3>
            <div className="mt-2 grid grid-cols-2 gap-x-4 text-sm">
              {l.params.map((p: any) => <div key={p.label} className="flex justify-between gap-2 border-b border-line py-1.5"><span className="text-muted">{p.label}</span><b className="text-right">{p.value}</b></div>)}
            </div>
            <h3 className="mt-6 font-extrabold">Смета</h3>
            <div className="mt-2 overflow-hidden rounded-2xl ring-1 ring-line">
              <table className="w-full text-[13px]">
                <tbody>
                  {l.result.lines.map((x: any) => (
                    <tr key={x.key} className="border-t border-line first:border-0"><td className="px-3 py-2">{x.title}<div className="text-xs text-muted tnum">{fmtNum(x.qty)} {x.unit} × {fmtNum(x.price)}</div></td><td className="px-3 py-2 text-right font-bold tnum">{fmtNum(x.amount, 0)}</td></tr>
                  ))}
                  {l.result.discount > 0 && <tr className="border-t border-line"><td className="px-3 py-2 text-muted">{l.result.discount_title}</td><td className="px-3 py-2 text-right font-bold text-emerald-600 tnum">-{fmtNum(l.result.discount, 0)}</td></tr>}
                  <tr className="border-t border-line bg-slate-50"><td className="px-3 py-2.5 font-extrabold">Итого</td><td className="px-3 py-2.5 text-right text-base font-extrabold tnum">{money(l.total)}</td></tr>
                </tbody>
              </table>
            </div>
            <h3 className="mt-6 font-extrabold">Заметка менеджера</h3>
            <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} className={`${inputCls} mt-2`} placeholder="Созвонились, ждут проект до пятницы…" />
            <Button className="mt-2" onClick={() => patch({ manager_note: note })}>Сохранить заметку</Button>
          </div>
        )}
      </motion.aside>
    </>
  );
}

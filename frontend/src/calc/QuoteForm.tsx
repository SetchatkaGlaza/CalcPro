import { CheckCircle2, Download, FileText, Loader2, Mail, MessageCircle, Phone, Send, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { api } from "../lib/api";
import { money } from "../lib/format";
import { sessionId, track } from "../lib/track";
import type { Config } from "../engine/types";

const METHODS = [
  { id: "phone", label: "Звонок", icon: Phone, ph: "+7 (900) 000-00-00" },
  { id: "telegram", label: "Telegram", icon: Send, ph: "@username или телефон" },
  { id: "whatsapp", label: "WhatsApp", icon: MessageCircle, ph: "+7 (900) 000-00-00" },
  { id: "email", label: "E-mail", icon: Mail, ph: "name@company.ru" },
] as const;

type Done = { number: string; pdf_path: string; expires_at: string; total: number };

export function QuoteForm({ cfg, inputs, total, onClose, preview, embedded }: { cfg: Config; inputs: Record<string, any>; total: number; onClose: () => void; preview?: boolean; embedded?: boolean }) {
  const [name, setName] = useState("");
  const [method, setMethod] = useState<(typeof METHODS)[number]["id"]>("phone");
  const [contact, setContact] = useState("");
  const [comment, setComment] = useState("");
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState<Done | null>(null);
  const m = METHODS.find((x) => x.id === method)!;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    if (name.trim().length < 2) return setErr("Как к вам обращаться?");
    if (contact.trim().length < 3) return setErr("Укажите контакт для связи");
    if (!consent) return setErr("Нужно согласие на обработку данных");
    setBusy(true);
    try {
      const qs = new URLSearchParams(location.search);
      const utm: Record<string, string> = {};
      qs.forEach((v, k) => k.startsWith("utm_") && (utm[k] = v));
      const r = await api<Done>(`/api/v1/calculators/${cfg.slug}/leads`, {
        method: "POST",
        json: { inputs, name, contact, contact_method: method, comment, consent, website, utm,
          session_id: preview ? "" : sessionId(cfg.slug), source_url: qs.get("src") || location.href },
      });
      track(cfg.slug, "lead", 0, true);
      setDone(r);
    } catch (e: any) {
      setErr(e.message || "Не удалось отправить");
    } finally {
      setBusy(false);
    }
  }

  const exp = done ? new Date(done.expires_at).toLocaleDateString("ru-RU", { day: "numeric", month: "long" }) : "";
  return (
    <motion.div className={`fixed inset-0 z-50 grid justify-items-center bg-slate-900/50 p-3 backdrop-blur-sm ${embedded ? "items-start pt-3" : "items-center"}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <motion.div initial={{ y: 24, scale: 0.97, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} exit={{ y: 16, opacity: 0 }} transition={{ type: "spring", stiffness: 260, damping: 24 }}
        className="relative max-h-[94vh] w-full max-w-[460px] overflow-y-auto rounded-3xl bg-white p-6 shadow-[var(--shadow-pop)] sm:p-7">
        <button onClick={onClose} className="absolute right-4 top-4 grid size-9 place-items-center rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200" aria-label="Закрыть"><X className="size-4.5" /></button>
        <AnimatePresence mode="wait">
          {!done ? (
            <motion.form key="f" onSubmit={submit} exit={{ opacity: 0, x: -20 }}>
              <div className="acc-soft acc mb-4 inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-bold"><FileText className="size-3.5" /> Коммерческое предложение в PDF</div>
              <h3 className="text-[22px] font-extrabold leading-tight tracking-tight">Куда отправить расчёт?</h3>
              <p className="mt-1.5 text-sm text-slate-500">Сумма <b className="text-slate-900 tnum">{money(total, cfg.currency)}</b>. PDF откроется сразу, менеджер свяжется удобным способом.</p>
              <div className="mt-5 space-y-3">
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ваше имя" autoComplete="name" className="w-full rounded-2xl border-2 border-slate-200 px-4 py-3 text-[15px] font-semibold outline-none transition fw-acc" />
                <div className="grid grid-cols-4 gap-1.5 rounded-2xl bg-slate-100 p-1">
                  {METHODS.map((x) => (
                    <button type="button" key={x.id} onClick={() => setMethod(x.id)} className={`flex flex-col items-center gap-0.5 rounded-xl py-2 text-[11.5px] font-bold transition ${method === x.id ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"}`}>
                      <x.icon className={`size-4 ${method === x.id ? "acc" : ""}`} />{x.label}
                    </button>
                  ))}
                </div>
                <input value={contact} onChange={(e) => setContact(e.target.value)} placeholder={m.ph} inputMode={method === "email" ? "email" : method === "telegram" ? "text" : "tel"} className="w-full rounded-2xl border-2 border-slate-200 px-4 py-3 text-[15px] font-semibold outline-none transition fw-acc" />
                <textarea value={comment} onChange={(e) => setComment(e.target.value)} rows={2} placeholder="Комментарий (необязательно)" className="w-full resize-none rounded-2xl border-2 border-slate-200 px-4 py-3 text-sm outline-none transition fw-acc" />
                <input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} className="hidden" aria-hidden name="website" />
                <label className="flex cursor-pointer items-start gap-2.5 text-[12.5px] leading-snug text-slate-500">
                  <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 size-4 accent-[var(--accent)]" />
                  <span>Согласен на обработку персональных данных{cfg.privacy_url ? <> по <a href={cfg.privacy_url} target="_blank" rel="noreferrer" className="underline">политике конфиденциальности</a></> : ""} для подготовки предложения</span>
                </label>
              </div>
              {err && <div className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600">{err}</div>}
              <button disabled={busy} className="btn-acc mt-5 flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-[15px] font-extrabold transition">
                {busy ? <Loader2 className="size-5 animate-spin" /> : <FileText className="size-5" />} {busy ? "Готовим PDF…" : "Получить КП в PDF"}
              </button>
            </motion.form>
          ) : (
            <motion.div key="d" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="text-center">
              <motion.div initial={{ scale: 0.4, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 300, damping: 14 }} className="acc-soft mx-auto mb-4 grid size-16 place-items-center rounded-full">
                <CheckCircle2 className="acc size-9" />
              </motion.div>
              <h3 className="text-[22px] font-extrabold tracking-tight">Предложение готово</h3>
              <p className="mt-1 text-sm text-slate-500">{done.number} на сумму <b className="text-slate-900 tnum">{money(done.total, cfg.currency)}</b></p>
              <a href={done.pdf_path} target="_blank" rel="noreferrer" className="btn-acc mt-5 flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-[15px] font-extrabold">
                <FileText className="size-5" /> Открыть КП
              </a>
              <a href={done.pdf_path} download className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-slate-200 py-3 text-sm font-bold text-slate-700 hover:border-slate-300">
                <Download className="size-4" /> Скачать PDF
              </a>
              <p className="mt-4 text-xs leading-relaxed text-slate-400">Ссылка действует до {exp}. Копия уже у менеджера, он свяжется с вами в рабочее время.</p>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </motion.div>
  );
}

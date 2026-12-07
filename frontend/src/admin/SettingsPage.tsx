import { Bell, Building2, Database, ImagePlus, Send, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { api, withToken } from "../lib/api";
import { Button, Card, Field, inputCls, PageHead, useToast } from "./ui";

const COMPANY: [string, string, string?][] = [
  ["name", "Название"], ["site", "Сайт"], ["legal", "Юр. лицо"], ["inn", "ИНН"], ["address", "Адрес"],
  ["phone", "Телефон"], ["email", "E-mail"], ["manager", "Менеджер в КП"], ["manager_title", "Должность"],
  ["privacy_url", "Ссылка на политику обработки ПДн", "Показывается в форме заявки"],
];

export default function SettingsPage() {
  const toast = useToast();
  const [s, setS] = useState<any>(null);
  const [busy, setBusy] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => { api("/api/admin/settings").then(setS); }, []);
  if (!s) return <div className="skeleton h-96" />;
  const setC = (k: string, v: any) => setS({ ...s, company: { ...s.company, [k]: v } });
  const setN = (k: string, v: any) => setS({ ...s, notify: { ...s.notify, [k]: v } });

  const save = async (part: "company" | "notify") => {
    setBusy(part);
    try { setS(await api("/api/admin/settings", { method: "PUT", json: { [part]: s[part] } })); toast("Сохранено"); }
    catch (e: any) { toast(e.message, "err"); } finally { setBusy(""); }
  };
  const upload = async (f: File) => {
    const fd = new FormData();
    fd.append("file", f);
    try { const r = await api("/api/admin/settings/logo", { method: "POST", body: fd }); setC("logo", r.logo); toast("Логотип загружен, он появится в новых КП"); }
    catch (e: any) { toast(e.message, "err"); }
  };
  const testTg = async () => {
    setBusy("tg");
    try { await save("notify"); await api("/api/admin/settings/test-telegram", { method: "POST" }); toast("Тестовое сообщение отправлено"); }
    catch (e: any) { toast(e.message, "err"); } finally { setBusy(""); }
  };
  const reset = async () => {
    if (!confirm("Удалить все заявки и вернуть демо-данные?")) return;
    setBusy("reset");
    await api("/api/admin/demo/reset", { method: "POST" });
    setBusy("");
    toast("Демо-данные восстановлены");
    setTimeout(() => location.reload(), 600);
  };

  return (
    <>
      <PageHead title="Настройки" sub="Реквизиты для КП, уведомления менеджеру и демо-данные" />
      <div className="grid gap-4 xl:grid-cols-[1.3fr_1fr]">
        <Card className="p-5 sm:p-6">
          <div className="mb-4 flex items-center gap-2 font-extrabold"><Building2 className="size-5 text-brand" /> Реквизиты в КП</div>
          <div className="mb-4 flex items-center gap-4 rounded-2xl bg-slate-50 p-4">
            <div className="grid size-16 place-items-center overflow-hidden rounded-2xl bg-white ring-1 ring-line">
              {s.company.logo ? <img src={withToken(`/api/admin/media/${s.company.logo}`)} className="max-h-full max-w-full object-contain" /> : <ImagePlus className="size-6 text-slate-300" />}
            </div>
            <div className="flex-1 text-sm"><b>Логотип</b><div className="text-muted">PNG или JPG до 2 МБ. Без логотипа в КП рисуется аккуратная монограмма</div></div>
            <input ref={fileRef} type="file" accept=".png,.jpg,.jpeg" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
            <Button onClick={() => fileRef.current?.click()}>Загрузить</Button>
            {s.company.logo && <Button variant="ghost" onClick={async () => { await api("/api/admin/settings/logo", { method: "DELETE" }); setC("logo", ""); }}><Trash2 className="size-4" /></Button>}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {COMPANY.map(([k, l, h]) => <Field key={k} label={l} hint={h} className={k === "privacy_url" || k === "legal" ? "sm:col-span-2" : ""}><input className={inputCls} value={s.company[k] ?? ""} onChange={(e) => setC(k, e.target.value)} /></Field>)}
            <Field label="Цвет КП" hint="Пусто: цвет калькулятора"><div className="flex gap-2"><input type="color" value={s.company.accent || "#f97316"} onChange={(e) => setC("accent", e.target.value)} className="h-10 w-12 rounded-lg border border-line" /><input className={inputCls} value={s.company.accent ?? ""} onChange={(e) => setC("accent", e.target.value)} placeholder="#f97316" /></div></Field>
          </div>
          <Button variant="primary" className="mt-5" busy={busy === "company"} onClick={() => save("company")}>Сохранить реквизиты</Button>
        </Card>
        <div className="space-y-4">
          <Card className="p-5 sm:p-6">
            <div className="mb-1 flex items-center gap-2 font-extrabold"><Bell className="size-5 text-brand" /> Уведомления о заявках</div>
            <div className="mb-4 text-sm text-muted">Менеджер получает сообщение с суммой, контактом и PDF-файлом КП.</div>
            <div className="space-y-3">
              <Field label="Токен Telegram-бота" hint="Создайте бота у @BotFather и напишите ему /start"><input className={inputCls} value={s.notify.tg_bot_token ?? ""} onChange={(e) => setN("tg_bot_token", e.target.value)} placeholder="123456:ABC..." /></Field>
              <Field label="chat_id менеджера или группы"><input className={inputCls} value={s.notify.tg_chat_id ?? ""} onChange={(e) => setN("tg_chat_id", e.target.value)} placeholder="-1001234567890" /></Field>
              <Field label="Вебхук для CRM (необязательно)" hint="POST JSON при каждой заявке: amoCRM, Битрикс24 через Make или n8n"><input className={inputCls} value={s.notify.webhook_url ?? ""} onChange={(e) => setN("webhook_url", e.target.value)} placeholder="https://hook.example/..." /></Field>
              <label className="flex items-center gap-2 text-sm font-bold"><input type="checkbox" checked={s.notify.notify_on_lead !== false} onChange={(e) => setN("notify_on_lead", e.target.checked)} className="size-4" /> Отправлять уведомления</label>
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              <Button variant="primary" busy={busy === "notify"} onClick={() => save("notify")}>Сохранить</Button>
              <Button icon={<Send className="size-4" />} busy={busy === "tg"} onClick={testTg}>Тест в Telegram</Button>
            </div>
          </Card>
          <Card className="p-5 sm:p-6">
            <div className="mb-1 flex items-center gap-2 font-extrabold"><Database className="size-5 text-brand" /> Демо-данные</div>
            <div className="mb-4 text-sm text-muted">КП хранятся {s.embed.quote_ttl_days} дней, затем файл удаляется, а заявка остаётся. Сброс вернёт три демо-калькулятора и вымышленные заявки за 30 дней.</div>
            <Button variant="danger" busy={busy === "reset"} onClick={reset}>Сбросить демо-данные</Button>
          </Card>
        </div>
      </div>
    </>
  );
}

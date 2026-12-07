import { ArrowRight, FileText, Lock } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router";
import { Logo } from "../components/Logo";
import { api, auth } from "../lib/api";
import { inputCls } from "./ui";

export default function Login() {
  const nav = useNavigate();
  const [login, setLogin] = useState("admin");
  const [password, setPassword] = useState("admin123");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      const r = await api("/api/auth/login", { method: "POST", json: { login, password } });
      auth.set(r.token);
      nav("/admin");
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-[#0b1020] p-12 text-white lg:flex lg:flex-col">
        <div className="pointer-events-none absolute -right-24 -top-24 size-[480px] rounded-full bg-indigo-600/30 blur-[110px]" />
        <Logo dark />
        <div className="relative mt-auto max-w-md">
          <h2 className="text-[38px] font-extrabold leading-tight tracking-tight">Цены, формулы и заявки <span className="brand-text">в одном месте</span></h2>
          <p className="mt-4 text-slate-300">Меняйте стоимость металла или работ, смотрите воронку по шагам и открывайте КП, которые получили клиенты.</p>
          <div className="mt-8 flex items-center gap-3 rounded-2xl bg-white/5 p-4 ring-1 ring-white/10">
            <span className="grid size-10 place-items-center rounded-xl bg-red-500"><FileText className="size-5" /></span>
            <div className="text-sm"><b>Новая заявка КП-2600118</b><div className="text-slate-400">Склад 18x36 м · 8 274 300 ₽</div></div>
          </div>
        </div>
      </div>
      <div className="grid place-items-center p-6">
        <form onSubmit={submit} className="w-full max-w-sm">
          <div className="lg:hidden"><Logo /></div>
          <h1 className="mt-8 text-[28px] font-extrabold tracking-tight lg:mt-0">Вход в админку</h1>
          <p className="mt-1 text-sm text-muted">Демо-доступ уже подставлен: admin / admin123</p>
          <div className="mt-6 space-y-3">
            <input className={inputCls} value={login} onChange={(e) => setLogin(e.target.value)} placeholder="Логин" autoComplete="username" />
            <input className={inputCls} type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Пароль" autoComplete="current-password" />
          </div>
          {err && <div className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600">{err}</div>}
          <button disabled={busy} className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-ink py-3 font-extrabold text-white hover:bg-ink-2 disabled:opacity-60">
            <Lock className="size-4" /> Войти <ArrowRight className="size-4" />
          </button>
        </form>
      </div>
    </div>
  );
}

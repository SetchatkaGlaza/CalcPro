import { BarChart3, Calculator, Code2, ExternalLink, Filter, Inbox, LayoutDashboard, LogOut, Menu, Settings } from "lucide-react";
import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router";
import { Logo } from "../components/Logo";
import { api, auth } from "../lib/api";

const NAV = [
  { to: "/admin", icon: LayoutDashboard, label: "Сводка", end: true },
  { to: "/admin/leads", icon: Inbox, label: "Заявки и КП" },
  { to: "/admin/calculators", icon: Calculator, label: "Калькуляторы" },
  { to: "/admin/funnel", icon: Filter, label: "Воронка" },
  { to: "/admin/embed", icon: Code2, label: "Встраивание" },
  { to: "/admin/settings", icon: Settings, label: "Настройки" },
];

export default function Layout() {
  const nav = useNavigate();
  const loc = useLocation();
  const [open, setOpen] = useState(false);
  const [newLeads, setNewLeads] = useState(0);
  useEffect(() => setOpen(false), [loc.pathname]);
  useEffect(() => {
    api("/api/admin/leads?size=1&status=new").then((r) => setNewLeads(r.total)).catch(() => {});
  }, [loc.pathname]);
  const logout = () => { auth.clear(); nav("/admin/login"); };
  return (
    <div className="min-h-screen bg-canvas lg:pl-[248px]">
      <aside className={`fixed inset-y-0 left-0 z-40 flex w-[248px] flex-col bg-[#0b1020] p-4 text-slate-300 transition-transform lg:translate-x-0 ${open ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="px-2 py-2"><Logo dark /></div>
        <nav className="mt-6 flex-1 space-y-1">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3 py-2.5 text-[14.5px] font-semibold transition ${isActive ? "bg-white/10 text-white" : "hover:bg-white/5 hover:text-white"}`}>
              <n.icon className="size-[18px]" strokeWidth={1.9} />
              <span className="flex-1">{n.label}</span>
              {n.to === "/admin/leads" && newLeads > 0 && <span className="brand-grad rounded-full px-2 py-0.5 text-[11px] font-extrabold text-white">{newLeads}</span>}
            </NavLink>
          ))}
        </nav>
        <div className="space-y-1 border-t border-white/10 pt-3">
          <a href="/demo/metal" target="_blank" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold hover:bg-white/5 hover:text-white"><ExternalLink className="size-4" /> Демо на сайте</a>
          <a href="/docs" target="_blank" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold hover:bg-white/5 hover:text-white"><BarChart3 className="size-4" /> API (Swagger)</a>
          <button onClick={logout} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold hover:bg-white/5 hover:text-white"><LogOut className="size-4" /> Выйти</button>
        </div>
      </aside>
      {open && <div className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={() => setOpen(false)} />}
      <div className="sticky top-0 z-20 flex items-center gap-3 border-b border-line bg-white/90 px-4 py-3 backdrop-blur lg:hidden">
        <button onClick={() => setOpen(true)} className="grid size-10 place-items-center rounded-xl border border-line"><Menu className="size-5" /></button>
        <Logo />
      </div>
      <main className="page-in mx-auto max-w-[1320px] p-4 sm:p-7" key={loc.pathname.split("/").slice(0, 3).join("/")}>
        <Outlet />
      </main>
    </div>
  );
}

import { ArrowRight, Eye, FileText, Percent, Trophy, Wallet } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { Area, Bar, CartesianGrid, ComposedChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "../lib/api";
import { ago, dateShort, money, moneyShort, num } from "../lib/format";
import { Card, PageHead, Segmented, StatusPill } from "./ui";

export default function Dashboard() {
  const [days, setDays] = useState(30);
  const [d, setD] = useState<any>(null);
  useEffect(() => { api(`/api/admin/dashboard?days=${days}`).then(setD); }, [days]);
  if (!d) return <div className="grid gap-4 sm:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-28" />)}</div>;
  const kpi = [
    { icon: Eye, label: "Открыли калькулятор", value: num(d.views), tone: "text-sky-600 bg-sky-50" },
    { icon: FileText, label: "Получили КП", value: num(d.leads), tone: "text-indigo-600 bg-indigo-50" },
    { icon: Percent, label: "Конверсия в заявку", value: `${num(d.conversion, 1)}%`, tone: "text-violet-600 bg-violet-50" },
    { icon: Wallet, label: "Сумма КП", value: moneyShort(d.sum), tone: "text-orange-600 bg-orange-50" },
    { icon: Trophy, label: "Сделки", value: moneyShort(d.won_sum), tone: "text-emerald-600 bg-emerald-50" },
  ];
  return (
    <>
      <PageHead title="Сводка" sub={`Средний чек КП ${money(d.avg)} · данные за ${days} дн.`}>
        <Segmented value={days} onChange={setDays} items={[{ value: 7, label: "7 дней" }, { value: 30, label: "30 дней" }, { value: 90, label: "90 дней" }]} />
      </PageHead>
      <div className="stagger grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {kpi.map((k, i) => (
          <Card key={k.label} className={`p-4 sm:p-5 ${i === kpi.length - 1 ? "col-span-2 sm:col-span-1" : ""}`}>
            <span className={`grid size-10 place-items-center rounded-xl ${k.tone}`}><k.icon className="size-5" /></span>
            <div className="mt-3 whitespace-nowrap text-[20px] font-extrabold tracking-tight tnum sm:text-[24px]">{k.value}</div>
            <div className="text-[13px] font-semibold text-muted">{k.label}</div>
          </Card>
        ))}
      </div>
      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Card className="min-w-0 p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-extrabold">Посетители и заявки по дням</h3>
            <div className="flex gap-3 text-xs font-bold text-muted"><span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-indigo-200" /> открыли</span><span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-orange-500" /> КП</span></div>
          </div>
          <div className="h-[260px] sm:h-[380px]">
            <ResponsiveContainer>
              <ComposedChart data={d.series} margin={{ left: -18, right: 4, top: 6 }}>
                <defs><linearGradient id="v" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#818cf8" stopOpacity={0.35} /><stop offset="1" stopColor="#818cf8" stopOpacity={0.02} /></linearGradient></defs>
                <CartesianGrid stroke="#eef0f4" vertical={false} />
                <XAxis dataKey="date" tickFormatter={(v) => dateShort(v)} tick={{ fontSize: 11, fill: "#94a3b8" }} axisLine={false} tickLine={false} minTickGap={20} />
                <YAxis yAxisId="a" tick={{ fontSize: 11, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                <YAxis yAxisId="b" orientation="right" hide domain={[0, (max: number) => Math.max(4, max * 2.6)]} />
                <Tooltip labelFormatter={(v) => dateShort(String(v))} formatter={(v: any, n: any) => [v, n === "views" ? "Открыли" : "КП"]} contentStyle={{ borderRadius: 14, border: "1px solid #e7e9f0" }} />
                <Area yAxisId="a" type="monotone" dataKey="views" stroke="#818cf8" strokeWidth={2} fill="url(#v)" />
                <Bar yAxisId="b" dataKey="leads" fill="#f97316" fillOpacity={0.9} radius={[4, 4, 0, 0]} barSize={7} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card className="min-w-0 p-5">
          <div className="mb-3 flex items-center justify-between"><h3 className="font-extrabold">Новые заявки</h3><Link to="/admin/leads" className="flex items-center gap-1 text-sm font-bold text-brand">Все <ArrowRight className="size-4" /></Link></div>
          <div className="divide-y divide-line">
            {d.recent.map((l: any) => (
              <Link to={`/admin/leads?open=${l.id}`} key={l.id} className="flex items-center gap-3 py-2.5 hover:opacity-80">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-bold">{l.name}</div>
                  <div className="truncate text-xs text-muted">{l.calculator} · {ago(l.created_at)}</div>
                </div>
                <div className="text-right"><div className="text-sm font-extrabold tnum">{money(l.total)}</div><StatusPill s={l.status} /></div>
              </Link>
            ))}
          </div>
        </Card>
      </div>
      <Card className="mt-4 overflow-hidden">
        <div className="p-5 pb-2"><h3 className="font-extrabold">Калькуляторы</h3></div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs font-bold uppercase tracking-wide text-muted"><th className="px-5 py-2">Калькулятор</th><th className="px-3 py-2 text-right">Открыли</th><th className="px-3 py-2 text-right">КП</th><th className="px-3 py-2">Конверсия</th><th className="px-5 py-2 text-right">Сумма КП</th></tr></thead>
            <tbody>
              {d.by_calc.map((c: any) => (
                <tr key={c.id} className="border-t border-line">
                  <td className="px-5 py-3 font-bold"><Link to={`/admin/calculators/${c.id}`} className="hover:text-brand">{c.title}</Link></td>
                  <td className="px-3 py-3 text-right tnum">{num(c.views)}</td>
                  <td className="px-3 py-3 text-right tnum">{c.quote ? num(c.leads) : "-"}</td>
                  <td className="px-3 py-3">{c.quote ? <div className="flex items-center gap-2"><div className="h-2 w-28 overflow-hidden rounded-full bg-slate-100"><div className="brand-grad h-full" style={{ width: `${Math.min(100, c.conversion * 6)}%` }} /></div><span className="font-bold tnum">{num(c.conversion, 1)}%</span></div> : <span className="text-xs text-muted">без КП</span>}</td>
                  <td className="px-5 py-3 text-right font-extrabold tnum">{c.quote ? money(c.total) : "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <MiniStatuses s={d.statuses} />
    </>
  );
}

function MiniStatuses({ s }: { s: Record<string, number> }) {
  const total = Object.values(s).reduce((a, b) => a + b, 0) || 1;
  return (
    <Card className="mt-4 p-5">
      <h3 className="mb-3 font-extrabold">Статусы заявок за период</h3>
      <div className="flex h-3 overflow-hidden rounded-full">
        {[["new", "bg-indigo-500"], ["work", "bg-amber-400"], ["won", "bg-emerald-500"], ["lost", "bg-slate-300"]].map(([k, c]) => <div key={k} className={c} style={{ width: `${(s[k] / total) * 100}%` }} />)}
      </div>
      <div className="mt-3 flex flex-wrap gap-4 text-sm">
        {Object.entries(s).map(([k, v]) => <span key={k} className="flex items-center gap-2"><StatusPill s={k} /><b className="tnum">{v}</b></span>)}
      </div>
    </Card>
  );
}

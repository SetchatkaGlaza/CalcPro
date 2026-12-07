import { lazy, Suspense } from "react";
import { Route, Routes } from "react-router";
import Home from "./pages/Home";
import DemoMetal from "./pages/DemoMetal";
import DemoRepair from "./pages/DemoRepair";
import DemoVat from "./pages/DemoVat";
import Standalone from "./pages/Standalone";
import Embed from "./pages/Embed";

const AdminApp = lazy(() => import("./admin/AdminApp"));

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/demo/metal" element={<DemoMetal />} />
      <Route path="/demo/repair" element={<DemoRepair />} />
      <Route path="/demo/vat" element={<DemoVat />} />
      <Route path="/c/:slug" element={<Standalone />} />
      <Route path="/embed/:slug" element={<Embed />} />
      <Route path="/admin/*" element={<Suspense fallback={<div className="p-10 text-slate-400">Загрузка…</div>}><AdminApp /></Suspense>} />
      <Route path="*" element={<div className="grid min-h-screen place-items-center text-slate-500">Страница не найдена · <a className="underline" href="/">на главную</a></div>} />
    </Routes>
  );
}

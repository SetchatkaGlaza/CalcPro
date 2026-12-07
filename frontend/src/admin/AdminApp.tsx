import { Navigate, Route, Routes } from "react-router";
import { auth } from "../lib/api";
import Calculators from "./Calculators";
import Dashboard from "./Dashboard";
import Editor from "./Editor";
import EmbedPage from "./EmbedPage";
import Funnel from "./Funnel";
import Layout from "./Layout";
import Leads from "./Leads";
import Login from "./Login";
import SettingsPage from "./SettingsPage";
import { ToastProvider } from "./ui";

function Guard({ children }: { children: React.ReactNode }) {
  return auth.get() ? <>{children}</> : <Navigate to="/admin/login" replace />;
}

export default function AdminApp() {
  return (
    <ToastProvider>
      <Routes>
        <Route path="login" element={<Login />} />
        <Route element={<Guard><Layout /></Guard>}>
          <Route index element={<Dashboard />} />
          <Route path="leads" element={<Leads />} />
          <Route path="calculators" element={<Calculators />} />
          <Route path="calculators/:id" element={<Editor />} />
          <Route path="funnel" element={<Funnel />} />
          <Route path="embed" element={<EmbedPage />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>
      </Routes>
    </ToastProvider>
  );
}

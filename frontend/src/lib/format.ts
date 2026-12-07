import { fmtNum } from "../engine/compute";

export const money = (v: number, cur = "₽") => `${fmtNum(v, 0)} ${cur}`;
export const num = (v: number, d = 0) => fmtNum(v, d);

export function dateTime(iso: string) {
  const d = new Date(iso);
  return d.toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}
export function dateShort(iso: string) {
  return new Date(iso).toLocaleDateString("ru-RU", { day: "numeric", month: "short" });
}
export function ago(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "только что";
  if (s < 3600) return `${Math.floor(s / 60)} мин назад`;
  if (s < 86400) return `${Math.floor(s / 3600)} ч назад`;
  const d = Math.floor(s / 86400);
  return d === 1 ? "вчера" : `${d} дн назад`;
}

export function encodeInputs(inputs: Record<string, any>): string {
  const bytes = new TextEncoder().encode(JSON.stringify(inputs));
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function decodeInputs(s: string | null): Record<string, any> {
  if (!s) return {};
  try {
    const b = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
    const bytes = Uint8Array.from(b, (c) => c.charCodeAt(0));
    const v = JSON.parse(new TextDecoder().decode(bytes));
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}

/** Короткая запись крупных сумм: 720,0 млн ₽ */
export const moneyShort = (v: number) =>
  Math.abs(v) >= 1e9 ? `${fmtNum(v / 1e9, 2)} млрд ₽` : Math.abs(v) >= 1e6 ? `${fmtNum(v / 1e6, 1)} млн ₽` : money(v);

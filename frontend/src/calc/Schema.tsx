import { motion } from "motion/react";
import type { Ctx } from "../engine/expr";

const n = (v: unknown, d = 0) => (typeof v === "number" ? v : Number(v) || d);
const fmt = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1).replace(".", ","));
const T = { type: "spring", stiffness: 140, damping: 20 } as const;

/** Размерная линия с засечками и подписью. */
function Dim({ x1, y1, x2, y2, label, vertical = false }: { x1: number; y1: number; x2: number; y2: number; label: string; vertical?: boolean }) {
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  return (
    <g className="text-[color:var(--accent)]">
      <motion.line initial={false} animate={{ x1, y1, x2, y2 }} transition={T} stroke="currentColor" strokeWidth={1.2} />
      {vertical ? (
        <>
          <motion.line initial={false} animate={{ x1: x1 - 4, y1, x2: x1 + 4, y2: y1 }} transition={T} stroke="currentColor" strokeWidth={1.2} />
          <motion.line initial={false} animate={{ x1: x2 - 4, y1: y2, x2: x2 + 4, y2 }} transition={T} stroke="currentColor" strokeWidth={1.2} />
        </>
      ) : (
        <>
          <motion.line initial={false} animate={{ x1, y1: y1 - 4, x2: x1, y2: y1 + 4 }} transition={T} stroke="currentColor" strokeWidth={1.2} />
          <motion.line initial={false} animate={{ x1: x2, y1: y2 - 4, x2, y2: y2 + 4 }} transition={T} stroke="currentColor" strokeWidth={1.2} />
        </>
      )}
      <motion.g initial={false} animate={{ x: mx, y: my }} transition={T}>
        <rect x={-label.length * 3.3 - 5} y={-8} width={label.length * 6.6 + 10} height={16} rx={8} fill="white" stroke="currentColor" strokeWidth={1} />
        <text textAnchor="middle" y={4} fontSize={10.5} fontWeight={800} fill="currentColor">{label}</text>
      </motion.g>
    </g>
  );
}

/** Схема здания: фасад (ширина и высота, форма кровли) и план (длина, сетка колонн 6 м). */
export function BuildingSchema({ ctx }: { ctx: Ctx }) {
  const w = n(ctx.width, 18), l = n(ctx.length, 36), h = n(ctx.height, 6);
  const type = String(ctx.ctype ?? "warehouse");
  const roofRise = type === "arch" ? w * 0.32 : type === "canopy" ? w * 0.08 : w * 0.1;
  // фасад: окно 150x112, основание y=150
  const s = Math.min(118 / w, 96 / (h + roofRise));
  const fx = 22 + (118 - w * s) / 2, base = 156;
  const W = w * s, H = h * s, R = roofRise * s;
  const top = base - H;
  let roof: string;
  if (type === "arch") roof = `M${fx},${top} Q${fx + W / 2},${top - R * 2} ${fx + W},${top}`;
  else if (type === "canopy") roof = `M${fx - 4},${top} L${fx + W + 4},${top - R}`;
  else roof = `M${fx - 3},${top + 1} L${fx + W / 2},${top - R} L${fx + W + 3},${top + 1}`;
  const walls = type !== "canopy";
  // план: окно 124x84
  const ps = Math.min(126 / l, 84 / w);
  const PW = l * ps, PH = w * ps;
  const px = 182 + (126 - PW) / 2, py = 44 + (84 - PH) / 2;
  const cols = Math.ceil(l / 6) + 1;
  const rows = w > 24 ? 3 : 2;
  const dots: [number, number][] = [];
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) dots.push([px + (PW * i) / (cols - 1), py + (PH * j) / (rows - 1)]);

  return (
    <svg viewBox="0 0 330 190" className="h-auto w-full" role="img" aria-label={`Схема: ${w} x ${l} x ${h} м`}>
      <defs>
        <pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="6" stroke="#cbd5e1" strokeWidth="1" />
        </pattern>
      </defs>
      <text x={22} y={18} fontSize={10} fontWeight={800} fill="#94a3b8" letterSpacing={1}>ФАСАД</text>
      <text x={182} y={18} fontSize={10} fontWeight={800} fill="#94a3b8" letterSpacing={1}>ПЛАН</text>
      <line x1={10} y1={base} x2={160} y2={base} stroke="#cbd5e1" strokeWidth={1} />
      <rect x={10} y={base} width={150} height={6} fill="url(#hatch)" />
      {walls ? (
        <motion.rect initial={false} animate={{ x: fx, y: top, width: W, height: H }} transition={T} fill="color-mix(in srgb, var(--accent) 9%, white)" stroke="#334155" strokeWidth={1.6} />
      ) : (
        <>
          <motion.line initial={false} animate={{ x1: fx + 2, y1: base, x2: fx + 2, y2: top }} transition={T} stroke="#334155" strokeWidth={2.4} />
          <motion.line initial={false} animate={{ x1: fx + W - 2, y1: base, x2: fx + W - 2, y2: top - R }} transition={T} stroke="#334155" strokeWidth={2.4} />
        </>
      )}
      <motion.path initial={false} animate={{ d: roof }} transition={T} fill="none" stroke="#0f172a" strokeWidth={2.4} strokeLinejoin="round" strokeLinecap="round" />
      {type === "workshop" && (
        <g>
          <motion.line initial={false} animate={{ x1: fx + 4, y1: top + H * 0.22, x2: fx + W - 4, y2: top + H * 0.22 }} transition={T} stroke="#475569" strokeWidth={2} strokeDasharray="5 3" />
          <motion.line initial={false} animate={{ x1: fx + W * 0.55, y1: top + H * 0.22, x2: fx + W * 0.55, y2: top + H * 0.5 }} transition={T} stroke="#475569" strokeWidth={1.2} />
        </g>
      )}
      {walls && type !== "arch" && n(ctx.gates) > 0 && (
        <motion.rect initial={false} animate={{ x: fx + W / 2 - Math.min(4 * s, W * 0.3) / 2, y: base - Math.min(4 * s, H * 0.8), width: Math.min(4 * s, W * 0.3), height: Math.min(4 * s, H * 0.8) }} transition={T}
          fill="white" stroke="#64748b" strokeWidth={1.2} />
      )}
      <Dim x1={fx} y1={base + 20} x2={fx + W} y2={base + 20} label={`${fmt(w)} м`} />
      <Dim x1={fx - 12} y1={base} x2={fx - 12} y2={top} label={`${fmt(h)} м`} vertical />

      <motion.rect initial={false} animate={{ x: px, y: py, width: PW, height: PH }} transition={T} rx={2} fill="color-mix(in srgb, var(--accent) 7%, white)" stroke="#334155" strokeWidth={1.4} />
      {dots.length <= 90 && dots.map(([x, y], i) => (
        <motion.rect key={i} initial={false} animate={{ x: x - 2, y: y - 2 }} transition={T} width={4} height={4} fill="#0f172a" />
      ))}
      <Dim x1={px} y1={py + PH + 18} x2={px + PW} y2={py + PH + 18} label={`${fmt(l)} м`} />
      <Dim x1={px + PW + 14} y1={py} x2={px + PW + 14} y2={py + PH} label={`${fmt(w)}`} vertical />
      <text x={182} y={176} fontSize={9.5} fontWeight={700} fill="#94a3b8">шаг колонн 6 м · {cols * rows} колонн</text>
    </svg>
  );
}

/** План квартиры: комнаты, кухня, санузлы и коридор; площадь подписана. */
export function RoomsSchema({ ctx }: { ctx: Ctx }) {
  const area = n(ctx.area, 60), rooms = Math.max(1, Math.round(n(ctx.rooms, 2))), baths = Math.max(1, Math.round(n(ctx.baths, 1)));
  const scale = Math.sqrt(area / 60);
  const W = Math.min(290, 200 * scale + 40), H = Math.min(150, 110 * Math.min(1.25, scale) + 10);
  const x0 = (330 - W) / 2, y0 = 18 + (150 - H) / 2;
  const topH = H * 0.6;
  const roomW = (W * 0.72) / rooms;
  const cells: { x: number; y: number; w: number; h: number; label: string; tone: string }[] = [];
  for (let i = 0; i < rooms; i++) cells.push({ x: x0 + i * roomW, y: y0, w: roomW, h: topH, label: rooms > 4 ? `${i + 1}` : `Комната ${i + 1}`, tone: "r" });
  cells.push({ x: x0 + W * 0.72, y: y0, w: W * 0.28, h: topH, label: "Кухня", tone: "k" });
  const bw = (W * 0.32) / baths;
  for (let i = 0; i < baths; i++) cells.push({ x: x0 + i * bw, y: y0 + topH, w: bw, h: H - topH, label: "С/у", tone: "b" });
  cells.push({ x: x0 + W * 0.32, y: y0 + topH, w: W * 0.68, h: H - topH, label: "Коридор", tone: "h" });
  const fill: Record<string, string> = {
    r: "color-mix(in srgb, var(--accent) 8%, white)", k: "color-mix(in srgb, var(--accent) 16%, white)",
    b: "#e0f2fe", h: "#f8fafc",
  };
  return (
    <svg viewBox="0 0 330 190" className="h-auto w-full" role="img" aria-label={`План ${area} м²`}>
      {cells.map((c, i) => (
        <g key={i}>
          <motion.rect initial={false} animate={{ x: c.x, y: c.y, width: c.w, height: c.h }} transition={T} fill={fill[c.tone]} stroke="#334155" strokeWidth={1.4} />
          <motion.text initial={false} animate={{ x: c.x + c.w / 2, y: c.y + c.h / 2 + 3.5 }} transition={T} textAnchor="middle" fontSize={c.w < 46 ? 8.5 : 10} fontWeight={700} fill="#475569">{c.label}</motion.text>
        </g>
      ))}
      <motion.rect initial={false} animate={{ x: x0, y: y0, width: W, height: H }} transition={T} fill="none" stroke="#0f172a" strokeWidth={3} />
      <Dim x1={x0} y1={y0 + H + 14} x2={x0 + W} y2={y0 + H + 14} label={`${fmt(area)} м²`} />
    </svg>
  );
}

export function Schema({ kind, ctx }: { kind?: string; ctx: Ctx }) {
  if (kind === "building") return <BuildingSchema ctx={ctx} />;
  if (kind === "rooms") return <RoomsSchema ctx={ctx} />;
  return null;
}

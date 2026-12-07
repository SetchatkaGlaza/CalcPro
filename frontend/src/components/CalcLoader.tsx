import { CalcWidget } from "../calc/Widget";
import { decodeInputs } from "../lib/format";
import { useCalcConfig } from "../lib/useCalc";

/** Загружает конфиг с сервера и показывает калькулятор (параметры из ссылки ?s= подставляются). */
export function CalcLoader({ slug, header = true, embedded = false }: { slug: string; header?: boolean; embedded?: boolean }) {
  const { cfg, err } = useCalcConfig(slug);
  if (err) return <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-slate-500">{err}</div>;
  if (!cfg) {
    return (
      <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
        <div className="skeleton h-[520px]" />
        <div className="skeleton h-[520px]" />
      </div>
    );
  }
  const initial = decodeInputs(new URLSearchParams(location.search).get("s"));
  return <CalcWidget cfg={cfg} initial={initial} header={header} embedded={embedded} />;
}

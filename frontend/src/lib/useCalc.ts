import { useEffect, useState } from "react";
import type { Config } from "../engine/types";
import { api } from "./api";

export function useCalcConfig(slug: string | undefined) {
  const [cfg, setCfg] = useState<Config | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    if (!slug) return;
    setCfg(null);
    setErr("");
    api<Config>(`/api/v1/calculators/${slug}`).then(setCfg).catch((e) => setErr(e.message));
  }, [slug]);
  return { cfg, err };
}

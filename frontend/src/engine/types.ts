export type Option = {
  value: string;
  label: string;
  icon?: string;
  hint?: string;
  badge?: string;
  badge_unit?: string;
  data?: Record<string, number | string>;
};

export type FieldType = "cards" | "select" | "slider" | "number" | "checkbox";

export type Field = {
  id: string;
  type: FieldType;
  label: string;
  quote_label?: string;
  hint?: string;
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  default?: any;
  options?: Option[];
  show_if?: string;
  badge?: string;
  badge_unit?: string;
};

export type Step = { id: string; title: string; hint?: string; fields: Field[] };
export type Param = { key: string; label: string; value: number; unit?: string; group?: string };
export type CalcItem = { key: string; label?: string; formula: string };
export type Line = { key: string; group?: string; title: string; qty?: string | number; unit?: string; price?: string | number; when?: string };
export type SummaryItem = { key?: string; label: string; formula: string; unit?: string; digits?: number; fixed?: boolean; words?: boolean; primary?: boolean; when?: string };

export type Config = {
  id?: number;
  version?: number;
  slug: string;
  title: string;
  subtitle?: string;
  kind?: "wizard" | "simple";
  currency?: string;
  theme?: { accent?: string; schema?: "building" | "rooms" | "none" };
  params: Param[];
  steps: Step[];
  calc: CalcItem[];
  lines: Line[];
  groups?: Record<string, string>;
  summary?: SummaryItem[];
  total?: { round?: number; discount?: string; discount_title?: string; min?: string | number };
  vat?: { rate?: number; included?: boolean };
  quote?: { enabled?: boolean; title?: string; valid_days?: number; intro?: string; notes?: string[]; company?: Record<string, string> };
  privacy_url?: string;
};

export type ResultLine = { key: string; group: string; title: string; qty: number; unit: string; price: number; amount: number };
export type Result = {
  inputs: Record<string, any>;
  lines: ResultLine[];
  groups: { key: string; title: string; amount: number }[];
  subtotal: number;
  discount: number;
  discount_pct: number;
  discount_title: string;
  total: number;
  min_applied: boolean;
  vat: { rate: number; included: boolean; amount: number } | null;
  summary: { key: string; label: string; value: number | string; text: string }[];
  currency: string;
};

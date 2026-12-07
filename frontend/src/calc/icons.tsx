import {
  Briefcase, Building2, Factory, Home, Package, Tent, Trees, Umbrella, Warehouse, type LucideIcon,
} from "lucide-react";

const MAP: Record<string, LucideIcon> = {
  warehouse: Warehouse, tent: Tent, umbrella: Umbrella, factory: Factory, "building-2": Building2,
  home: Home, trees: Trees, briefcase: Briefcase,
};

export function OptIcon({ name, className }: { name?: string; className?: string }) {
  const I = (name && MAP[name]) || Package;
  return <I className={className} strokeWidth={1.7} />;
}

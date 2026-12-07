export function LogoMark({ className = "size-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <defs>
        <linearGradient id="cpg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#22d3ee" /><stop offset=".5" stopColor="#6366f1" /><stop offset="1" stopColor="#a855f7" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill="url(#cpg)" />
      <rect x="16" y="13" width="32" height="38" rx="6" fill="#fff" />
      <rect x="21" y="18" width="22" height="9" rx="2.5" fill="#6366f1" />
      <g fill="#0f172a"><circle cx="24" cy="34" r="2.6" /><circle cx="32" cy="34" r="2.6" /><circle cx="40" cy="34" r="2.6" /><circle cx="24" cy="43" r="2.6" /><circle cx="32" cy="43" r="2.6" /></g>
      <rect x="37.4" y="40.4" width="5.2" height="5.2" rx="1.5" fill="#f97316" />
    </svg>
  );
}

export function Logo({ dark = false }: { dark?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <LogoMark />
      <span className={`text-[19px] font-extrabold tracking-tight ${dark ? "text-white" : "text-slate-900"}`}>Calc<span className="brand-text">Pro</span></span>
    </span>
  );
}

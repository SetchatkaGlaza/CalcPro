import { animate } from "motion/react";
import { useEffect, useRef } from "react";
import { fmtNum } from "../engine/compute";

/** Плавный счётчик итога: цифры «докручиваются» до нового значения. */
export function AnimatedNumber({ value, digits = 0, fixed = false, className }: { value: number; digits?: number; fixed?: boolean; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const prev = useRef(value);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const from = prev.current;
    prev.current = value;
    if (from === value) {
      el.textContent = fmtNum(value, digits, fixed);
      return;
    }
    const ctl = animate(from, value, {
      duration: 0.55,
      ease: [0.2, 0.7, 0.2, 1],
      onUpdate: (v) => (el.textContent = fmtNum(digits ? v : Math.round(v), digits, fixed)),
    });
    return () => ctl.stop();
  }, [value, digits, fixed]);
  return <span ref={ref} className={className}>{fmtNum(value, digits, fixed)}</span>;
}

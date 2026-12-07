"use client";

import { useEffect, useRef, useState } from "react";

/** A number that rolls from its old value to the new one (e.g. sales going up after a payment). */
export function CountUp({ value, format = (n) => String(Math.round(n)), ms = 900 }: { value: number; format?: (n: number) => string; ms?: number }) {
  const [shown, setShown] = useState(0);
  const from = useRef(0);

  useEffect(() => {
    const start = performance.now();
    const a = from.current;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || a === value) {
      from.current = value;
      const id = requestAnimationFrame(() => setShown(value));
      return () => cancelAnimationFrame(id);
    }
    let id = 0;
    const step = (t: number) => {
      const p = Math.max(0, Math.min(1, (t - start) / ms));
      const eased = 1 - Math.pow(1 - p, 3);
      const n = a + (value - a) * eased;
      from.current = n;
      setShown(n);
      if (p < 1) id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [value, ms]);

  return <span className="tabular-nums">{format(shown)}</span>;
}

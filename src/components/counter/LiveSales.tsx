"use client";

import { BarChart3 } from "lucide-react";
import type { CounterView } from "@/lib/api-types";
import { hourLabel, rupees } from "./status";

const W = 410;
const H = 128;
const PAD = 10;

/** Smooth line through the points (Catmull-Rom turned into curves). */
function smooth(p: [number, number][]) {
  let d = `M${p[0][0]},${p[0][1]}`;
  for (let i = 0; i < p.length - 1; i++) {
    const [x0, y0] = p[i - 1] ?? p[i];
    const [x1, y1] = p[i];
    const [x2, y2] = p[i + 1];
    const [x3, y3] = p[i + 2] ?? p[i + 1];
    d += ` C${x1 + (x2 - x0) / 6},${y1 + (y2 - y0) / 6} ${x2 - (x3 - x1) / 6},${y2 - (y3 - y1) / 6} ${x2},${y2}`;
  }
  return d;
}

/** Paid sales per hour, last 6 hours, on a dark card. */
export function LiveSales({ today }: { today: CounterView["today"] }) {
  const data = today.hourly;
  const max = Math.max(...data.map((d) => d.sales), 1) * 1.15;
  const pts = data.map((d, i): [number, number] => [PAD + (i * (W - PAD * 2)) / (data.length - 1), H - PAD - (d.sales / max) * (H - PAD * 2)]);
  const line = smooth(pts);
  const last = data.at(-1)!;
  const prev = data.at(-2)!;
  const change = prev.sales ? Math.round(((last.sales - prev.sales) / prev.sales) * 100) : null;
  const [tx, ty] = pts.at(-1)!;

  return (
    <div className="lift relative shrink-0 overflow-hidden rounded-[26px] bg-ink px-[22px] py-5 text-white shadow-lift">
      <span aria-hidden="true" className="pointer-events-none absolute -top-20 -left-16 size-56 rounded-full bg-[#9fd35a]/10 blur-3xl" />
      <h2 className="flex items-center gap-2.5 text-[18px] font-extrabold">
        <BarChart3 className="size-5" /> Live sales
        <span className="ml-auto flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-bold">
          <i className="size-[7px] animate-pulse-dot rounded-full bg-[#9fd35a]" /> Live
        </span>
      </h2>
      <div key={last.sales} className="absolute top-[58px] right-[52px] z-10 animate-[pop-in_.5s_backwards] rounded-xl bg-white px-3 py-1.5 text-[13px] font-extrabold whitespace-nowrap text-ink shadow-lift">
        {rupees(last.sales)} this hour
        <small className={`block text-[11px] font-bold ${change === null || change >= 0 ? "text-leaf-600" : "text-nonveg"}`}>
          {change === null ? `${rupees(today.sales)} today` : `${change >= 0 ? "↑" : "↓"} ${Math.abs(change)}% vs last hour`}
        </small>
      </div>
      {/* the line stretches with the card; dots are HTML so they stay round */}
      <div className="relative mt-2.5 h-[118px]">
        <svg className="absolute inset-0 h-full w-full" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-label="Sales per hour">
          <defs>
            <linearGradient id="salesFill" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="#9fd35a" stopOpacity=".45" />
              <stop offset="1" stopColor="#9fd35a" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={`${line} L${W - PAD},${H} L${PAD},${H} Z`} fill="url(#salesFill)" className="animate-[rise_.9s_backwards]" />
          <path d={line} fill="none" stroke="#b5e07a" strokeWidth="3" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          <line x1={tx} x2={tx} y1={ty} y2={H} stroke="#fff" strokeOpacity=".2" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />
        </svg>
        {pts.map(([x, y], i) => {
          const big = i === pts.length - 1;
          return (
            <span
              key={i}
              className={`absolute -translate-x-1/2 -translate-y-1/2 animate-[pop-in_.5s_backwards] rounded-full bg-white ${big ? "size-3.5 border-[3px] shadow-[0_0_0_6px_rgb(159_211_90/0.25)]" : "size-2 border-2"} border-[#9fd35a]`}
              style={{ left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%`, animationDelay: `${150 + i * 70}ms` }}
            />
          );
        })}
      </div>
      <div className="mt-0.5 flex justify-between text-[11.5px] font-semibold text-white/65">
        {data.map((d) => (
          <span key={d.hour}>{hourLabel(d.hour)}</span>
        ))}
      </div>
    </div>
  );
}

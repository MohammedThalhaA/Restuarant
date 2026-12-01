"use client";

import type { ReactNode } from "react";
import Image from "next/image";
import { ChefHat, CreditCard } from "lucide-react";
import type { CounterTable, CounterView } from "@/lib/api-types";
import { FLOOR_IMAGE, FLOOR_SPOTS, FLOOR_TABLES } from "@/lib/floor";
import { STATUS, tagText } from "./status";

const METHOD = { upi: "UPI", card: "Card", cash: "Cash" } as const;
const FADE = "radial-gradient(ellipse 74% 72% at 50% 50%, #000 64%, transparent 100%)";

/** The 3D restaurant picture with a live label on every table. */
export function Floor({ view, now, selected, onSelect }: { view: CounterView; now: number; selected: number | null; onSelect: (table: number) => void }) {
  const byTable = new Map(view.tables.map((t) => [t.table, t]));
  const k = view.kitchen;
  const lastPay = view.today.lastPayment;

  return (
    <div className="relative min-h-0 [container-type:size]">
      <div
        className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2"
        style={{ aspectRatio: `${FLOOR_IMAGE.width} / ${FLOOR_IMAGE.height}`, width: `min(100cqw, calc(100cqh * ${FLOOR_IMAGE.width / FLOOR_IMAGE.height}))` }}
      >
        <Image
          src={FLOOR_IMAGE.src}
          alt="Restaurant floor"
          fill
          priority
          sizes="(min-width: 1600px) 1100px, 75vw"
          className="pointer-events-none select-none object-contain"
          style={{ maskImage: FADE, WebkitMaskImage: FADE }}
        />

        {/* glow rings under tables that need someone */}
        {FLOOR_TABLES.map((f) => {
          const t = byTable.get(f.table);
          if (!t) return null;
          const color = t.requests.length ? "120 170 240" : t.status === "bill" ? "255 190 80" : t.status === "ready" ? "60 200 190" : null;
          if (!color) return null;
          return (
            <span
              key={`ring-${f.table}`}
              aria-hidden="true"
              className="pointer-events-none absolute animate-glow rounded-[50%] border-[3px]"
              style={{
                left: `${f.x}%`,
                top: `${f.y}%`,
                width: "16.5%",
                height: "13.5%",
                borderColor: `rgb(${color} / .95)`,
                boxShadow: `0 0 22px 6px rgb(${color} / .45), inset 0 0 18px rgb(${color} / .4)`,
              }}
            />
          );
        })}

        <Spot x={FLOOR_SPOTS.kitchen.x} y={FLOOR_SPOTS.kitchen.y} icon={<ChefHat className="size-[18px]" />} title="Kitchen"
          detail={k.new + k.cooking + k.ready === 0 ? "All caught up" : [k.new && `${k.new} new`, k.cooking && `${k.cooking} cooking`, k.ready && `${k.ready} ready`].filter(Boolean).join(" · ")}
          dot={k.new ? "#e0a43a" : undefined} />
        <Spot x={FLOOR_SPOTS.counter.x} y={FLOOR_SPOTS.counter.y} icon={<CreditCard className="size-[17px]" />} title="Counter"
          detail={lastPay ? `T${lastPay.table} paid · ${METHOD[lastPay.method]}` : "No payments yet"} />

        {FLOOR_TABLES.map((f) => {
          const t = byTable.get(f.table);
          if (!t) return null;
          return <TableTag key={f.table} t={t} x={f.tipX} y={f.tipY} seats={f.seats} now={now} active={selected === f.table} onClick={() => onSelect(f.table)} />;
        })}
      </div>
    </div>
  );
}

function TableTag({ t, x, y, seats, now, active, onClick }: { t: CounterTable; x: number; y: number; seats: number; now: number; active: boolean; onClick: () => void }) {
  const { title, detail } = tagText(t, seats, now);
  const s = STATUS[t.status];
  const alert = t.requests.length > 0 || t.status === "bill" || t.status === "ready";
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Table ${t.table}: ${title}, ${detail}`}
      className={`absolute z-10 flex -translate-x-1/2 -translate-y-full items-center gap-2 rounded-2xl bg-white/95 py-1.5 pr-3 pl-1.5 2xl:gap-2.5 2xl:py-2 2xl:pr-3.5 2xl:pl-2 text-left whitespace-nowrap shadow-[0_14px_30px_rgb(20_20_20/0.16)] transition hover:scale-[1.04] ${active ? "ring-[3px] ring-ink" : alert ? "ring-[3px] ring-spice/35" : ""}`}
      style={{ left: `${x}%`, top: `calc(${y}% - 8px)` }}
    >
      <span className="grid size-[30px] place-items-center rounded-full 2xl:size-[34px] text-[12.5px] font-extrabold text-white" style={{ background: s.color }}>
        T{t.table}
      </span>
      <span>
        <b className="block text-[12.5px] leading-tight font-extrabold 2xl:text-[13.5px]">{title}</b>
        <small className="block text-[11px] font-semibold text-ink/60 2xl:text-[11.5px]">{detail}</small>
      </span>
      {alert && <span className="absolute -top-1 -right-1 size-3.5 animate-pulse rounded-full border-[3px] border-white" style={{ background: t.requests.length ? "#3d7cc0" : s.color }} />}
      <span aria-hidden="true" className="absolute -bottom-[6px] left-1/2 size-3.5 -translate-x-1/2 rotate-45 rounded-[3px] bg-white" />
    </button>
  );
}

function Spot({ x, y, icon, title, detail, dot }: { x: number; y: number; icon: ReactNode; title: string; detail: string; dot?: string }) {
  return (
    <div
      className="absolute z-10 flex -translate-x-1/2 -translate-y-full items-center gap-2 rounded-2xl bg-white/95 py-1.5 pr-3 pl-1.5 2xl:gap-2.5 2xl:py-2 2xl:pr-3.5 2xl:pl-2 whitespace-nowrap shadow-[0_14px_30px_rgb(20_20_20/0.16)]"
      style={{ left: `${x}%`, top: `calc(${y}% - 8px)` }}
    >
      <span className="grid size-[30px] place-items-center rounded-full 2xl:size-[34px] bg-leaf-500 text-white">{icon}</span>
      <span>
        <b className="block text-[12.5px] leading-tight font-extrabold 2xl:text-[13.5px]">{title}</b>
        <small className="block text-[11px] font-semibold text-ink/60 2xl:text-[11.5px]">{detail}</small>
      </span>
      {dot && <span className="absolute top-2 right-2 size-2 rounded-full" style={{ background: dot }} />}
      <span aria-hidden="true" className="absolute -bottom-[6px] left-1/2 size-3.5 -translate-x-1/2 rotate-45 rounded-[3px] bg-white" />
    </div>
  );
}

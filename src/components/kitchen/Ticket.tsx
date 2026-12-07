"use client";

import { motion } from "motion/react";
import { Check, Flame, Printer, RotateCcw, ShoppingBag, StickyNote } from "lucide-react";
import type { KitchenTicket } from "@/lib/api-types";
import type { StationId } from "@/lib/stations";
import { mmss } from "@/lib/use-live";

type Act = (action: string, roundId: string, itemId?: string) => void;

const MIN = 60_000;

/** Timer text + colour for a ticket at `now`. */
function timerOf(t: KitchenTicket, now: number) {
  if (t.status === "new") {
    const waited = now - t.placedAt;
    return { text: mmss(waited), sub: "waiting", tone: waited > 6 * MIN ? "late" : waited > 3 * MIN ? "warn" : "new" } as const;
  }
  if (t.status === "cooking") {
    const cooking = now - (t.acceptedAt ?? now);
    const over = cooking - t.targetMs;
    if (over > 0) return { text: mmss(cooking), sub: `${Math.ceil(over / MIN)} min late`, tone: "late" } as const;
    return { text: mmss(cooking), sub: `of ${mmss(t.targetMs)}`, tone: cooking > t.targetMs * 0.8 ? "warn" : "ok" } as const;
  }
  const waiting = now - (t.readyAt ?? now);
  return { text: mmss(waiting), sub: "on the pass", tone: waiting > 5 * MIN ? "late" : waiting > 2 * MIN ? "warn" : "ok" } as const;
}

const TONE = {
  new: "bg-surface text-ink",
  ok: "bg-leaf-100 text-leaf-600",
  warn: "bg-[#fdf5e1] text-[#b07a00]",
  late: "bg-[#fdecea] text-nonveg",
} as const;

const timeFmt = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit" });

export function Ticket({
  t, now, station, busy, act, fresh, waiterName,
}: {
  t: KitchenTicket;
  now: number;
  station: StationId | "all";
  busy: boolean;
  act: Act;
  fresh: boolean;
  waiterName: string;
}) {
  const timer = timerOf(t, now);
  const done = t.items.filter((i) => i.doneAt).length;
  const late = timer.tone === "late";

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 16, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ type: "spring", stiffness: 380, damping: 30 }}
      className={`rounded-[24px] border-2 p-3.5 shadow-soft transition-[box-shadow,translate,border-color] duration-300 hover:-translate-y-0.5 hover:shadow-lift ${
        t.status === "ready" ? "bg-leaf-50" : "bg-white"
      } ${late ? "border-nonveg" : fresh ? "border-ink" : "border-transparent"}`}
    >
      {/* head */}
      <div className="flex items-center gap-2.5">
        <div className={`grid size-[46px] shrink-0 place-items-center rounded-2xl text-[17px] font-extrabold text-white ${t.status === "ready" ? "bg-leaf-500" : "bg-ink"}`}>
          {t.takeaway !== null ? `#${t.takeaway}` : `T${t.table}`}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[14.5px] font-extrabold">
            {t.takeaway !== null && (
              <span className="mr-1.5 inline-flex items-center gap-1 rounded-full bg-peach px-2 py-0.5 align-[1px] text-[10.5px] font-extrabold">
                <ShoppingBag className="size-3" /> Takeaway
              </span>
            )}
            Order #{t.code}
            {t.round > 1 && <span className="font-semibold text-muted"> · round {t.round}</span>}
            {fresh && <span className="ml-1.5 animate-pulse rounded-full bg-leaf-500 px-1.5 py-0.5 align-[2px] text-[10px] text-white">NEW</span>}
          </p>
          <p className="truncate text-[11.5px] font-semibold text-muted">
            {t.status === "new"
              ? `Placed ${timeFmt.format(t.placedAt)}${t.by ? ` · by ${t.by}` : ""}`
              : t.status === "cooking"
                ? `Started ${timeFmt.format(t.acceptedAt!)} · target ${Math.round(t.targetMs / MIN)} min`
                : `Ready at ${timeFmt.format(t.readyAt!)}`}
          </p>
        </div>
        <div className={`rounded-xl px-2.5 py-1.5 text-right leading-tight tabular-nums ${TONE[timer.tone]}`}>
          <b className="block text-[15px] font-extrabold">{timer.text}</b>
          <small className="block text-[10px] font-bold opacity-80">{timer.sub}</small>
        </div>
      </div>

      {t.note && (
        <p className="mt-2.5 flex items-start gap-1.5 rounded-xl bg-[#fff0e8] px-3 py-2 text-[12px] font-bold text-spice">
          <StickyNote className="mt-px size-3.5 shrink-0" /> {t.note}
        </p>
      )}

      {/* dishes */}
      <ul className="mt-2.5 space-y-1.5">
        {t.items.map((it) => {
          const other = station !== "all" && it.station !== station;
          const isDone = Boolean(it.doneAt);
          const canTick = t.status !== "ready";
          return (
            <li key={it.id}>
              <button
                type="button"
                disabled={!canTick || busy}
                onClick={() => act("toggle-item", t.id, it.id)}
                className={`flex w-full items-center gap-2.5 rounded-[14px] px-2.5 py-2 text-left transition-colors ${
                  t.status === "ready" ? "bg-white" : isDone ? "bg-leaf-50" : "bg-surface hover:bg-[#efefea]"
                } ${other ? "opacity-35" : ""}`}
                aria-label={`${isDone ? "Undo" : "Mark done"}: ${it.qty} × ${it.name}`}
              >
                <span className="grid h-[30px] min-w-[30px] place-items-center rounded-[10px] bg-white text-[14px] font-extrabold">{it.qty}</span>
                <span className="min-w-0 flex-1">
                  <span className={`flex items-center gap-1.5 text-[14px] font-bold ${isDone && t.status !== "ready" ? "text-ink/45 line-through" : ""}`}>
                    <VegMark veg={it.isVeg} /> <span className="truncate">{it.name}</span>
                  </span>
                  {isDone && t.status === "cooking" && (
                    <span className="block text-[11px] font-semibold text-muted">Done {timeFmt.format(it.doneAt!)}</span>
                  )}
                </span>
                {t.status !== "new" && (
                  <span
                    className={`grid size-7 shrink-0 place-items-center rounded-full border-2 ${
                      isDone ? "border-leaf-500 bg-leaf-500 text-white" : "border-dashed border-spice bg-white"
                    }`}
                  >
                    {isDone && <Check className="size-3.5" strokeWidth={3.5} />}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>

      {/* actions */}
      <div className="mt-3 flex items-center gap-2.5">
        {t.status === "new" && (
          <>
            <button type="button" disabled={busy} onClick={() => act("start", t.id)} className="group flex h-[46px] flex-1 items-center justify-center gap-2 rounded-full bg-ink text-[14px] font-bold text-white hover:bg-ink-soft hover:shadow-nav disabled:opacity-60">
              <Flame className="size-[18px] transition-transform duration-300 group-hover:scale-125 group-hover:-rotate-12" /> Start cooking
            </button>
            <button type="button" onClick={() => printTicket(t)} title="Print ticket" aria-label="Print ticket" className="grid size-[46px] place-items-center rounded-full bg-surface hover:bg-line">
              <Printer className="size-[18px]" />
            </button>
          </>
        )}
        {t.status === "cooking" && (
          <>
            <div className="flex-1">
              <span className="mb-1 block text-[11px] font-bold text-muted">{done} of {t.items.length} dishes ready</span>
              <div className="h-1.5 overflow-hidden rounded-full bg-surface">
                <motion.div className="h-full rounded-full bg-spice" animate={{ width: `${(done / t.items.length) * 100}%` }} />
              </div>
            </div>
            <button type="button" disabled={busy} onClick={() => act("all-ready", t.id)} className="h-[46px] rounded-full bg-leaf-500 px-5 text-[14px] font-bold text-white hover:bg-leaf-600 hover:shadow-[0_8px_20px_rgb(127_165_58/0.4)] disabled:opacity-60">
              Mark all ready
            </button>
          </>
        )}
        {t.status === "ready" && (
          <>
            {t.takeaway !== null ? (
              <span className="flex items-center gap-2 rounded-full bg-white py-1.5 pr-3 pl-1.5 text-[12px] font-bold text-leaf-600">
                <span className="grid size-6 place-items-center rounded-full bg-peach text-ink">
                  <ShoppingBag className="size-3.5" />
                </span>
                Counter notified
              </span>
            ) : (
              <span className="flex items-center gap-2 rounded-full bg-white py-1.5 pr-3 pl-1.5 text-[12px] font-bold text-leaf-600">
                <span className="grid size-6 place-items-center rounded-full bg-peach text-[10px] font-extrabold text-ink">
                  {waiterName.split(" ").map((w) => w[0]).join("").slice(0, 2)}
                </span>
                {waiterName.split(" ")[0]} notified
              </span>
            )}
            <button type="button" disabled={busy} onClick={() => act("picked", t.id)} className="h-[46px] flex-1 rounded-full border-[1.5px] border-ink/12 bg-white text-[14px] font-bold hover:border-ink hover:bg-ink hover:text-white disabled:opacity-60">
              {t.takeaway !== null ? "Handed over" : "Picked up"}
            </button>
            <button type="button" disabled={busy} onClick={() => act("back-to-cooking", t.id)} title="Send back to cooking" aria-label="Send back to cooking" className="group grid size-[46px] place-items-center rounded-full bg-white hover:bg-surface">
              <RotateCcw className="size-[17px] transition-transform duration-500 group-hover:-rotate-180" />
            </button>
          </>
        )}
      </div>
    </motion.article>
  );
}

function VegMark({ veg }: { veg: boolean }) {
  return (
    <span className={`grid size-3 shrink-0 place-items-center rounded-[3px] border-[1.5px] ${veg ? "border-veg" : "border-nonveg"}`} aria-label={veg ? "Veg" : "Non-veg"}>
      {veg ? <span className="size-1.5 rounded-full bg-veg" /> : <span className="size-0 border-x-[3.5px] border-b-[6px] border-x-transparent border-b-nonveg" />}
    </span>
  );
}

/** Opens a small printable kitchen ticket. */
function printTicket(t: KitchenTicket) {
  const w = window.open("", "_blank", "width=380,height=600");
  if (!w) return;
  const rows = t.items.map((i) => `<tr><td style="font-size:20px;font-weight:800;padding:4px 10px 4px 0">${i.qty}×</td><td style="font-size:18px">${i.name}</td></tr>`).join("");
  const head = t.takeaway !== null ? `Takeaway #${t.takeaway}` : `Table ${t.table}`;
  w.document.write(`<!doctype html><title>${head}</title><body style="font-family:system-ui;padding:16px">
    <h1 style="margin:0;font-size:34px">${head}</h1>
    <p style="margin:4px 0 12px;color:#555">Order #${t.code}${t.round > 1 ? ` · round ${t.round}` : ""} · ${timeFmt.format(t.placedAt)}</p>
    ${t.note ? `<p style="font-weight:700;border:2px solid #000;padding:8px">${t.note.replace(/</g, "&lt;")}</p>` : ""}
    <table>${rows}</table><script>print();setTimeout(()=>close(),300)</script></body>`);
  w.document.close();
}

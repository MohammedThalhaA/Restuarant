"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { Bell, ChefHat, Check, HandPlatter, LayoutDashboard, LogOut, Maximize, Minimize, ReceiptText, Smartphone, Sparkles, Users, UtensilsCrossed, Volume2, VolumeX, IndianRupee } from "lucide-react";
import type { CounterOrder, CounterTable, CounterView, PayMethod } from "@/lib/api-types";
import { chime } from "@/lib/chime";
import { FLOOR_TABLES, floorTable } from "@/lib/floor";
import { RESTAURANT } from "@/lib/restaurant";
import { useLive, useServerNow } from "@/lib/use-live";
import { Floor } from "./Floor";
import { LiveSales } from "./LiveSales";
import { SettleCard } from "./SettleCard";
import { STATUS, ago, attentionOf, rupees, type Attention } from "./status";

const timeFmt = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const greeting = (d: Date) => (d.getHours() < 12 ? "Good morning" : d.getHours() < 17 ? "Good afternoon" : "Good evening");
const ORDER_PILL: Record<CounterOrder["status"], { label: string; cls: string }> = {
  new: { label: "New", cls: "bg-surface text-ink" },
  cooking: { label: "Cooking", cls: "bg-[#fcefd6] text-[#a56d0a]" },
  ready: { label: "Ready", cls: "bg-[#dcf4f3] text-[#0f7f7f]" },
  served: { label: "Served", cls: "bg-leaf-100 text-leaf-600" },
};

export function CounterScreen({ onSignedOut }: { onSignedOut: () => void }) {
  const live = useLive<CounterView>("/api/counter", 2000);
  const now = useServerNow(live.offset);
  const v = live.data;
  const [picked, setPicked] = useState<number | null>(null);
  const [bellOpen, setBellOpen] = useState(false);
  const [sound, setSound] = useState(true);
  const [full, setFull] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const seen = useRef<Set<string> | null>(null);

  useEffect(() => {
    if (live.error === "Staff only") onSignedOut();
  }, [live.error, onSignedOut]);

  const attention = useMemo(() => attentionOf(v, now), [v, now]);

  // chime + toast when something new needs the counter
  useEffect(() => {
    if (!v) return;
    const list = attentionOf(v, v.now);
    const keys = new Set(list.map((a) => a.key));
    if (seen.current) {
      const fresh = list.filter((a) => !seen.current!.has(a.key) && a.kind !== "cleaning");
      if (fresh.length) {
        setToast(fresh[0].title);
        if (sound) chime();
      }
    }
    seen.current = keys;
  }, [v, sound]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(id);
  }, [toast]);

  useEffect(() => {
    const onFs = () => setFull(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const post = useCallback(
    async (payload: Record<string, unknown>, done?: string) => {
      try {
        await live.post("/api/counter", payload);
        if (done) setToast(done);
      } catch (e) {
        setToast(e instanceof Error ? e.message : "Something went wrong");
      }
    },
    [live],
  );

  const tables = v?.tables ?? [];
  const byNo = new Map(tables.map((t) => [t.table, t]));
  // the bill card follows your pick; otherwise the table that has waited longest for its bill
  const autoPick = tables.filter((t) => t.status === "bill").sort((a, b) => a.since - b.since)[0] ?? tables.find((t) => t.status === "cleaning");
  const shownNo = picked ?? autoPick?.table ?? null;
  const shown = shownNo !== null ? byNo.get(shownNo) ?? null : null;

  const pay = (table: number, method: PayMethod) => post({ action: "pay", table, method }, `Table ${table} paid by ${method.toUpperCase()} (test mode)`);
  const cleaned = async (table: number) => {
    await post({ action: "cleaned", table }, `Table ${table} is free for new guests`);
    setPicked(null);
  };
  const handle = (a: Attention) => {
    if (a.kind === "request") return post({ action: "request-done", table: a.table, at: a.ref }, `Done — Table ${a.table}`);
    if (a.kind === "ready") return post({ action: "picked", roundId: a.ref }, `Table ${a.table} food is on its way`);
    setPicked(a.table);
    setBellOpen(false);
  };

  const strip = [...FLOOR_TABLES.map((f) => f.table), ...tables.filter((t) => !floorTable(t.table) && t.status !== "free").map((t) => t.table)];
  const counts = {
    busy: tables.filter((t) => t.status !== "free" && t.status !== "cleaning").length,
    free: tables.filter((t) => t.status === "free").length,
    cleaning: tables.filter((t) => t.status === "cleaning").length,
  };

  if (!v) {
    return (
      <div className="grid h-dvh place-items-center bg-backdrop text-[14px] font-semibold text-muted">
        {live.error ? live.error : "Opening the counter…"}
      </div>
    );
  }

  return (
    <div className="flex h-dvh overflow-hidden bg-[radial-gradient(1200px_640px_at_42%_45%,#fff_0%,var(--color-backdrop)_72%)] text-ink">
      {/* ---------- sidebar ---------- */}
      <aside className="relative flex w-[190px] shrink-0 flex-col overflow-hidden rounded-r-[28px] bg-gradient-to-b from-[#262626] to-ink px-3.5 pt-8 pb-5 text-white">
        <span aria-hidden="true" className="absolute bottom-40 -left-10 size-56 rounded-full bg-white/[.04]" />
        <div className="mb-10 text-center">
          <svg className="mx-auto mb-2 size-[52px] text-[#9fd35a]" viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true">
            <path d="M6 34h36" />
            <path d="M10 34a14 14 0 0 1 28 0" />
            <path d="M24 14v-4M21 10h6" />
          </svg>
          <b className="block text-[19px] leading-tight font-extrabold tracking-tight">{RESTAURANT.name}</b>
          <small className="text-[11px] font-semibold text-white/55">Counter</small>
        </div>
        <nav className="flex flex-col gap-1.5 text-[14px] font-semibold">
          <span className="flex h-[46px] items-center gap-3.5 rounded-[14px] bg-gradient-to-r from-leaf-500 to-leaf-500/60 px-4 font-bold shadow-[0_8px_20px_rgb(0_0_0/0.18)]">
            <LayoutDashboard className="size-5" /> Dashboard
          </span>
          <Link href="/kitchen" className="flex h-[46px] items-center gap-3.5 rounded-[14px] px-4 text-white/80 hover:bg-white/10">
            <ChefHat className="size-5" /> Kitchen
            {v.kitchen.new > 0 && <span className="ml-auto rounded-full bg-spice px-2 text-[10.5px] font-extrabold">{v.kitchen.new}</span>}
          </Link>
          <a href="/table/1" target="_blank" rel="noreferrer" className="flex h-[46px] items-center gap-3.5 rounded-[14px] px-4 text-white/80 hover:bg-white/10">
            <Smartphone className="size-5" /> Guest menu
          </a>
        </nav>
        <div className="relative mt-auto rounded-[20px] border border-white/10 bg-white/[.08] p-4 text-center">
          <b className="block text-[13.5px] font-extrabold">Signed in as staff</b>
          <small className="mt-0.5 mb-3 block text-[11px] font-semibold text-white/60">Same PIN as the kitchen</small>
          <div className="flex justify-center gap-2">
            <button
              type="button"
              title={full ? "Exit full screen" : "Full screen"}
              aria-label={full ? "Exit full screen" : "Full screen"}
              onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())}
              className="grid size-9 place-items-center rounded-full bg-white/10 hover:bg-white/20"
            >
              {full ? <Minimize className="size-4" /> : <Maximize className="size-4" />}
            </button>
            <button
              type="button"
              onClick={async () => {
                await fetch("/api/staff", { method: "DELETE" });
                onSignedOut();
              }}
              className="flex h-9 items-center gap-1.5 rounded-full bg-leaf-500 px-3 text-[11.5px] font-bold whitespace-nowrap hover:bg-leaf-600"
            >
              <LogOut className="size-3.5" /> Sign out
            </button>
          </div>
        </div>
      </aside>

      {/* ---------- main ---------- */}
      <main className="flex min-w-0 flex-1 flex-col gap-4 py-6 pr-6 pl-9">
        <header className="flex shrink-0 items-start gap-4">
          <div className="min-w-0">
            <h1 className="text-[25px] leading-tight font-extrabold tracking-tight">{greeting(new Date(now))}!</h1>
            <p className="mt-1 truncate text-[13.5px] font-medium text-muted">
              Here&apos;s what&apos;s happening at {RESTAURANT.name} · {timeFmt.format(new Date(now))}
            </p>
          </div>
          <div className="ml-auto flex gap-3 2xl:gap-4">
            <Kpi icon={<UtensilsCrossed className="size-6" />} label="Orders today" value={String(v.today.orders)} />
            <Kpi icon={<Users className="size-6" />} label="Tables paid" value={String(v.today.tablesServed)} sub={v.today.avgBill ? `avg ${rupees(v.today.avgBill)}` : undefined} />
            <Kpi icon={<IndianRupee className="size-6" />} label="Today's sales" value={rupees(v.today.sales)} sub="test mode" />
          </div>
          <div className="relative mt-4">
            <button
              type="button"
              onClick={() => setBellOpen((o) => !o)}
              aria-label={`${attention.length} things need attention`}
              aria-expanded={bellOpen}
              className={`relative grid size-[52px] place-items-center rounded-full bg-white shadow-soft ${attention.length ? "animate-ring" : ""}`}
            >
              <Bell className="size-[22px]" />
              {attention.length > 0 && (
                <i className="absolute -top-0.5 -right-0.5 grid size-5 place-items-center rounded-full border-2 border-white bg-nonveg text-[11px] font-extrabold text-white not-italic">
                  {attention.length}
                </i>
              )}
            </button>
            <AnimatePresence>
              {bellOpen && (
                <AttentionPanel items={attention} now={now} sound={sound} onSound={() => { setSound((s) => !s); if (!sound) chime(); }} onHandle={handle} onClose={() => setBellOpen(false)} />
              )}
            </AnimatePresence>
          </div>
        </header>

        <section className="grid min-h-0 flex-1 grid-cols-[1fr_360px] gap-5 2xl:grid-cols-[1fr_440px]">
          <div className="relative grid min-h-0">
            <Floor view={v} now={now} selected={shownNo} onSelect={setPicked} />
            {attention.length > 0 && !bellOpen && (
              <button
                type="button"
                onClick={() => setBellOpen(true)}
                className="absolute top-1 left-1 z-20 flex items-center gap-2 rounded-full bg-spice px-3.5 py-2 text-[12.5px] font-extrabold text-white shadow-lift"
              >
                <span className="size-2 animate-pulse rounded-full bg-white" /> {attention.length} {attention.length === 1 ? "thing needs" : "things need"} you
              </button>
            )}
          </div>
          <div className="flex min-h-0 flex-col gap-4">
            <LiveSales today={v.today} />
            <RecentOrders orders={v.recent} now={now} onPick={setPicked} />
          </div>
        </section>

        <section className="grid h-[200px] shrink-0 grid-cols-[250px_1fr_400px] gap-4 2xl:grid-cols-[300px_1fr_440px] 2xl:gap-[18px]">
          <TableOverview counts={counts} />
          <div className="min-w-0 rounded-3xl border border-white bg-white/90 px-5 py-[18px] shadow-soft">
            <div className="flex items-center">
              <h2 className="text-[17px] font-extrabold">Tables right now</h2>
              <span className="ml-auto text-[12.5px] font-bold text-leaf-600">Tap a table to settle</span>
            </div>
            <div className="no-scrollbar mt-3 flex gap-2.5 overflow-x-auto pt-2 pb-1">
              {strip.map((n) => {
                const t = byNo.get(n);
                return t ? <TableTile key={n} t={t} active={shownNo === n} onClick={() => setPicked(n)} /> : null;
              })}
            </div>
          </div>
          <SettleCard t={shown} now={now} onPay={pay} onCleaned={cleaned} />
        </section>
      </main>

      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            role="status"
            className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-ink px-5 py-3 text-[14px] font-bold text-white shadow-nav"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Kpi({ icon, label, value, sub }: { icon: ReactNode; label: string; value: string; sub?: string }) {
  return (
    <div className="flex h-[84px] items-center gap-3 rounded-3xl border border-white bg-white/90 py-3.5 pr-5 pl-3.5 whitespace-nowrap shadow-soft 2xl:gap-3.5 2xl:pr-6 2xl:pl-4">
      <span className="grid size-11 place-items-center rounded-full bg-gradient-to-br from-leaf-500 to-leaf-600 text-white 2xl:size-[52px]">{icon}</span>
      <div>
        <small className="block text-[13px] font-semibold text-ink/65">{label}</small>
        <b className="text-[23px] font-extrabold tracking-tight">{value}</b>
        {sub && <em className="ml-2 hidden text-[11.5px] font-bold text-leaf-600 not-italic 2xl:inline">{sub}</em>}
      </div>
    </div>
  );
}

function AttentionPanel({ items, now, sound, onSound, onHandle, onClose }: {
  items: Attention[];
  now: number;
  sound: boolean;
  onSound: () => void;
  onHandle: (a: Attention) => void;
  onClose: () => void;
}) {
  const ACTION: Record<Attention["kind"], { label: string; icon: ReactNode; bg: string }> = {
    bill: { label: "Settle", icon: <ReceiptText className="size-[18px]" />, bg: "#f26b3a" },
    request: { label: "Done", icon: <HandPlatter className="size-[18px]" />, bg: "#3d7cc0" },
    ready: { label: "Picked up", icon: <Check className="size-[18px]" />, bg: "#14a3a3" },
    cleaning: { label: "Open", icon: <Sparkles className="size-[18px]" />, bg: "#7c5ce0" },
  };
  return (
    <>
      <button type="button" aria-label="Close" className="fixed inset-0 z-30 cursor-default" onClick={onClose} />
      <motion.div
        initial={{ opacity: 0, y: -8, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -8, scale: 0.98 }}
        className="absolute top-[60px] right-0 z-40 w-[400px] rounded-3xl bg-white p-4 shadow-lift"
      >
        <div className="flex items-center gap-2">
          <h2 className="text-[17px] font-extrabold">Needs attention</h2>
          <span className="rounded-full bg-spice px-2 py-0.5 text-[11.5px] font-extrabold text-white">{items.length}</span>
          <button type="button" onClick={onSound} className="ml-auto flex items-center gap-1.5 rounded-full bg-surface px-3 py-1.5 text-[12px] font-bold">
            {sound ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />} {sound ? "Sound on" : "Sound off"}
          </button>
        </div>
        <div className="mt-3 flex max-h-[420px] flex-col gap-2 overflow-y-auto">
          {items.length === 0 && <p className="py-6 text-center text-[13px] font-semibold text-muted">All calm — nothing waiting.</p>}
          {items.map((a) => (
            <div key={a.key} className="flex items-center gap-2.5 rounded-[18px] bg-surface p-2.5">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl text-white" style={{ background: ACTION[a.kind].bg }}>
                {ACTION[a.kind].icon}
              </span>
              <div className="min-w-0">
                <b className="block truncate text-[13px] font-extrabold">{a.title}</b>
                <small className="text-[11.5px] font-semibold text-muted">{a.kind === "request" ? `${ago(now - a.at)} ago` : a.detail}</small>
              </div>
              <button type="button" onClick={() => onHandle(a)} className="ml-auto shrink-0 rounded-full bg-ink px-3 py-1.5 text-[12px] font-extrabold text-white">
                {ACTION[a.kind].label}
              </button>
            </div>
          ))}
        </div>
      </motion.div>
    </>
  );
}

function RecentOrders({ orders, now, onPick }: { orders: CounterOrder[]; now: number; onPick: (table: number) => void }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col rounded-3xl border border-white bg-white/90 px-5 py-[18px] shadow-soft">
      <div className="flex items-center">
        <h2 className="text-[17px] font-extrabold">Recent orders</h2>
        <span className="ml-auto text-[12.5px] font-bold text-muted">Today</span>
      </div>
      <div className="no-scrollbar mt-1 min-h-0 flex-1 overflow-y-auto">
        {orders.length === 0 && <p className="py-8 text-center text-[13px] font-semibold text-muted">No orders yet today.</p>}
        {orders.map((o) => (
          <button key={o.roundId} type="button" onClick={() => onPick(o.table)} className="mt-2.5 flex w-full items-center gap-3.5 rounded-2xl bg-surface px-3 py-2 text-left hover:bg-leaf-50">
            <span className="relative h-[42px] w-[52px] shrink-0 overflow-hidden rounded-xl">
              <Image src={o.image} alt="" fill sizes="52px" className="object-cover" />
            </span>
            <span className="min-w-0">
              <b className="block truncate text-[13.5px] font-extrabold">
                {o.name} × {o.qty}
                {o.more > 0 && <span className="font-semibold text-muted"> +{o.more} more</span>}
              </b>
              <small className="text-[11.5px] font-semibold text-muted">
                Table {o.table} · {ago(now - o.placedAt)}{now - o.placedAt >= 60_000 ? " ago" : ""}
              </small>
            </span>
            <span className={`ml-auto shrink-0 rounded-full px-3.5 py-1.5 text-[12px] font-extrabold ${ORDER_PILL[o.status].cls}`}>{ORDER_PILL[o.status].label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function TableOverview({ counts }: { counts: { busy: number; free: number; cleaning: number } }) {
  const total = Math.max(1, counts.busy + counts.free + counts.cleaning);
  const C = 2 * Math.PI * 48;
  const busy = (counts.busy / total) * C;
  const cleaning = (counts.cleaning / total) * C;
  return (
    <div className="rounded-3xl border border-white bg-white/90 px-5 py-[18px] shadow-soft">
      <h2 className="text-[17px] font-extrabold">Table overview</h2>
      <div className="mt-2.5 flex items-center gap-4 2xl:gap-6">
        <svg viewBox="0 0 120 120" aria-hidden="true" className="size-[100px] shrink-0 2xl:size-[120px]">
          <circle cx="60" cy="60" r="48" fill="none" stroke="#e6f1d8" strokeWidth="16" />
          <circle cx="60" cy="60" r="48" fill="none" stroke="#7fa53a" strokeWidth="16" strokeDasharray={`${busy} ${C}`} transform="rotate(-90 60 60)" />
          <circle cx="60" cy="60" r="48" fill="none" stroke="#7c5ce0" strokeWidth="16" strokeDasharray={`${cleaning} ${C}`} strokeDashoffset={-busy} transform="rotate(-90 60 60)" />
          <text x="60" y="61" textAnchor="middle" fontWeight="800" fontSize="22" fill="#141414">{Math.round((counts.busy / total) * 100)}%</text>
          <text x="60" y="79" textAnchor="middle" fontWeight="600" fontSize="11" fill="#8b8b8b">busy</text>
        </svg>
        <ul className="grid flex-1 gap-2.5 text-[13px] font-semibold">
          {[["Busy", counts.busy, "#7fa53a"], ["Free", counts.free, "#d3e8bb"], ["Cleaning", counts.cleaning, "#7c5ce0"]].map(([label, n, c]) => (
            <li key={label} className="flex items-center gap-2">
              <i className="size-2.5 rounded-full" style={{ background: c as string }} />
              {label}
              <b className="ml-auto font-extrabold">{n}</b>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function TableTile({ t, active, onClick }: { t: CounterTable; active: boolean; onClick: () => void }) {
  const f = floorTable(t.table);
  const s = STATUS[t.status];
  const badge = t.requests.length ? "Calling" : t.status === "bill" ? "Bill" : t.status === "ready" ? "Ready" : null;
  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative w-[104px] shrink-0 rounded-2xl border-2 p-1.5 pb-2 text-center transition ${active ? "border-ink bg-white shadow-lift" : "border-transparent bg-surface hover:bg-white"}`}
    >
      {badge && <em className="absolute -top-2.5 right-2.5 z-10 rounded-full px-2 py-0.5 text-[10px] font-extrabold text-white not-italic" style={{ background: t.requests.length ? "#3d7cc0" : s.color }}>{badge}</em>}
      <span className="relative block h-[70px] overflow-hidden rounded-xl bg-leaf-50">
        {f ? (
          <Image src={f.photo} alt="" fill sizes="104px" className={`object-cover ${t.status === "free" ? "opacity-60 grayscale" : ""}`} />
        ) : (
          <span className="grid h-full place-items-center text-[22px] font-extrabold text-leaf-600">T{t.table}</span>
        )}
      </span>
      <b className="mt-1.5 block text-[12.5px] font-extrabold">Table {t.table}</b>
      <small className="flex items-center justify-center gap-1 text-[11px] font-semibold text-muted">
        <i className="size-1.5 rounded-full" style={{ background: s.color }} />
        {t.status === "bill" ? rupees(t.total) : s.short}
      </small>
    </button>
  );
}

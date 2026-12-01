"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, BellRing, Check, ReceiptText, UtensilsCrossed } from "lucide-react";
import { BottomNav } from "@/components/BottomNav";
import type { MascotState } from "@/components/mascot/mascot";
import { useMascot } from "@/components/mascot/useMascot";
import type { TableView } from "@/lib/api-types";
import type { OrderStage } from "@/lib/order";
import { STAGE_COPY, billOf, createOrder } from "@/lib/order";
import { useLive, useServerNow } from "@/lib/use-live";
import { BillCard } from "./BillCard";
import { CurvedHero } from "./CurvedHero";
import { ItemCards } from "./ItemCards";
import { OrderSummary } from "./OrderSummary";
import type { QuickRequest } from "./QuickRequestSheet";
import { QuickRequestSheet } from "./QuickRequestSheet";
import { WaiterCard } from "./WaiterCard";

type Toast = { id: number; icon: "waiter" | "bill" | "ok"; text: string };

/** The chef's looping clip while the order sits in each stage. */
const RESTING_CLIP: Record<OrderStage, MascotState> = {
  placed: "waiting",
  cooking: "cooking",
  ready: "idle",
  served: "tasting",
};

/** Pill text for mascot moments that aren't about the order stage. */
const MASCOT_PILL: Partial<Record<MascotState, string>> = {
  hello: "says welcome!",
  sleep: "is taking a quick nap",
};

const STAGE_DURATION_MS: Partial<Record<OrderStage, number>> = {
  placed: 8_000,
  cooking: 10_000,
  ready: 6_000,
};

const STAGE_TO_ITEM: Record<OrderStage, "queued" | "cooking" | "ready" | "served"> = {
  placed: "queued",
  cooking: "cooking",
  ready: "ready",
  served: "served",
};

export function OrdersScreen({ table, mascotClips }: { table: number; mascotClips: readonly MascotState[] }) {
  const live = useLive<TableView>(`/api/tables/${table}`);
  const now = useServerNow(live.offset);
  const view = live.data;
  const meta = useMemo(() => createOrder(table), [table]);

  const [sheetOpen, setSheetOpen] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  // Local stage simulation decoupled from /kitchen and /counter so Chef Arjun's animations
  // can be tested directly on the customer screen (auto-advances on a timer, or tap Chef Arjun).
  const [localStage, setLocalStage] = useState<OrderStage>("placed");

  // All items across order rounds, with statuses driven by localStage for standalone testing.
  const rawItems = useMemo(() => (view?.rounds ?? []).flatMap((r) => r.items), [view]);
  const hasOrder = rawItems.length > 0;
  const stage: OrderStage = hasOrder ? localStage : "placed";
  const items = useMemo(
    () => rawItems.map((it) => ({ ...it, status: STAGE_TO_ITEM[stage] })),
    [rawItems, stage],
  );
  const bill = useMemo(() => billOf(items), [items]);
  const paid = Boolean(view?.paidAt);
  const waiterCalled = Boolean(view?.lastWaiterCallAt && now - view.lastWaiterCallAt < 60_000);
  const waiterFirstName = meta.waiter.name.split(" ")[0];

  // Auto-advance through Placed → Cooking → Ready → Served on a timer while an order is active.
  useEffect(() => {
    if (!hasOrder) return;
    const ms = STAGE_DURATION_MS[localStage];
    if (!ms) return;
    const next: OrderStage = localStage === "placed" ? "cooking" : localStage === "cooking" ? "ready" : "served";
    const id = setTimeout(() => setLocalStage(next), ms);
    return () => clearTimeout(id);
  }, [hasOrder, localStage]);

  const stepStage = () => {
    const order: OrderStage[] = ["placed", "cooking", "ready", "served"];
    setLocalStage((s) => order[(order.indexOf(s) + 1) % order.length]);
  };

  // Countdown: until the slowest dish that isn't ready yet is ready.
  const eta = useMemo(() => {
    const pending = items.filter((i) => i.status === "queued" || i.status === "cooking");
    if (pending.length === 0) return null;
    const readyAt = Math.max(...pending.map((i) => i.readyAt));
    const roundIds = new Set(pending.map((i) => i.roundId));
    const startedAt = Math.min(...(view?.rounds ?? []).filter((r) => roundIds.has(r.id)).map((r) => r.placedAt));
    return { remainingMs: readyAt - now, totalMs: Math.max(1, readyAt - startedAt) };
  }, [items, now, view]);

  // Chef mascot: resting clip follows the stage; one-shots on key moments; no naps while cooking.
  const mascot = useMascot(hasOrder ? RESTING_CLIP[stage] : "idle", { canSleep: !hasOrder || stage === "served" });
  const roundCount = view?.rounds.length ?? 0;
  const [seen, setSeen] = useState<{ stage: OrderStage; rounds: number } | null>(null);
  if (view && (!seen || seen.stage !== stage || seen.rounds !== roundCount)) {
    if (seen) {
      if (roundCount > seen.rounds) {
        setLocalStage("placed");
        mascot.play("celebrate");
      } else if (stage === "ready" && seen.stage !== "ready") {
        mascot.play("serving");
      }
    }
    setSeen({ stage, rounds: roundCount });
  }
  const pillText = MASCOT_PILL[mascot.state] ?? (hasOrder ? STAGE_COPY[stage].pill : "is ready when you are");

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(t);
  }, [toast]);

  const send = async (path: string, payload: unknown, ok: Toast) => {
    try {
      await live.post(path, payload);
      setToast(ok);
    } catch (e) {
      setToast({ id: Date.now(), icon: "ok", text: e instanceof Error ? e.message : "Something went wrong" });
    }
  };

  const callWaiter = () => {
    if (waiterCalled) return setToast({ id: Date.now(), icon: "waiter", text: `${waiterFirstName} is already on the way` });
    void send(`/api/tables/${table}/requests`, { kind: "waiter" }, { id: Date.now(), icon: "waiter", text: `${waiterFirstName} is on the way to Table ${table}` });
  };

  const requestBill = () => {
    mascot.play("celebrate");
    void send(`/api/tables/${table}/bill`, {}, { id: Date.now(), icon: "bill", text: "Bill requested — pay from your phone or at the table" });
  };

  const quickRequest = (r: QuickRequest) => {
    setSheetOpen(false);
    void send(`/api/tables/${table}/requests`, { kind: r.id }, { id: Date.now(), icon: "ok", text: `${waiterFirstName} will bring: ${r.label.toLowerCase()}` });
  };

  const orderCode = view ? view.sessionId.slice(0, 4).toUpperCase() : "····";

  return (
    <div className="min-h-dvh bg-backdrop">
      <main className="relative mx-auto min-h-dvh w-full max-w-[440px] overflow-hidden bg-page pb-32 sm:shadow-[0_0_80px_rgba(20,20,20,0.08)]">
        <CurvedHero
          table={table}
          orderId={orderCode}
          stage={stage}
          chefName={meta.chefName}
          pillText={pillText}
          cartCount={0}
          mascotState={mascot.state}
          mascotClips={mascotClips}
          onMascotOneShotEnd={mascot.finish}
          onChefTap={hasOrder ? stepStage : undefined}
        />

        <div className="space-y-6 px-4 pt-2">
          {!view ? (
            <div className="space-y-3">
              {[140, 220].map((h) => (
                <div key={h} className="animate-pulse rounded-[28px] bg-surface" style={{ height: h }} />
              ))}
            </div>
          ) : !hasOrder ? (
            <EmptyOrders table={table} />
          ) : (
            <>
              <OrderSummary
                stage={stage}
                placedAt={view.rounds[0]?.placedAt ?? null}
                itemCount={bill.count}
                table={table}
                eta={eta}
              />
              <ItemCards items={items} now={now} />
              <Link
                href={`/table/${table}`}
                className="flex h-12 items-center justify-center gap-2 rounded-full border-[1.5px] border-dashed border-ink/15 text-[13.5px] font-semibold text-ink/70"
              >
                <UtensilsCrossed className="size-4" /> Order more — it joins the same bill
              </Link>
              <section>
                <h2 className="mb-3 text-[17px] font-bold">Need anything?</h2>
                <WaiterCard
                  waiter={meta.waiter}
                  table={table}
                  called={waiterCalled}
                  onCall={callWaiter}
                  onMessage={() => setSheetOpen(true)}
                />
              </section>
              <BillCard
                table={table}
                phones={view.rounds.length}
                subtotal={bill.subtotal}
                gst={bill.gst}
                total={bill.total}
                billRequested={Boolean(view.billRequestedAt)}
                paid={paid}
                onRequestBill={requestBill}
              />
            </>
          )}
          {live.error && <p className="text-center text-[12px] font-medium text-nonveg">{live.error} — retrying…</p>}
        </div>
      </main>

      {/* toast */}
      <div className="pointer-events-none fixed inset-x-0 bottom-28 z-40 mx-auto flex max-w-[440px] justify-center px-6" aria-live="polite">
        <AnimatePresence>
          {toast && (
            <motion.div
              key={toast.id}
              initial={{ y: 20, opacity: 0, scale: 0.95 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: 10, opacity: 0 }}
              className="flex items-center gap-2.5 rounded-full bg-ink py-2 pr-5 pl-2 text-[13px] font-semibold text-white shadow-nav"
            >
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-white text-ink">
                {toast.icon === "waiter" ? <BellRing className="size-4" /> : toast.icon === "bill" ? <ReceiptText className="size-4" /> : <Check className="size-4" strokeWidth={2.6} />}
              </span>
              {toast.text}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <QuickRequestSheet open={sheetOpen} waiterName={meta.waiter.name} onClose={() => setSheetOpen(false)} onPick={quickRequest} />
      <BottomNav table={table} active="orders" onCallWaiter={callWaiter} />
    </div>
  );
}

function EmptyOrders({ table }: { table: number }) {
  return (
    <section className="rounded-[28px] bg-surface p-6 text-center">
      <p className="text-[18px] font-extrabold">Nothing ordered yet</p>
      <p className="mt-1 text-[13px] text-muted">Pick something from the menu — Chef Arjun starts cooking the moment you order.</p>
      <Link
        href={`/table/${table}`}
        className="mx-auto mt-5 flex h-12 w-fit items-center gap-2 rounded-full bg-ink pr-2 pl-5 text-[14px] font-semibold text-white"
      >
        Browse the menu
        <span className="grid size-8 place-items-center rounded-full bg-white/15"><ArrowRight className="size-4" /></span>
      </Link>
    </section>
  );
}

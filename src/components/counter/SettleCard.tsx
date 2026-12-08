"use client";

import { motion } from "motion/react";
import { useState } from "react";
import { Check, ClipboardEdit, Download, Loader2, Minus, Percent, Plus, Printer, ReceiptText, Sparkles, Trash2, Users, X } from "lucide-react";
import { SplitBillModal } from "@/components/SplitBillModal";
import { ThermalBillPreview } from "@/components/ThermalBillPreview";
import type { CounterRound, CounterTable, PayMethod } from "@/lib/api-types";
import { formatINR } from "@/lib/order";
import type { ShopReceiptSettings } from "@/lib/restaurant";
import { buildThermalBillData, downloadThermalBillPng, printThermalBill, type ThermalBillData } from "@/lib/thermal-bill";
import { STATUS, ago, rupees } from "./status";

const METHODS: { id: PayMethod; label: string }[] = [
  { id: "upi", label: "UPI" },
  { id: "card", label: "Card" },
  { id: "cash", label: "Cash" },
];

/** Bill for the picked table: collect the payment (test mode), then free the table once it's wiped. */
export function SettleCard({ t, shop, menu, now, onPay, onCleaned, onAction }: {
  t: CounterTable | null;
  shop: ShopReceiptSettings;
  menu: { id: string; name: string; price: number }[];
  now: number;
  onPay: (table: number, method: PayMethod) => Promise<void>;
  onCleaned: (table: number) => Promise<void>;
  onAction: (payload: Record<string, unknown>, done?: string) => Promise<void>;
}) {
  const [method, setMethod] = useState<PayMethod>("upi");
  const [busy, setBusy] = useState(false);
  const [billOpen, setBillOpen] = useState(false);
  const [ordersOpen, setOrdersOpen] = useState(false);
  const [discountOpen, setDiscountOpen] = useState(false);
  const [splitOpen, setSplitOpen] = useState(false);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  const shell = "lift relative flex min-h-0 flex-col overflow-hidden rounded-3xl bg-ink px-[22px] py-[18px] text-white";
  const circle = <span aria-hidden="true" className="pointer-events-none absolute -top-16 -right-12 size-48 rounded-full bg-white/5" />;

  if (!t || t.rounds === 0) {
    return (
      <div className={shell}>
        {circle}
        <b className="text-[16px] font-extrabold">{t ? `Table ${t.table} is ${t.status === "seated" ? "looking at the menu" : "free"}` : "Settle a table"}</b>
        <p className="mt-1 text-[12.5px] font-semibold text-white/60">{t ? "Nothing ordered yet." : "Tap a table on the floor to see its bill here."}</p>
        <p className="mt-auto text-center text-[10.5px] font-semibold text-white/45">Payments here are test mode — no real charge</p>
      </div>
    );
  }

  const paid = Boolean(t.paidAt);
  const bill = buildThermalBillData({
    shop,
    table: t.table,
    sessionId: t.sessionId,
    customerName: t.customerName,
    lines: t.lines,
    subtotal: t.subtotal,
    gst: t.gst,
    serviceCharge: t.serviceCharge,
    discount: t.discount,
    total: t.total,
    paidAt: t.paidAt,
    payment: t.payment,
    now,
  });

  const collectAndShowBill = async () => {
    await run(async () => {
      await onPay(t.table, method);
      setBillOpen(true);
    });
  };

  return (
    <>
    <div className={shell}>
      {circle}
      <div key={`${t.table}-${paid}`} className="relative flex animate-[rise_.45s_backwards] items-center gap-3">
        <span className="grid size-[42px] shrink-0 place-items-center rounded-[14px] font-extrabold" style={{ background: STATUS[t.status].color }}>
          T{t.table}
        </span>
        <div className="min-w-0">
          <b className="block text-[16px] font-extrabold">{paid ? `Table ${t.table} paid` : `Settle Table ${t.table}`}</b>
          <small className="text-[11.5px] font-semibold text-white/60">
            {t.rounds} {t.rounds === 1 ? "order" : "orders"} · {t.items} items{t.billRequestedAt && !paid ? ` · asked ${ago(now - t.billRequestedAt)} ago` : ""}
          </small>
        </div>
        <div className="ml-auto text-right">
          <small className="block text-[11px] font-semibold text-white/60">{paid ? `By ${t.payment?.method.toUpperCase()}` : "To collect"}</small>
          <b className="text-[26px] font-extrabold tracking-tight">{rupees(paid ? t.payment?.amount ?? t.total : t.total)}</b>
        </div>
      </div>

      <div className="relative mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] font-semibold text-white/70">
        <span>Items {formatINR(t.subtotal)}</span>
        <span>GST {formatINR(t.gst)}</span>
        {t.serviceCharge > 0 && <span>Svc {formatINR(t.serviceCharge)}</span>}
        {t.discount && t.discount.amount > 0 && <span className="text-leaf-300">Disc -{formatINR(t.discount.amount)}</span>}
      </div>

      <div className="relative mt-2 flex flex-wrap items-center gap-1.5">
        <button type="button" onClick={() => setOrdersOpen(true)} className="flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11.5px] font-bold text-white hover:bg-white/20">
          <ClipboardEdit className="size-3.5" /> Orders
        </button>
        {!paid && (
          <button type="button" onClick={() => setDiscountOpen(true)} className="flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11.5px] font-bold text-white hover:bg-white/20">
            <Percent className="size-3.5" /> Discount
          </button>
        )}
        <button type="button" onClick={() => setSplitOpen(true)} className="flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11.5px] font-bold text-white hover:bg-white/20">
          <Users className="size-3.5" /> Split
        </button>
        <div className="ml-auto flex items-center gap-1">
          <button type="button" onClick={() => setBillOpen(true)} title="Preview thermal bill" className="flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11.5px] font-bold text-white hover:bg-white/20">
            <ReceiptText className="size-3.5" /> Bill
          </button>
          <button type="button" onClick={() => downloadThermalBillPng(bill)} title="Download PNG bill" className="flex items-center gap-1 rounded-full bg-white/10 px-2 py-1 text-[11.5px] font-bold text-white hover:bg-white/20">
            <Download className="size-3.5" />
          </button>
          <button type="button" onClick={() => printThermalBill(bill)} title="Print thermal bill" className="flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11.5px] font-bold text-white hover:bg-white/20">
            <Printer className="size-3.5" />
          </button>
        </div>
      </div>

      {paid ? (
        <div className="relative mt-auto">
          <button
            type="button"
            disabled={busy}
            onClick={() => run(() => onCleaned(t.table))}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-[14px] bg-white text-[14px] font-extrabold text-ink hover:bg-leaf-100 disabled:opacity-60"
          >
            {busy ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />} Table wiped — free it
          </button>
          <p className="mt-1.5 text-center text-[10.5px] font-semibold text-white/45">Paid {ago(now - (t.paidAt ?? now))} ago · test mode</p>
        </div>
      ) : (
        <div className="relative mt-auto">
          <div className="flex gap-2">
            <div className="grid flex-1 grid-cols-3 gap-1 rounded-[14px] bg-white/10 p-1">
              {METHODS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={method === m.id}
                  onClick={() => setMethod(m.id)}
                  className={`relative h-9 rounded-[11px] text-[13px] font-extrabold ${method === m.id ? "text-ink" : "text-white/80 hover:bg-white/10"}`}
                >
                  {method === m.id && <motion.span layoutId="settle-method" transition={{ type: "spring", stiffness: 500, damping: 36 }} className="absolute inset-0 rounded-[11px] bg-white" />}
                  <span className="relative">{m.label}</span>
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => void collectAndShowBill()}
              className="flex h-11 items-center gap-2 rounded-[14px] bg-leaf-500 px-4 text-[14px] font-extrabold text-white hover:bg-leaf-600 hover:shadow-[0_8px_20px_rgb(127_165_58/0.45)] disabled:opacity-60"
            >
              {busy ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />} Collect
            </button>
          </div>
          <p className="mt-1.5 text-center text-[10.5px] font-semibold text-white/45">Test mode — no real charge</p>
        </div>
      )}
    </div>
    {billOpen && <ThermalBillModal bill={bill} onClose={() => setBillOpen(false)} />}
    {ordersOpen && (
      <ManageOrdersModal
        table={t.table}
        paid={paid}
        rounds={t.activeRounds}
        menu={menu}
        onAction={onAction}
        onClose={() => setOrdersOpen(false)}
      />
    )}
    {discountOpen && (
      <DiscountModal
        table={t.table}
        initial={t.discount}
        onAction={onAction}
        onClose={() => setDiscountOpen(false)}
      />
    )}
    {splitOpen && (
      <SplitBillModal
        lines={t.lines}
        serviceChargePct={shop.serviceChargePct}
        discount={t.discount}
        grandTotal={t.total}
        onClose={() => setSplitOpen(false)}
      />
    )}
    </>
  );
}

export function ThermalBillModal({ bill, onClose }: { bill: ThermalBillData; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/50 p-4 backdrop-blur-xs" onClick={onClose}>
      <div
        className="flex max-h-[90dvh] w-full max-w-[400px] flex-col overflow-hidden rounded-3xl bg-surface shadow-lift"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-line bg-white px-5 py-3.5">
          <div>
            <b className="text-[15px] font-extrabold text-ink">Thermal Bill · {bill.orderType === "Takeaway" ? `Takeaway ${bill.tokenNo}` : bill.tableNo}</b>
            <p className="text-[11px] font-semibold text-muted">{bill.billNo} · {bill.paid ? `Paid (${bill.paymentMode})` : "Unpaid preview"}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="grid size-8 place-items-center rounded-full bg-surface text-ink hover:bg-line">
            <X className="size-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-4">
          <ThermalBillPreview bill={bill} />
        </div>

        <div className="flex gap-2 border-t border-line bg-white p-3.5">
          <button
            type="button"
            onClick={() => downloadThermalBillPng(bill)}
            className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-line bg-surface text-[13px] font-extrabold text-ink hover:bg-line"
          >
            <Download className="size-4" /> Download PNG
          </button>
          <button
            type="button"
            onClick={() => printThermalBill(bill)}
            className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-ink text-[13px] font-extrabold text-white hover:bg-ink-soft"
          >
            <Printer className="size-4" /> Print Bill
          </button>
        </div>
      </div>
    </div>
  );
}

const ORDER_STAGES: { id: CounterRound["status"]; label: string }[] = [
  { id: "new", label: "Placed" },
  { id: "cooking", label: "Cooking" },
  { id: "ready", label: "Ready" },
  { id: "served", label: "Served" },
];

function ManageOrdersModal({
  table,
  paid,
  rounds,
  menu,
  onAction,
  onClose,
}: {
  table: number;
  paid: boolean;
  rounds: CounterRound[];
  menu: { id: string; name: string; price: number }[];
  onAction: (payload: Record<string, unknown>, done?: string) => Promise<void>;
  onClose: () => void;
}) {
  const [addMenuId, setAddMenuId] = useState(menu[0]?.id ?? "");
  const [busy, setBusy] = useState(false);

  const run = async (payload: Record<string, unknown>, msg?: string) => {
    setBusy(true);
    try {
      await onAction(payload, msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/50 p-4 backdrop-blur-xs" onClick={onClose}>
      <div
        className="flex max-h-[90dvh] w-full max-w-[520px] flex-col overflow-hidden rounded-3xl bg-white text-ink shadow-lift"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <div>
            <b className="text-[15.5px] font-extrabold">Manage Orders · Table {table}</b>
            <p className="text-[11.5px] font-semibold text-muted">Update order status or edit items &amp; quantities</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="grid size-8 place-items-center rounded-full bg-surface hover:bg-line">
            <X className="size-4" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-5">
          {rounds.length === 0 ? (
            <p className="py-6 text-center text-[13px] font-semibold text-muted">No orders on this table yet.</p>
          ) : (
            rounds.map((r, idx) => (
              <div key={r.id} className="rounded-2xl border border-line bg-surface p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <b className="text-[13.5px] font-extrabold">Order #{r.code} · Round {idx + 1}</b>
                  {!paid && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void run({ action: "cancel-round", roundId: r.id }, `Order #${r.code} cancelled`)}
                      className="flex items-center gap-1 rounded-full bg-[#fdecea] px-2.5 py-1 text-[11px] font-extrabold text-nonveg hover:bg-nonveg hover:text-white disabled:opacity-60"
                    >
                      <Trash2 className="size-3" /> Cancel order
                    </button>
                  )}
                </div>

                {/* Status stepper */}
                <div className="mt-2.5 grid grid-cols-4 gap-1 rounded-xl bg-white p-1">
                  {ORDER_STAGES.map((st) => {
                    const active = r.status === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        disabled={busy}
                        onClick={() => void run({ action: "set-round-status", roundId: r.id, status: st.id }, `Order #${r.code} → ${st.label}`)}
                        className={`h-8 rounded-lg text-[11.5px] font-extrabold transition-colors ${
                          active ? "bg-ink text-white" : "text-ink/65 hover:bg-surface"
                        }`}
                      >
                        {st.label}
                      </button>
                    );
                  })}
                </div>

                {/* Items */}
                <ul className="mt-3 divide-y divide-dashed divide-line">
                  {r.items.map((it) => (
                    <li key={it.id} className="flex items-center justify-between gap-2 py-2 text-[13px]">
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-bold">{it.name}</p>
                        <p className="text-[11px] font-semibold text-muted">{formatINR(it.price)} each</p>
                      </div>
                      {!paid ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void run({ action: "update-item-qty", roundId: r.id, itemId: it.id, qty: it.qty - 1 })}
                            className="grid size-7 place-items-center rounded-full bg-white shadow-xs hover:bg-line disabled:opacity-50"
                            aria-label={`Decrease ${it.name}`}
                          >
                            <Minus className="size-3.5" />
                          </button>
                          <span className="w-6 text-center font-extrabold tabular-nums">{it.qty}</span>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void run({ action: "update-item-qty", roundId: r.id, itemId: it.id, qty: it.qty + 1 })}
                            className="grid size-7 place-items-center rounded-full bg-white shadow-xs hover:bg-line disabled:opacity-50"
                            aria-label={`Increase ${it.name}`}
                          >
                            <Plus className="size-3.5" />
                          </button>
                        </div>
                      ) : (
                        <span className="font-bold">× {it.qty}</span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))
          )}

          {!paid && menu.length > 0 && (
            <div className="flex items-center gap-2 rounded-2xl border border-dashed border-ink/20 p-3">
              <select
                value={addMenuId}
                onChange={(e) => setAddMenuId(e.target.value)}
                className="h-10 min-w-0 flex-1 rounded-xl border border-line bg-surface px-3 text-[13px] font-semibold outline-none"
              >
                {menu.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({formatINR(m.price, { whole: true })})
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={busy || !addMenuId}
                onClick={() => void run({ action: "add-item", table, menuId: addMenuId, qty: 1 }, "Item added")}
                className="h-10 shrink-0 rounded-xl bg-leaf-500 px-4 text-[13px] font-extrabold text-white hover:bg-leaf-600 disabled:opacity-60"
              >
                + Add item
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function DiscountModal({
  table,
  initial,
  onAction,
  onClose,
}: {
  table: number;
  initial: CounterTable["discount"];
  onAction: (payload: Record<string, unknown>, done?: string) => Promise<void>;
  onClose: () => void;
}) {
  const [type, setType] = useState<"percent" | "flat">(initial?.type ?? "percent");
  const [value, setValue] = useState(initial ? String(initial.value) : "");
  const [reason, setReason] = useState(initial?.reason ?? "");
  const [saving, setSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const num = Number(value);
      await onAction(
        { action: "set-discount", table, discount: num > 0 ? { type, value: num, reason } : null },
        num > 0 ? "Discount applied" : "Discount removed",
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/50 p-4 backdrop-blur-xs" onClick={onClose}>
      <form
        onSubmit={(e) => void submit(e)}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[380px] overflow-hidden rounded-3xl bg-white text-ink shadow-lift"
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <b className="text-[15.5px] font-extrabold">Discount · Table {table}</b>
          <button type="button" onClick={onClose} aria-label="Close" className="grid size-8 place-items-center rounded-full bg-surface hover:bg-line">
            <X className="size-4" />
          </button>
        </div>

        <div className="space-y-3.5 p-5 text-[13px]">
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-surface p-1">
            <button
              type="button"
              onClick={() => setType("percent")}
              className={`h-9 rounded-lg font-extrabold ${type === "percent" ? "bg-ink text-white" : "text-ink/70"}`}
            >
              Percentage (%)
            </button>
            <button
              type="button"
              onClick={() => setType("flat")}
              className={`h-9 rounded-lg font-extrabold ${type === "flat" ? "bg-ink text-white" : "text-ink/70"}`}
            >
              Flat Amount (₹)
            </button>
          </div>

          <label className="block">
            <span className="mb-1 block font-bold text-ink/80">{type === "percent" ? "Discount %" : "Discount Amount (₹)"}</span>
            <input
              type="number"
              min="0"
              max={type === "percent" ? 100 : 100000}
              step="any"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={type === "percent" ? "e.g. 10" : "e.g. 50"}
              className="h-10 w-full rounded-xl border border-line bg-surface px-3 font-semibold outline-none focus:border-ink focus:bg-white"
            />
          </label>

          <label className="block">
            <span className="mb-1 block font-bold text-ink/80">Reason (optional)</span>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Regular guest, coupon"
              className="h-10 w-full rounded-xl border border-line bg-surface px-3 font-semibold outline-none focus:border-ink focus:bg-white"
            />
          </label>
        </div>

        <div className="flex gap-2 border-t border-line bg-surface px-5 py-3.5">
          {initial && (
            <button
              type="button"
              disabled={saving}
              onClick={() =>
                void (async () => {
                  setSaving(true);
                  await onAction({ action: "set-discount", table, discount: null }, "Discount removed");
                  setSaving(false);
                  onClose();
                })()
              }
              className="h-10 rounded-xl border border-line bg-white px-3.5 text-[12.5px] font-bold text-nonveg hover:bg-[#fdecea]"
            >
              Clear
            </button>
          )}
          <button type="submit" disabled={saving} className="h-10 flex-1 rounded-xl bg-ink text-[13px] font-extrabold text-white hover:bg-ink-soft disabled:opacity-60">
            {saving ? "Saving…" : "Apply Discount"}
          </button>
        </div>
      </form>
    </div>
  );
}

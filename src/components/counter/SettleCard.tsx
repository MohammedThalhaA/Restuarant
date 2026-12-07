"use client";

import { motion } from "motion/react";
import { useState } from "react";
import { Check, Loader2, Printer, Sparkles } from "lucide-react";
import type { CounterTable, PayMethod } from "@/lib/api-types";
import { formatINR } from "@/lib/order";
import { RESTAURANT } from "@/lib/restaurant";
import { STATUS, ago, rupees } from "./status";

const METHODS: { id: PayMethod; label: string }[] = [
  { id: "upi", label: "UPI" },
  { id: "card", label: "Card" },
  { id: "cash", label: "Cash" },
];

/** Bill for the picked table: collect the payment (test mode), then free the table once it's wiped. */
export function SettleCard({ t, now, onPay, onCleaned }: {
  t: CounterTable | null;
  now: number;
  onPay: (table: number, method: PayMethod) => Promise<void>;
  onCleaned: (table: number) => Promise<void>;
}) {
  const [method, setMethod] = useState<PayMethod>("upi");
  const [busy, setBusy] = useState(false);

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
  return (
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

      <div className="relative mt-2 flex items-center gap-4 text-[12px] font-semibold text-white/70">
        <span>Items {formatINR(t.subtotal)}</span>
        <span>GST 5% {formatINR(t.gst)}</span>
        <button type="button" onClick={() => printBill(t)} className="ml-auto flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 font-bold text-white hover:bg-white/20">
          <Printer className="size-3.5" /> Print bill
        </button>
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
              onClick={() => run(() => onPay(t.table, method))}
              className="flex h-11 items-center gap-2 rounded-[14px] bg-leaf-500 px-4 text-[14px] font-extrabold text-white hover:bg-leaf-600 hover:shadow-[0_8px_20px_rgb(127_165_58/0.45)] disabled:opacity-60"
            >
              {busy ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />} Collect
            </button>
          </div>
          <p className="mt-1.5 text-center text-[10.5px] font-semibold text-white/45">Test mode — no real charge</p>
        </div>
      )}
    </div>
  );
}

/** Small printable bill for the table. */
function printBill(t: CounterTable) {
  const w = window.open("", "_blank", "width=380,height=640");
  if (!w) return;
  const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);
  const rows = t.lines
    .map((l) => `<tr><td>${l.qty}× ${esc(l.name)}</td><td style="text-align:right">${formatINR(l.price * l.qty)}</td></tr>`)
    .join("");
  w.document.write(`<!doctype html><title>Table ${t.table} bill</title><body style="font-family:system-ui;padding:16px;font-size:14px">
    <h2 style="margin:0">${esc(RESTAURANT.name)}</h2><p style="margin:4px 0 12px">Table ${t.table} · ${new Date().toLocaleString("en-IN")}</p>
    <table style="width:100%;border-collapse:collapse">${rows}
    <tr><td style="padding-top:10px;border-top:1px dashed #999">Items</td><td style="padding-top:10px;border-top:1px dashed #999;text-align:right">${formatINR(t.subtotal)}</td></tr>
    <tr><td>GST 5%</td><td style="text-align:right">${formatINR(t.gst)}</td></tr>
    <tr><td style="font-weight:800;font-size:18px">Total</td><td style="font-weight:800;font-size:18px;text-align:right">${formatINR(t.total)}</td></tr></table>
    ${t.payment ? `<p>Paid by ${t.payment.method.toUpperCase()} (test mode)</p>` : ""}
    <p style="text-align:center;margin-top:18px">Thank you — visit again!</p>
    <script>print();setTimeout(()=>close(),300)</script></body>`);
  w.document.close();
}

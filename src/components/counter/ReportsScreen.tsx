"use client";

import { useEffect } from "react";
import { Download, IndianRupee, ReceiptText, TrendingUp, Users, UtensilsCrossed } from "lucide-react";
import type { ReportsView } from "@/lib/api-types";
import { formatINR } from "@/lib/order";
import { useLive } from "@/lib/use-live";
import { PageSkeleton, useCounterSignOut } from "./CounterShell";

export function ReportsScreen() {
  const onSignedOut = useCounterSignOut();
  const live = useLive<ReportsView>("/api/counter/reports", 5000);
  const r = live.data;

  useEffect(() => {
    if (live.error === "Staff only") onSignedOut();
  }, [live.error, onSignedOut]);

  if (!r) return <PageSkeleton error={live.error} cards={4} tiles={3} />;

  const { summary, byPayment, byItem } = r;
  const totalPaymentAmt = byPayment.reduce((s, p) => s + p.amount, 0) || 1;
  const totalItemRev = byItem.reduce((s, i) => s + i.revenue, 0) || 1;

  const exportCsv = () => {
    const lines = [
      `Report Date,${r.dayLabel}`,
      `Total Sales,${summary.sales}`,
      `Subtotal,${summary.subtotal}`,
      `GST,${summary.gst}`,
      `Service Charge,${summary.serviceCharge}`,
      `Discounts,${summary.discount}`,
      `Orders,${summary.orders}`,
      `Tables Served,${summary.tablesServed}`,
      "",
      "Payment Method,Count,Amount",
      ...byPayment.map((p) => `${p.method.toUpperCase()},${p.count},${p.amount}`),
      "",
      "Item Name,Qty Sold,Revenue",
      ...byItem.map((i) => `"${i.name.replace(/"/g, '""')}",${i.qty},${i.revenue}`),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sales-report-${new Date(r.now).toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <main className="flex min-w-0 flex-1 flex-col gap-5 overflow-y-auto px-4 py-6 sm:px-7">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[24px] leading-tight font-extrabold tracking-tight">Sales Reports</h1>
          <p className="mt-1 text-[13.5px] font-medium text-muted">
            Day sales, payment breakdown &amp; item-wise performance · {r.dayLabel}
          </p>
        </div>
        <button
          type="button"
          onClick={exportCsv}
          className="flex h-11 items-center gap-2 rounded-full bg-ink px-5 text-[13.5px] font-extrabold text-white shadow-soft hover:bg-ink-soft"
        >
          <Download className="size-4" /> Export CSV
        </button>
      </header>

      {/* Day Sales Summary */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard icon={<IndianRupee className="size-5 text-leaf-600" />} label="Day Sales" value={formatINR(summary.sales)} sub={`Avg bill: ${summary.avgBill ? formatINR(summary.avgBill) : "—"}`} />
        <MetricCard icon={<Users className="size-5 text-sky" />} label="Tables Paid" value={String(summary.tablesServed)} sub={`${summary.orders} order rounds`} />
        <MetricCard icon={<ReceiptText className="size-5 text-spice" />} label="Tax & Service" value={formatINR(summary.gst + summary.serviceCharge)} sub={`GST ${formatINR(summary.gst)} · Svc ${formatINR(summary.serviceCharge)}`} />
        <MetricCard icon={<TrendingUp className="size-5 text-nonveg" />} label="Discounts Given" value={formatINR(summary.discount)} sub={`Net subtotal ${formatINR(summary.subtotal)}`} />
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[360px_1fr]">
        {/* Payment-wise Summary */}
        <section className="rounded-3xl border border-white bg-white/95 p-5 shadow-soft">
          <h2 className="text-[16px] font-extrabold">Payment-wise Summary</h2>
          <p className="text-[12px] font-medium text-muted">Collected today across UPI, Card, and Cash</p>
          <div className="mt-4 space-y-4">
            {byPayment.map((p) => {
              const pct = Math.round((p.amount / totalPaymentAmt) * 100);
              return (
                <div key={p.method} className="space-y-1.5">
                  <div className="flex items-baseline justify-between text-[13.5px]">
                    <span className="font-extrabold uppercase">{p.method}</span>
                    <span className="font-bold">
                      {formatINR(p.amount)} <span className="text-[11.5px] font-semibold text-muted">({p.count} bills · {pct}%)</span>
                    </span>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-surface">
                    <div className="h-full rounded-full bg-leaf-500 transition-all" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Item-wise Sales */}
        <section className="rounded-3xl border border-white bg-white/95 p-5 shadow-soft">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-[16px] font-extrabold">Item-wise Sales</h2>
              <p className="text-[12px] font-medium text-muted">Paid dishes ranked by revenue today</p>
            </div>
            <UtensilsCrossed className="size-5 text-muted" />
          </div>

          {byItem.length === 0 ? (
            <p className="py-10 text-center text-[13px] font-semibold text-muted">No paid items recorded today yet.</p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full border-collapse text-[13px]">
                <thead>
                  <tr className="border-b border-line text-left text-[11px] font-extrabold tracking-wide text-muted uppercase">
                    <th className="pb-2">Item</th>
                    <th className="pb-2 text-right">Qty</th>
                    <th className="pb-2 text-right">Revenue</th>
                    <th className="pb-2 text-right">Share</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-dashed divide-line">
                  {byItem.map((item) => (
                    <tr key={item.menuId}>
                      <td className="py-2.5 pr-3 font-bold">{item.name}</td>
                      <td className="py-2.5 text-right font-semibold tabular-nums">{item.qty}</td>
                      <td className="py-2.5 text-right font-extrabold tabular-nums">{formatINR(item.revenue)}</td>
                      <td className="py-2.5 text-right text-[12px] font-semibold text-muted tabular-nums">
                        {Math.round((item.revenue / totalItemRev) * 100)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

function MetricCard({ icon, label, value, sub }: { icon: React.ReactNode; label: string; value: string; sub: string }) {
  return (
    <div className="rounded-3xl border border-white bg-white/95 p-4 shadow-soft">
      <div className="flex items-center justify-between">
        <span className="text-[12px] font-bold text-muted">{label}</span>
        <span className="grid size-9 place-items-center rounded-2xl bg-surface">{icon}</span>
      </div>
      <p className="mt-2 text-[24px] leading-none font-extrabold tracking-tight tabular-nums">{value}</p>
      <p className="mt-1.5 text-[11.5px] font-semibold text-muted">{sub}</p>
    </div>
  );
}

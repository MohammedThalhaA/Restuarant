"use client";

import { useEffect, useState } from "react";
import { Download, IndianRupee, ReceiptText, Search, TrendingUp, Users, X } from "lucide-react";
import type { ReportsView } from "@/lib/api-types";
import { formatINR } from "@/lib/order";
import { useLive } from "@/lib/use-live";
import { PageSkeleton, useCounterSignOut } from "./CounterShell";

export function ReportsScreen() {
  const onSignedOut = useCounterSignOut();
  const live = useLive<ReportsView>("/api/counter/reports", 5000);
  const r = live.data;
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (live.error === "Staff only") onSignedOut();
  }, [live.error, onSignedOut]);

  if (!r) return <PageSkeleton error={live.error} cards={4} tiles={3} />;

  const { summary, byPayment, byItem } = r;
  const totalPaymentAmt = byPayment.reduce((s, p) => s + p.amount, 0) || 1;
  const totalItemRev = byItem.reduce((s, i) => s + i.revenue, 0) || 1;
  const totalQty = byItem.reduce((s, i) => s + i.qty, 0);
  const q = query.trim().toLowerCase();
  const ranked = byItem.map((item, i) => ({ ...item, rank: i + 1 }));
  const items = q ? ranked.filter((i) => i.name.toLowerCase().includes(q)) : ranked;
  const topHour = Math.max(1, ...r.hourly.map((h) => h.sales));
  const busiest = r.hourly.find((h) => h.sales === topHour);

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
    // fits the screen: the cards stay put and only the dish list scrolls (on smaller screens the page scrolls)
    <main className="flex min-w-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-5 sm:px-7 xl:min-h-0 xl:overflow-hidden">
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-4">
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
      <section className="grid shrink-0 grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard icon={<IndianRupee className="size-5 text-leaf-600" />} label="Day Sales" value={formatINR(summary.sales)} sub={`Avg bill: ${summary.avgBill ? formatINR(summary.avgBill) : "—"}`} />
        <MetricCard icon={<Users className="size-5 text-sky" />} label="Tables Paid" value={String(summary.tablesServed)} sub={`${summary.orders} order rounds`} />
        <MetricCard icon={<ReceiptText className="size-5 text-spice" />} label="Tax & Service" value={formatINR(summary.gst + summary.serviceCharge)} sub={`GST ${formatINR(summary.gst)} · Svc ${formatINR(summary.serviceCharge)}`} />
        <MetricCard icon={<TrendingUp className="size-5 text-nonveg" />} label="Discounts Given" value={formatINR(summary.discount)} sub={`Net subtotal ${formatINR(summary.subtotal)}`} />
      </section>

      <div className="grid grid-cols-1 gap-4 xl:min-h-0 xl:flex-1 lg:grid-cols-[340px_1fr] xl:grid-cols-[380px_1fr]">
        <div className="flex flex-col gap-4 xl:min-h-0">
          {/* Payment-wise Summary */}
          <section className="shrink-0 rounded-3xl border border-white bg-white/95 p-5 shadow-soft">
            <h2 className="text-[16px] font-extrabold">Payment-wise Summary</h2>
            <p className="text-[12px] font-medium text-muted">Collected today across UPI, Card, and Cash</p>
            <div className="mt-3.5 space-y-3">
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

          {/* Sales by hour */}
          <section className="flex min-h-[220px] flex-col rounded-3xl border border-white bg-white/95 p-5 shadow-soft xl:min-h-0 xl:flex-1">
            <h2 className="text-[16px] font-extrabold">Sales by Hour</h2>
            <p className="text-[12px] font-medium text-muted">
              Money collected in the last 12 hours
              {busiest && busiest.sales > 0 && ` · busiest ${hourLabel(busiest.hour)}, ${formatINR(busiest.sales)}`}
            </p>
            <div className="mt-3 flex min-h-[110px] flex-1 items-end gap-1.5">
              {r.hourly.map((h) => (
                <div key={h.hour} className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1" title={`${hourLabel(h.hour)}: ${formatINR(h.sales)}`}>
                  <div
                    className={`w-full rounded-t-[6px] transition-all ${h.sales === topHour && h.sales > 0 ? "bg-leaf-500" : h.sales > 0 ? "bg-leaf-300 group-hover:bg-leaf-500" : "bg-surface"}`}
                    style={{ height: `${Math.max(4, (h.sales / topHour) * 100)}%` }}
                  />
                  <span className="text-[10px] font-bold text-muted">{hourLabel(h.hour)}</span>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Item-wise Sales */}
        <section className="flex flex-col rounded-3xl border border-white bg-white/95 p-5 shadow-soft xl:min-h-0">
          <div className="flex shrink-0 flex-wrap items-center gap-3">
            <div className="mr-auto">
              <h2 className="text-[16px] font-extrabold">Item-wise Sales</h2>
              <p className="text-[12px] font-medium text-muted">
                Paid dishes ranked by revenue today{byItem.length > 0 && ` · ${byItem.length} dishes, ${totalQty} sold`}
              </p>
            </div>
            {byItem.length > 0 && (
              <label className="flex h-10 w-[220px] items-center gap-2 rounded-full bg-surface px-3.5 transition-shadow focus-within:bg-white focus-within:ring-2 focus-within:ring-leaf-500/50">
                <Search className="size-4 shrink-0 text-muted" />
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a dish" aria-label="Find a dish" className="h-full min-w-0 flex-1 bg-transparent text-[13px] font-semibold outline-none" />
                {query && (
                  <button type="button" aria-label="Clear search" onClick={() => setQuery("")} className="grid size-6 place-items-center rounded-full hover:bg-line">
                    <X className="size-3.5" />
                  </button>
                )}
              </label>
            )}
          </div>

          {byItem.length === 0 ? (
            <p className="py-10 text-center text-[13px] font-semibold text-muted">No paid items recorded today yet.</p>
          ) : (
            <div className="mt-3 max-h-[60vh] overflow-auto xl:max-h-none xl:min-h-0 xl:flex-1">
              <table className="w-full border-collapse text-[13px]">
                <thead className="sticky top-0 z-10 bg-white">
                  <tr className="border-b border-line text-left text-[11px] font-extrabold tracking-wide text-muted uppercase">
                    <th className="w-9 py-2">#</th>
                    <th className="py-2">Item</th>
                    <th className="py-2 text-right">Qty</th>
                    <th className="py-2 text-right">Revenue</th>
                    <th className="w-[120px] py-2 pl-4 text-right">Share</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-dashed divide-line">
                  {items.map((item) => {
                    const share = (item.revenue / totalItemRev) * 100;
                    return (
                      <tr key={item.menuId}>
                        <td className="py-2 text-[12px] font-bold text-muted tabular-nums">{item.rank}</td>
                        <td className="py-2 pr-3 font-bold">{item.name}</td>
                        <td className="py-2 text-right font-semibold tabular-nums">{item.qty}</td>
                        <td className="py-2 text-right font-extrabold tabular-nums">{formatINR(item.revenue)}</td>
                        <td className="py-2 pl-4">
                          <span className="flex items-center justify-end gap-2 text-[12px] font-semibold text-muted tabular-nums">
                            <span className="h-1.5 w-12 overflow-hidden rounded-full bg-surface">
                              <span className="block h-full rounded-full bg-leaf-500" style={{ width: `${Math.max(2, share)}%` }} />
                            </span>
                            {Math.round(share)}%
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                  {items.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-[13px] font-semibold text-muted">No dish matches “{query.trim()}”.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

/** 13 → "1p", 0 → "12a" */
const hourLabel = (h: number) => `${h % 12 === 0 ? 12 : h % 12}${h < 12 ? "a" : "p"}`;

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

"use client";

import { GST_RATE } from "@/lib/order";
import type { ThermalBillData } from "@/lib/thermal-bill";

const fmtMoney = (n: number) => `₹${n.toFixed(2)}`;

/** On-screen thermal paper receipt matching the printable / PNG thermal bill format. */
export function ThermalBillPreview({ bill }: { bill: ThermalBillData }) {
  const halfRate = ((GST_RATE * 100) / 2).toFixed(1);
  const addressLines = bill.shop.address
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);

  return (
    <div className="mx-auto w-full max-w-[340px] rounded-xl border border-ink/10 bg-white px-5 py-6 text-left font-mono text-[11.5px] text-[#141414] shadow-soft">
      {/* Header */}
      <div className="text-center">
        <div className="mx-auto mb-2.5 grid size-10 place-items-center border-2 border-[#141414]">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#141414" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M7 4v14M4 4v5h6V4M15 4v14M15 4c4 1 5 5 2 8M4 19c5 3 11 3 16 0" />
          </svg>
        </div>
        <h3 className="text-[17px] font-extrabold tracking-wider uppercase">{bill.shop.name}</h3>
        {bill.shop.tagline && (
          <div className="mt-1 flex items-center gap-2 text-[9.5px] font-bold tracking-wider uppercase">
            <span className="h-px flex-1 bg-[#141414]" />
            <span>{bill.shop.tagline}</span>
            <span className="h-px flex-1 bg-[#141414]" />
          </div>
        )}
        {(addressLines.length > 0 || bill.shop.phone) && (
          <div className="mt-2 space-y-0.5 text-[10.5px] text-ink/75">
            {addressLines.map((line, i) => (
              <p key={i}>{line}</p>
            ))}
            {bill.shop.phone && <p>Ph: {bill.shop.phone}</p>}
          </div>
        )}
        {bill.shop.gstin && <p className="mt-1.5 text-[11px] font-bold uppercase">GSTIN: {bill.shop.gstin}</p>}
      </div>

      <hr className="my-3 border-t border-dashed border-ink/35" />

      {/* Metadata */}
      <dl className="space-y-1 text-[11px]">
        {[
          ["Bill No.", bill.billNo],
          ["Date", bill.dateStr],
          ["Time", bill.timeStr],
          ["Order Type", bill.orderType],
          ["Table No.", bill.tableNo],
          ["Token No.", bill.tokenNo],
        ].map(([k, v]) => (
          <div key={k} className="grid grid-cols-[100px_12px_1fr]">
            <dt className="font-bold">{k}</dt>
            <span>:</span>
            <dd className="text-right">{v}</dd>
          </div>
        ))}
      </dl>

      <hr className="my-3 border-t border-dashed border-ink/35" />

      {/* Items */}
      <table className="w-full border-collapse text-[11px]">
        <thead>
          <tr className="border-b-[1.5px] border-[#141414] text-[10px] font-extrabold">
            <th className="pb-1 text-left">ITEM</th>
            <th className="pb-1 text-right">QTY</th>
            <th className="pb-1 text-right">UNIT</th>
            <th className="pb-1 text-right">TOTAL</th>
          </tr>
        </thead>
        <tbody>
          {bill.lines.map((l, i) => (
            <tr key={`${l.name}-${i}`} className="border-b border-dashed border-ink/20 last:border-b-0">
              <td className="py-1.5 pr-2 font-semibold">{i + 1}. {l.name}</td>
              <td className="py-1.5 text-right tabular-nums">{l.qty}</td>
              <td className="py-1.5 text-right tabular-nums">{fmtMoney(l.unitPrice)}</td>
              <td className="py-1.5 text-right font-bold tabular-nums">{fmtMoney(l.total)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <hr className="my-3 border-t border-dashed border-ink/35" />

      {/* Totals */}
      <div className="space-y-1 text-[11.5px]">
        <div className="flex justify-between">
          <span>SUBTOTAL</span>
          <span className="tabular-nums">{fmtMoney(bill.subtotal)}</span>
        </div>
        <div className="flex justify-between">
          <span>CGST ({halfRate}%)</span>
          <span className="tabular-nums">{fmtMoney(bill.cgst)}</span>
        </div>
        <div className="flex justify-between">
          <span>SGST ({halfRate}%)</span>
          <span className="tabular-nums">{fmtMoney(bill.sgst)}</span>
        </div>
        {bill.serviceCharge > 0 && (
          <div className="flex justify-between">
            <span>SERVICE CHG ({bill.serviceChargePct}%)</span>
            <span className="tabular-nums">{fmtMoney(bill.serviceCharge)}</span>
          </div>
        )}
        {bill.discount && bill.discount.amount > 0 && (
          <div className="flex justify-between font-bold">
            <span>DISCOUNT{bill.discount.type === "percent" ? ` (${bill.discount.value}%)` : ""}</span>
            <span className="tabular-nums">-{fmtMoney(bill.discount.amount)}</span>
          </div>
        )}
      </div>

      <div className="my-2 flex items-baseline justify-between border-y-2 border-[#141414] py-2 font-extrabold">
        <span className="text-[13px]">GRAND TOTAL</span>
        <span className="text-[18px] tabular-nums">{fmtMoney(bill.grandTotal)}</span>
      </div>

      <hr className="my-3 border-t border-dashed border-ink/35" />

      <div className="grid grid-cols-[105px_12px_1fr] text-[11px]">
        <span className="font-bold">Customer Name</span>
        <span>:</span>
        <span className="text-right">{bill.customerName}</span>
      </div>

      <hr className="my-3 border-t border-dashed border-ink/35" />

      <div className="space-y-1.5 text-[11px]">
        <div className="flex justify-between">
          <span>Payment Status</span>
          <span className="font-extrabold">{bill.paid ? "PAID" : "PENDING"}</span>
        </div>
        <div className="flex justify-between border-t border-dashed border-ink/20 pt-1.5">
          <span>Payment Mode</span>
          <span className="font-extrabold">{bill.paymentMode}</span>
        </div>
      </div>

      {/* Footer */}
      <div className="mt-4 text-center">
        <div className="my-2 flex items-center justify-center gap-2.5">
          <span className="h-px w-10 bg-[#141414]" />
          <span className="text-[11px]">★</span>
          <span className="h-px w-10 bg-[#141414]" />
        </div>
        <p className="text-[14px] font-extrabold tracking-wider">THANK YOU</p>
        <p className="font-serif text-[12px] italic">Visit Again!</p>
      </div>
    </div>
  );
}

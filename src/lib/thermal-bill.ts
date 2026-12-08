import type { BillDiscount, PayMethod } from "./api-types";
import { GST_RATE } from "./order";
import type { ShopReceiptSettings } from "./restaurant";

export interface ThermalBillLine {
  name: string;
  qty: number;
  unitPrice: number;
  total: number;
}

export interface ThermalBillData {
  shop: ShopReceiptSettings;
  billNo: string;
  dateStr: string;
  timeStr: string;
  orderType: string;
  tableNo: string;
  tokenNo: string;
  lines: ThermalBillLine[];
  subtotal: number;
  cgst: number;
  sgst: number;
  serviceCharge: number;
  serviceChargePct: number;
  discount: BillDiscount | null;
  grandTotal: number;
  customerName: string;
  paid: boolean;
  paymentMode: string;
  fileName: string;
}

const fmtMoney = (n: number) => `₹${n.toFixed(2)}`;

export function buildThermalBillData(input: {
  shop: ShopReceiptSettings;
  table: number;
  sessionId: string;
  customerName: string;
  lines: { name: string; qty: number; price: number }[];
  subtotal: number;
  gst: number;
  serviceCharge?: number;
  discount?: BillDiscount | null;
  total: number;
  paidAt: number | null;
  payment: { method: PayMethod; amount: number } | null;
  now?: number;
  /** takeaway token number — a takeaway bill has no table */
  takeaway?: number;
}): ThermalBillData {
  const ts = input.paidAt ?? input.now ?? Date.now();
  const d = new Date(ts);
  const yy = String(d.getFullYear()).slice(-2);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const code = (input.sessionId || `${input.table}000`).replace(/[^a-zA-Z0-9]/g, "").slice(0, 4).toUpperCase().padStart(4, "0");
  const prefix = (input.shop.billPrefix || "ABC").toUpperCase();
  const takeaway = input.takeaway !== undefined;
  const tableNo = takeaway ? "—" : `T-${String(input.table).padStart(2, "0")}`;
  const tokenNo = takeaway ? `#${input.takeaway}` : code.slice(0, 3);

  const dateStr = d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
  const timeStr = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false });

  const cgst = Math.round((input.gst / 2) * 100) / 100;
  const sgst = Math.round((input.gst - cgst) * 100) / 100;
  const grandTotal = input.payment?.amount ?? input.total;

  return {
    shop: input.shop,
    billNo: `${prefix}/${yy}-${mm}/${code}`,
    dateStr,
    timeStr,
    orderType: takeaway ? "Takeaway" : "Dine In",
    tableNo,
    tokenNo,
    lines: input.lines.map((l) => ({
      name: l.name,
      qty: l.qty,
      unitPrice: l.price,
      total: Math.round(l.qty * l.price * 100) / 100,
    })),
    subtotal: input.subtotal,
    cgst,
    sgst,
    serviceCharge: input.serviceCharge ?? 0,
    serviceChargePct: input.shop.serviceChargePct ?? 0,
    discount: input.discount ?? null,
    grandTotal,
    customerName: input.customerName || (takeaway ? "Takeaway Guest" : "Dine In Guest"),
    paid: Boolean(input.paidAt && input.payment),
    paymentMode: input.payment ? input.payment.method.toUpperCase() : "PENDING",
    fileName: takeaway ? `bill-takeaway-${input.takeaway}-${code}.png` : `bill-${tableNo}-${code}.png`,
  };
}

/** Renders the thermal receipt onto a crisp 2x canvas and downloads it as a PNG image. */
export function downloadThermalBillPng(bill: ThermalBillData) {
  const W = 720;
  const PAD = 48;
  const CW = W - PAD * 2;
  const MONO = '"Courier New", ui-monospace, SFMono-Regular, Menlo, monospace';
  const SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

  const addressLines = bill.shop.address
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);

  // Measure dynamic height first
  let H = 190; // logo + name
  if (bill.shop.tagline) H += 48;
  H += addressLines.length * 26;
  if (bill.shop.phone) H += 26;
  if (bill.shop.gstin) H += 42;
  H += 36; // divider
  H += 6 * 34; // 6 meta rows
  H += 40; // divider
  H += 44; // items header
  H += bill.lines.length * 52; // item rows
  H += 32; // divider
  H += 3 * 36; // subtotal, cgst, sgst
  if (bill.serviceCharge > 0) H += 36;
  if (bill.discount && bill.discount.amount > 0) H += 36;
  H += 92; // grand total box
  H += 32; // divider
  H += 36; // customer name
  H += 32; // divider
  H += 72; // payment status + mode
  H += 136; // thank you footer

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  // White thermal paper background
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#141414";
  ctx.strokeStyle = "#141414";

  let y = 44;

  // Top square logo icon
  const boxSize = 72;
  const boxX = (W - boxSize) / 2;
  ctx.lineWidth = 3.5;
  ctx.strokeRect(boxX, y, boxSize, boxSize);
  // Fork & knife/plate emblem inside square
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  const cx = W / 2;
  const cy = y + boxSize / 2;
  // Fork
  ctx.beginPath();
  ctx.moveTo(cx - 12, cy - 16);
  ctx.lineTo(cx - 12, cy + 14);
  ctx.moveTo(cx - 18, cy - 16);
  ctx.lineTo(cx - 18, cy - 4);
  ctx.lineTo(cx - 6, cy - 4);
  ctx.lineTo(cx - 6, cy - 16);
  // Knife/ladle arc
  ctx.moveTo(cx + 8, cy - 16);
  ctx.lineTo(cx + 8, cy + 14);
  ctx.moveTo(cx + 8, cy - 16);
  ctx.quadraticCurveTo(cx + 22, cy - 12, cx + 14, cy + 2);
  // Base curve
  ctx.moveTo(cx - 18, cy + 17);
  ctx.quadraticCurveTo(cx, cy + 24, cx + 18, cy + 17);
  ctx.stroke();

  y += boxSize + 44;

  // Restaurant Name
  ctx.textAlign = "center";
  ctx.font = `800 32px ${MONO}`;
  ctx.fillText(bill.shop.name.toUpperCase(), cx, y, CW);
  y += 34;

  // Tagline with side lines
  if (bill.shop.tagline) {
    ctx.font = `700 17px ${MONO}`;
    const tag = bill.shop.tagline.toUpperCase();
    ctx.fillText(tag, cx, y, CW - 140);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(PAD, y - 6);
    ctx.lineTo(PAD + 60, y - 6);
    ctx.moveTo(W - PAD - 60, y - 6);
    ctx.lineTo(W - PAD, y - 6);
    ctx.stroke();
    y += 38;
  } else {
    y += 10;
  }

  // Address & Phone
  ctx.font = `500 18px ${MONO}`;
  ctx.fillStyle = "#333333";
  for (const line of addressLines) {
    ctx.fillText(line, cx, y, CW);
    y += 26;
  }
  if (bill.shop.phone) {
    ctx.fillText(`Ph: ${bill.shop.phone}`, cx, y, CW);
    y += 26;
  }
  ctx.fillStyle = "#141414";

  // GSTIN
  if (bill.shop.gstin) {
    y += 10;
    ctx.font = `700 19px ${MONO}`;
    ctx.fillText(`GSTIN: ${bill.shop.gstin.toUpperCase()}`, cx, y, CW);
    y += 32;
  }

  const dashedLine = (yy: number, color = "#999999") => {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(PAD, yy);
    ctx.lineTo(W - PAD, yy);
    ctx.stroke();
    ctx.restore();
  };

  y += 10;
  dashedLine(y);
  y += 32;

  // Meta rows
  const metaRows: [string, string][] = [
    ["Bill No.", bill.billNo],
    ["Date", bill.dateStr],
    ["Time", bill.timeStr],
    ["Order Type", bill.orderType],
    ["Table No.", bill.tableNo],
    ["Token No.", bill.tokenNo],
  ];
  for (const [label, val] of metaRows) {
    ctx.textAlign = "left";
    ctx.font = `700 18px ${MONO}`;
    ctx.fillText(label, PAD, y);
    ctx.fillText(":", PAD + 200, y);
    ctx.textAlign = "right";
    ctx.font = `500 18px ${MONO}`;
    ctx.fillText(val, W - PAD, y);
    y += 34;
  }

  y += 4;
  dashedLine(y);
  y += 34;

  // Items header
  const colQty = W - PAD - 230;
  const colUnit = W - PAD - 125;
  ctx.font = `800 17px ${MONO}`;
  ctx.textAlign = "left";
  ctx.fillText("ITEM", PAD, y);
  ctx.textAlign = "right";
  ctx.fillText("QTY", colQty, y);
  ctx.fillText("UNIT", colUnit, y);
  ctx.fillText("TOTAL", W - PAD, y);
  y += 12;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(PAD, y);
  ctx.lineTo(W - PAD, y);
  ctx.stroke();
  y += 30;

  // Item rows
  bill.lines.forEach((item, idx) => {
    ctx.textAlign = "left";
    ctx.font = `700 18px ${MONO}`;
    const label = `${idx + 1}. ${item.name}`;
    ctx.fillText(label.length > 24 ? `${label.slice(0, 23)}…` : label, PAD, y);
    ctx.textAlign = "right";
    ctx.font = `500 18px ${MONO}`;
    ctx.fillText(String(item.qty), colQty, y);
    ctx.fillText(fmtMoney(item.unitPrice), colUnit, y);
    ctx.font = `700 18px ${MONO}`;
    ctx.fillText(fmtMoney(item.total), W - PAD, y);
    y += 20;
    if (idx < bill.lines.length - 1) {
      dashedLine(y, "#cccccc");
    }
    y += 32;
  });

  dashedLine(y);
  y += 34;

  // Totals
  const halfRate = ((GST_RATE * 100) / 2).toFixed(1);
  const totals: [string, string][] = [
    ["SUBTOTAL", fmtMoney(bill.subtotal)],
    [`CGST (${halfRate}%)`, fmtMoney(bill.cgst)],
    [`SGST (${halfRate}%)`, fmtMoney(bill.sgst)],
  ];
  if (bill.serviceCharge > 0) totals.push([`SERVICE CHG (${bill.serviceChargePct}%)`, fmtMoney(bill.serviceCharge)]);
  if (bill.discount && bill.discount.amount > 0) {
    const lbl = bill.discount.type === "percent" ? `DISCOUNT (${bill.discount.value}%)` : "DISCOUNT";
    totals.push([lbl, `-${fmtMoney(bill.discount.amount)}`]);
  }
  for (const [k, v] of totals) {
    ctx.textAlign = "left";
    ctx.font = `500 19px ${MONO}`;
    ctx.fillText(k, PAD, y);
    ctx.textAlign = "right";
    ctx.fillText(v, W - PAD, y);
    y += 36;
  }

  // Grand total thick lines
  y += 2;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(PAD, y);
  ctx.lineTo(W - PAD, y);
  ctx.stroke();
  y += 42;

  ctx.textAlign = "left";
  ctx.font = `800 26px ${MONO}`;
  ctx.fillText("GRAND TOTAL", PAD, y);
  ctx.textAlign = "right";
  ctx.font = `800 32px ${MONO}`;
  ctx.fillText(fmtMoney(bill.grandTotal), W - PAD, y);
  y += 22;

  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(PAD, y);
  ctx.lineTo(W - PAD, y);
  ctx.stroke();
  y += 26;

  dashedLine(y);
  y += 34;

  // Customer Name
  ctx.textAlign = "left";
  ctx.font = `700 18px ${MONO}`;
  ctx.fillText("Customer Name", PAD, y);
  ctx.fillText(":", PAD + 200, y);
  ctx.textAlign = "right";
  ctx.font = `500 18px ${MONO}`;
  ctx.fillText(bill.customerName, W - PAD, y);
  y += 26;

  dashedLine(y);
  y += 34;

  // Payment Status & Mode
  ctx.textAlign = "left";
  ctx.font = `500 18px ${MONO}`;
  ctx.fillText("Payment Status", PAD, y);
  ctx.textAlign = "right";
  ctx.font = `800 18px ${MONO}`;
  ctx.fillText(bill.paid ? "PAID" : "PENDING", W - PAD, y);
  y += 18;
  dashedLine(y, "#cccccc");
  y += 30;

  ctx.textAlign = "left";
  ctx.font = `500 18px ${MONO}`;
  ctx.fillText("Payment Mode", PAD, y);
  ctx.textAlign = "right";
  ctx.font = `800 18px ${MONO}`;
  ctx.fillText(bill.paymentMode, W - PAD, y);
  y += 46;

  // Footer (single Thank You / Visit Again)
  ctx.textAlign = "center";
  ctx.font = `700 18px ${SANS}`;
  ctx.fillText("★", cx, y + 6);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(cx - 120, y);
  ctx.lineTo(cx - 24, y);
  ctx.moveTo(cx + 24, y);
  ctx.lineTo(cx + 120, y);
  ctx.stroke();
  y += 42;

  ctx.font = `800 24px ${MONO}`;
  ctx.fillText("THANK YOU", cx, y);
  y += 30;

  ctx.font = `italic 20px Georgia, serif`;
  ctx.fillText("Visit Again!", cx, y);

  const link = document.createElement("a");
  link.download = bill.fileName;
  link.href = canvas.toDataURL("image/png");
  link.click();
}

/** Opens an 80mm thermal-formatted print window and prints immediately. */
export function printThermalBill(bill: ThermalBillData) {
  const w = window.open("", "_blank", "width=380,height=720");
  if (!w) return;
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
  const halfRate = ((GST_RATE * 100) / 2).toFixed(1);
  const addressHtml = bill.shop.address
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((line) => `<div>${esc(line)}</div>`)
    .join("");

  const rowsHtml = bill.lines
    .map(
      (l, i) => `
      <tr class="item-row">
        <td>${i + 1}. ${esc(l.name)}</td>
        <td class="r">${l.qty}</td>
        <td class="r">${fmtMoney(l.unitPrice)}</td>
        <td class="r bold">${fmtMoney(l.total)}</td>
      </tr>`,
    )
    .join("");

  w.document.write(`<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>${esc(bill.billNo)}</title>
<style>
  @page { size: 80mm auto; margin: 4mm; }
  * { box-sizing: border-box; }
  body {
    width: 72mm;
    margin: 0 auto;
    padding: 8px 4px;
    font-family: "Courier New", ui-monospace, Menlo, monospace;
    font-size: 11px;
    color: #141414;
    background: #fff;
  }
  .c { text-align: center; }
  .r { text-align: right; }
  .bold { font-weight: 700; }
  .logo {
    width: 38px; height: 38px;
    border: 2px solid #141414;
    margin: 0 auto 10px;
    display: grid; place-items: center;
  }
  h1 { font-size: 17px; letter-spacing: 1px; margin: 0 0 6px; font-weight: 800; text-transform: uppercase; }
  .tagline { display: flex; align-items: center; gap: 8px; font-size: 9px; font-weight: 700; letter-spacing: .5px; margin-bottom: 8px; text-transform: uppercase; }
  .tagline span { flex: 1; height: 1px; background: #141414; }
  .addr { font-size: 10px; color: #333; line-height: 1.45; }
  .gstin { font-weight: 700; margin-top: 6px; font-size: 10.5px; }
  .dash { border-top: 1px dashed #999; margin: 10px 0; }
  table { width: 100%; border-collapse: collapse; }
  .meta td { padding: 2px 0; font-size: 10.5px; }
  .meta td:first-child { font-weight: 700; width: 38%; }
  .meta td:nth-child(2) { width: 6%; }
  .meta td:last-child { text-align: right; }
  .items th { font-size: 10px; text-align: left; padding-bottom: 5px; border-bottom: 1.5px solid #141414; }
  .items th.r { text-align: right; }
  .item-row td { padding: 6px 0; border-bottom: 1px dashed #ccc; font-size: 10.5px; vertical-align: top; }
  .item-row:last-child td { border-bottom: none; }
  .totals td { padding: 3px 0; font-size: 11px; }
  .grand { border-top: 2px solid #141414; border-bottom: 2px solid #141414; margin: 6px 0; padding: 6px 0; display: flex; justify-content: space-between; align-items: baseline; font-weight: 800; }
  .grand .lbl { font-size: 13px; }
  .grand .amt { font-size: 17px; }
  .pay-row { display: flex; justify-content: space-between; padding: 4px 0; font-size: 10.5px; }
  .pay-row + .pay-row { border-top: 1px dashed #ccc; }
  .star { display: flex; align-items: center; justify-content: center; gap: 10px; margin: 10px 0; }
  .star span { width: 42px; height: 1px; background: #141414; }
  .ty { font-size: 14px; font-weight: 800; letter-spacing: 1px; }
  .visit { font-family: Georgia, serif; font-style: italic; font-size: 12px; margin-top: 2px; }
</style>
</head>
<body>
  <div class="c">
    <div class="logo">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#141414" stroke-width="2" stroke-linecap="round">
        <path d="M7 4v14M4 4v5h6V4M15 4v14M15 4c4 1 5 5 2 8M4 19c5 3 11 3 16 0" />
      </svg>
    </div>
    <h1>${esc(bill.shop.name)}</h1>
    ${bill.shop.tagline ? `<div class="tagline"><span></span>${esc(bill.shop.tagline)}<span></span></div>` : ""}
    <div class="addr">${addressHtml}${bill.shop.phone ? `<div>Ph: ${esc(bill.shop.phone)}</div>` : ""}</div>
    ${bill.shop.gstin ? `<div class="gstin">GSTIN: ${esc(bill.shop.gstin.toUpperCase())}</div>` : ""}
  </div>

  <div class="dash"></div>
  <table class="meta">
    <tr><td>Bill No.</td><td>:</td><td>${esc(bill.billNo)}</td></tr>
    <tr><td>Date</td><td>:</td><td>${esc(bill.dateStr)}</td></tr>
    <tr><td>Time</td><td>:</td><td>${esc(bill.timeStr)}</td></tr>
    <tr><td>Order Type</td><td>:</td><td>${esc(bill.orderType)}</td></tr>
    <tr><td>Table No.</td><td>:</td><td>${esc(bill.tableNo)}</td></tr>
    <tr><td>Token No.</td><td>:</td><td>${esc(bill.tokenNo)}</td></tr>
  </table>

  <div class="dash"></div>
  <table class="items">
    <thead>
      <tr><th>ITEM</th><th class="r">QTY</th><th class="r">UNIT</th><th class="r">TOTAL</th></tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>

  <div class="dash"></div>
  <table class="totals">
    <tr><td>SUBTOTAL</td><td class="r">${fmtMoney(bill.subtotal)}</td></tr>
    <tr><td>CGST (${halfRate}%)</td><td class="r">${fmtMoney(bill.cgst)}</td></tr>
    <tr><td>SGST (${halfRate}%)</td><td class="r">${fmtMoney(bill.sgst)}</td></tr>
    ${bill.serviceCharge > 0 ? `<tr><td>SERVICE CHG (${bill.serviceChargePct}%)</td><td class="r">${fmtMoney(bill.serviceCharge)}</td></tr>` : ""}
    ${bill.discount && bill.discount.amount > 0 ? `<tr><td>DISCOUNT${bill.discount.type === "percent" ? ` (${bill.discount.value}%)` : ""}</td><td class="r">-${fmtMoney(bill.discount.amount)}</td></tr>` : ""}
  </table>

  <div class="grand"><span class="lbl">GRAND TOTAL</span><span class="amt">${fmtMoney(bill.grandTotal)}</span></div>

  <div class="dash"></div>
  <table class="meta">
    <tr><td>Customer Name</td><td>:</td><td>${esc(bill.customerName)}</td></tr>
  </table>

  <div class="dash"></div>
  <div class="pay-row"><span>Payment Status</span><span class="bold">${bill.paid ? "PAID" : "PENDING"}</span></div>
  <div class="pay-row"><span>Payment Mode</span><span class="bold">${esc(bill.paymentMode)}</span></div>

  <div class="c" style="margin-top:14px">
    <div class="star"><span></span>★<span></span></div>
    <div class="ty">THANK YOU</div>
    <div class="visit">Visit Again!</div>
  </div>
  <script>print();setTimeout(()=>close(),350)</script>
</body>
</html>`);
  w.document.close();
}

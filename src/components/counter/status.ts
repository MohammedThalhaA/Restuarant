// How each table state looks on the counter screen.

import type { CounterTable, CounterView, FloorStatus } from "@/lib/api-types";
import { formatINR } from "@/lib/order";

export const STATUS: Record<FloorStatus, { label: string; short: string; color: string }> = {
  free: { label: "Free", short: "Free", color: "#b9b9b3" },
  seated: { label: "Looking at the menu", short: "Seated", color: "#3d7cc0" },
  ordered: { label: "Order placed", short: "Ordered", color: "#3d7cc0" },
  cooking: { label: "Food cooking", short: "Cooking", color: "#e0a43a" },
  ready: { label: "Food ready", short: "Food ready", color: "#14a3a3" },
  eating: { label: "Eating", short: "Eating", color: "#7fa53a" },
  bill: { label: "Wants the bill", short: "Bill", color: "#f26b3a" },
  cleaning: { label: "Needs cleaning", short: "Cleaning", color: "#7c5ce0" },
};

export const REQUEST_LABEL: Record<string, string> = {
  waiter: "Calling the waiter",
  water: "Wants water",
  plates: "Wants plates",
  cutlery: "Wants cutlery",
  tissues: "Wants tissues",
  chutney: "Wants more chutney",
  clean: "Wants the table wiped",
};
export const requestLabel = (kind: string) => REQUEST_LABEL[kind] ?? `Wants ${kind}`;

export const rupees = (n: number) => formatINR(n, { whole: true });

export function ago(ms: number) {
  const m = Math.floor(Math.max(0, ms) / 60_000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min`;
  if (m < 24 * 60) return `${Math.floor(m / 60)} h ${m % 60} min`;
  const d = Math.floor(m / 1440);
  return `${d} ${d === 1 ? "day" : "days"}`;
}

/** One thing someone at the counter should do now. */
export interface Attention {
  key: string;
  table: number;
  at: number;
  kind: "bill" | "request" | "ready" | "cleaning";
  title: string;
  detail: string;
  /** request time (for request-done) or round id (for picked) */
  ref?: number | string;
}

export function attentionOf(v: CounterView | null, now: number): Attention[] {
  if (!v) return [];
  const out: Attention[] = [];
  for (const t of v.tables) {
    if (t.status === "bill" && t.billRequestedAt) {
      out.push({ key: `bill-${t.table}-${t.billRequestedAt}`, table: t.table, at: t.billRequestedAt, kind: "bill", title: `Table ${t.table} wants the bill`, detail: `${rupees(t.total)} · waiting ${ago(now - t.billRequestedAt)}` });
    }
    for (const r of t.requests) {
      out.push({ key: `req-${t.table}-${r.at}`, table: t.table, at: r.at, kind: "request", title: `Table ${t.table}: ${requestLabel(r.kind).toLowerCase()}`, detail: ago(now - r.at), ref: r.at });
    }
    if (t.readyRounds.length) {
      for (const id of t.readyRounds) {
        out.push({ key: `ready-${id}`, table: t.table, at: t.since, kind: "ready", title: `Table ${t.table} food is ready`, detail: "Waiting at the pass", ref: id });
      }
    }
    if (t.status === "cleaning" && t.paidAt) {
      out.push({ key: `clean-${t.table}-${t.paidAt}`, table: t.table, at: t.paidAt, kind: "cleaning", title: `Table ${t.table} needs cleaning`, detail: `Paid ${ago(now - t.paidAt)} ago` });
    }
  }
  return out.sort((a, b) => a.at - b.at);
}

/** Text on a table's floating label. */
export function tagText(t: CounterTable, seats: number | undefined, now: number) {
  const req = t.requests.at(-1);
  if (req) return { title: requestLabel(req.kind), detail: `${ago(now - req.at)} · ${STATUS[t.status].short}` };
  switch (t.status) {
    case "free":
      return { title: "Free", detail: seats ? `Seats ${seats}` : "Ready for guests" };
    case "seated":
      return { title: "Looking at the menu", detail: "Just sat down" };
    case "ordered":
      return { title: "Order placed", detail: `${t.items} items · ${ago(now - t.since)}` };
    case "cooking":
      return { title: "Food cooking", detail: `${t.items} items · ${rupees(t.total)}` };
    case "ready":
      return { title: "Food ready", detail: "Pick up from the pass" };
    case "eating":
      return { title: "Eating", detail: `${t.rounds} ${t.rounds === 1 ? "order" : "orders"} · ${rupees(t.total)}` };
    case "bill":
      return { title: "Wants the bill", detail: `${rupees(t.total)} · ${ago(now - t.since)}` };
    case "cleaning":
      return { title: "Needs cleaning", detail: `Paid ${ago(now - t.since)} ago` };
  }
}

export const hourLabel = (h: number) => `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`;

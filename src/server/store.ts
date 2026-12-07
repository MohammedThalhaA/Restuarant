// Server-side state for tables, orders, the kitchen, bills and menu availability.
// Server-only: uses the file system. Import it only from route handlers / server code.
//
// Storage: kept in memory and saved to web/.data/state.json so a restart keeps everything.
// Swap this file for a real database (SQLite/Postgres) later — the API stays the same.
//
// Order flow (driven by the kitchen screen):
//   placed ──Start cooking──▶ cooking ──tick each dish / Mark all ready──▶ ready ──Picked up──▶ served

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type { ItemStatus } from "@/lib/order";
import type { CounterOrder, CounterTable, CounterView, FloorStatus, KitchenTicket, KitchenView, LiveRound, PayMethod, TableView } from "@/lib/api-types";
import { FLOOR_TABLES } from "@/lib/floor";
import { findDish, isOrderable, menuDishes, seedMenu, stationFor, type StoredCategory } from "./menu";

const MIN = 60_000;
/** Until the kitchen starts an order, customers see this much waiting time added to the dish's prep time. */
const EXPECTED_ACCEPT_MS = 1 * MIN;
/** Rough time from "ready" to "on the table", used only for the customer's estimate. */
const EXPECTED_SERVE_MS = 1 * MIN;

interface StoredItem {
  id: string;
  menuId: string;
  qty: number;
  price: number;
  prep: number;
  /** when the cook ticked this dish as done */
  doneAt?: number | null;
}

interface StoredRound {
  id: string;
  placedAt: number;
  by?: string;
  note?: string;
  /** kitchen pressed "Start cooking" */
  acceptedAt?: number | null;
  /** every dish done */
  readyAt?: number | null;
  /** waiter picked it up from the pass */
  pickedAt?: number | null;
  items: StoredItem[];
}

interface StoredTable {
  sessionId: string;
  openedAt: number;
  rounds: StoredRound[];
  billRequestedAt: number | null;
  paidAt: number | null;
  payment: { method: PayMethod; amount: number; mode: "test" } | null;
  rating: { stars: number; comment: string } | null;
  /** doneAt: the counter / waiter handled it */
  requests: { kind: string; at: number; doneAt?: number | null }[];
}

/** A table the restaurant has, with the secret code printed in its QR. */
export interface TableConfig {
  table: number;
  seats: number;
  code: string;
  codeAt: number;
  printedAt: number | null;
  /** QR scans today */
  scans: { day: string; count: number };
}

interface State {
  tables: Record<string, StoredTable>;
  history: (StoredTable & { table: number; cleanedAt?: number })[];
  soldOut: string[];
  tableConfig: TableConfig[];
  /** address printed in every QR; null = whatever address the counter is opened on */
  settings: { baseUrl: string | null };
  /** the live menu (edited on the counter's Menu page) */
  menu: StoredCategory[];
}

/* ------------------------------------------------------------------ */
/* Persistence                                                         */
/* ------------------------------------------------------------------ */

const FILE = path.join(process.cwd(), ".data", "state.json");
const g = globalThis as unknown as { __abcState?: State; __abcSaveTimer?: NodeJS.Timeout; __abcSeen?: Map<number, number> };

export function state(): State {
  if (!g.__abcState) {
    let loaded: Partial<State> = {};
    try {
      loaded = JSON.parse(readFileSync(FILE, "utf8")) as Partial<State>;
    } catch {
      /* first run */
    }
    g.__abcState = {
      tables: loaded.tables ?? {},
      history: loaded.history ?? [],
      soldOut: loaded.soldOut ?? [],
      // first run: the tables on the floor picture, each with a fresh secret code
      tableConfig: loaded.tableConfig ?? FLOOR_TABLES.map((f) => newTableConfig(f.table, f.seats)),
      settings: loaded.settings ?? { baseUrl: null },
      // first run: copy the starting menu from src/lib/menu.ts
      menu: loaded.menu ?? seedMenu(),
    };
    // keep new secret codes (and the copied menu) on disk straight away, so a restart can't change them
    if (!loaded.tableConfig || !loaded.menu) save();
  }
  return g.__abcState;
}

const CODE_CHARS = "abcdefghjkmnpqrstuvwxyz23456789"; // no 0/o, 1/l/i look-alikes
export function newCode() {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => CODE_CHARS[b % CODE_CHARS.length]).join("");
}

export function newTableConfig(table: number, seats: number): TableConfig {
  return { table, seats, code: newCode(), codeAt: Date.now(), printedAt: null, scans: { day: "", count: 0 } };
}

export const tableConfigs = () => [...state().tableConfig].sort((a, b) => a.table - b.table);

export function save() {
  clearTimeout(g.__abcSaveTimer);
  g.__abcSaveTimer = setTimeout(() => {
    try {
      mkdirSync(path.dirname(FILE), { recursive: true });
      writeFileSync(FILE, JSON.stringify(state()));
    } catch (e) {
      console.error("Could not save state", e);
    }
  }, 300);
}

/* ------------------------------------------------------------------ */
/* Tables (customer side)                                              */
/* ------------------------------------------------------------------ */

function freshTable(): StoredTable {
  return {
    sessionId: randomUUID(), openedAt: Date.now(), rounds: [],
    billRequestedAt: null, paidAt: null, payment: null, rating: null, requests: [],
  };
}

/** A customer phone has this table's page open (kept in memory only). */
const seen = () => (g.__abcSeen ??= new Map());
export function touchTable(table: number) {
  seen().set(table, Date.now());
}

export function getTable(table: number): StoredTable {
  const s = state();
  return (s.tables[table] ??= freshTable());
}

/** After payment the next order starts a new session (the old one goes to history). */
function openTableForOrder(table: number): StoredTable {
  const s = state();
  const t = getTable(table);
  if (t.paidAt) {
    s.history.push({ ...t, table });
    s.tables[table] = freshTable();
  }
  return s.tables[table];
}

function itemStatus(r: StoredRound, it: StoredItem): ItemStatus {
  if (r.pickedAt) return "served";
  if (it.doneAt) return "ready";
  if (r.acceptedAt) return "cooking";
  return "queued";
}

export function viewTable(table: number, now = Date.now()): TableView {
  const t = getTable(table);
  const rounds: LiveRound[] = t.rounds.map((r) => {
    // real times where the kitchen has acted, estimates where it hasn't yet
    const cookAt = r.acceptedAt ?? r.placedAt + EXPECTED_ACCEPT_MS;
    return {
      id: r.id,
      placedAt: r.placedAt,
      by: r.by,
      items: r.items.flatMap((it) => {
        const m = findDish(it.menuId);
        if (!m) return [];
        const readyAt = it.doneAt ?? cookAt + it.prep * MIN;
        const servedAt = r.pickedAt ?? readyAt + EXPECTED_SERVE_MS;
        return [{
          id: it.id, menuId: it.menuId, roundId: r.id, name: m.name, note: m.note, image: m.image, tint: m.tint,
          qty: it.qty, price: it.price, isVeg: m.isVeg, spice: m.spice,
          status: itemStatus(r, it), cookAt, readyAt, servedAt,
        }];
      }),
    };
  });
  const waiterCalls = t.requests.filter((r) => r.kind === "waiter");
  return {
    now, table, sessionId: t.sessionId, rounds,
    billRequestedAt: t.billRequestedAt, paidAt: t.paidAt, payment: t.payment, rating: t.rating,
    lastWaiterCallAt: waiterCalls.at(-1)?.at ?? null,
  };
}

export function placeOrder(table: number, lines: Record<string, number>, by?: string, note?: string) {
  const soldOut = new Set(state().soldOut);
  const items: StoredItem[] = [];
  for (const [menuId, raw] of Object.entries(lines)) {
    const m = findDish(menuId);
    const qty = Math.floor(Number(raw));
    if (!m || !Number.isFinite(qty) || qty < 1 || qty > 50) continue;
    if (!isOrderable(menuId)) throw new Error(`Sorry — ${m.name} is no longer on the menu. Remove it from your cart.`);
    if (soldOut.has(menuId)) throw new Error(`Sorry — ${m.name} just sold out. Remove it from your cart.`);
    items.push({ id: randomUUID(), menuId, qty, price: m.price, prep: m.prep, doneAt: null });
  }
  if (items.length === 0) throw new Error("Your cart is empty");
  const t = openTableForOrder(table);
  if (t.billRequestedAt) t.billRequestedAt = null; // ordering more re-opens the bill
  t.rounds.push({
    id: randomUUID(), placedAt: Date.now(), by: by?.slice(0, 30), note: note?.trim().slice(0, 200) || undefined,
    acceptedAt: null, readyAt: null, pickedAt: null, items,
  });
  save();
}

export function addRequest(table: number, kind: string) {
  getTable(table).requests.push({ kind: kind.slice(0, 30), at: Date.now() });
  save();
}

export function requestBill(table: number) {
  const t = getTable(table);
  if (t.rounds.length === 0) throw new Error("Nothing to bill yet");
  t.billRequestedAt ??= Date.now();
  save();
}

export function totalOf(table: number) {
  const t = getTable(table);
  const subtotal = t.rounds.reduce((s, r) => s + r.items.reduce((a, i) => a + i.price * i.qty, 0), 0);
  return Math.round(subtotal * 1.05 * 100) / 100;
}

/** TEST MODE ONLY — no real money moves. A real gateway (Razorpay/UPI) replaces this later. */
export function pay(table: number, method: PayMethod) {
  const t = getTable(table);
  if (t.rounds.length === 0) throw new Error("Nothing to pay");
  if (t.paidAt) return;
  t.billRequestedAt ??= Date.now();
  t.paidAt = Date.now();
  t.payment = { method, amount: totalOf(table), mode: "test" };
  save();
}

export function rate(table: number, stars: number, comment: string) {
  const t = getTable(table);
  t.rating = { stars: Math.min(5, Math.max(1, Math.round(stars))), comment: comment.slice(0, 500) };
  save();
}

/* ------------------------------------------------------------------ */
/* Menu availability                                                   */
/* ------------------------------------------------------------------ */

export const soldOutList = () => [...state().soldOut];

export function setAvailable(menuId: string, available: boolean) {
  if (!menuDishes().some((d) => d.id === menuId)) throw new Error("Unknown dish");
  const s = state();
  s.soldOut = available ? s.soldOut.filter((id) => id !== menuId) : [...new Set([...s.soldOut, menuId])];
  save();
}

/* ------------------------------------------------------------------ */
/* Kitchen                                                             */
/* ------------------------------------------------------------------ */

function findRound(roundId: string) {
  for (const [table, t] of Object.entries(state().tables)) {
    const index = t.rounds.findIndex((r) => r.id === roundId);
    if (index >= 0) return { table: Number(table), t, r: t.rounds[index], index };
  }
  throw new Error("That order is gone");
}

export function kitchenAction(action: string, roundId: string, itemId?: string) {
  const { r } = findRound(roundId);
  const now = Date.now();
  switch (action) {
    case "start":
      r.acceptedAt ??= now;
      break;
    case "toggle-item": {
      const it = r.items.find((i) => i.id === itemId);
      if (!it) throw new Error("Unknown dish");
      r.acceptedAt ??= now;
      it.doneAt = it.doneAt ? null : now;
      r.readyAt = r.items.every((i) => i.doneAt) ? now : null;
      break;
    }
    case "all-ready":
      r.acceptedAt ??= now;
      for (const i of r.items) i.doneAt ??= now;
      r.readyAt = now;
      break;
    case "picked":
      if (!r.readyAt) throw new Error("Mark the order ready first");
      r.pickedAt = now;
      break;
    case "back-to-cooking":
      r.pickedAt = null;
      r.readyAt = null;
      for (const i of r.items) i.doneAt = null;
      break;
    default:
      throw new Error("Unknown action");
  }
  save();
}

const startOfToday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

export function viewKitchen(now = Date.now()): KitchenView {
  const tickets: KitchenTicket[] = [];
  let servedToday = 0;
  const cookTimes: number[] = [];
  const today = startOfToday();
  const allRounds = [
    // a paid table has nothing left to cook, so its unpicked rounds don't show as tickets
    ...Object.entries(state().tables).flatMap(([table, t]) => t.rounds.map((r, i) => (t.paidAt ? { table: Number(table), r, i, past: true } : { table: Number(table), r, i }))),
    ...state().history.flatMap((h) => h.rounds.map((r, i) => ({ table: h.table, r, i, past: true }))),
  ];

  for (const { table, r, i, ...rest } of allRounds) {
    if (r.pickedAt) {
      if (r.pickedAt >= today) servedToday += 1;
      if (r.pickedAt >= today && r.acceptedAt && r.readyAt) cookTimes.push(r.readyAt - r.acceptedAt);
      continue;
    }
    if ("past" in rest) continue;
    const target = Math.max(...r.items.map((it) => it.prep)) * MIN;
    tickets.push({
      id: r.id,
      table,
      code: r.id.slice(0, 4).toUpperCase(),
      round: i + 1,
      placedAt: r.placedAt,
      acceptedAt: r.acceptedAt ?? null,
      readyAt: r.readyAt ?? null,
      note: r.note ?? null,
      by: r.by ?? null,
      targetMs: target,
      status: r.readyAt ? "ready" : r.acceptedAt ? "cooking" : "new",
      items: r.items.flatMap((it) => {
        const m = findDish(it.menuId);
        return m ? [{ id: it.id, menuId: it.menuId, name: m.name, qty: it.qty, isVeg: m.isVeg, station: stationFor(m.categoryId), doneAt: it.doneAt ?? null }] : [];
      }),
    });
  }
  tickets.sort((a, b) => a.placedAt - b.placedAt);

  return {
    now,
    tickets,
    servedToday,
    avgCookMs: cookTimes.length ? cookTimes.reduce((a, b) => a + b, 0) / cookTimes.length : null,
    soldOut: soldOutList(),
    menu: menuDishes().map((m) => ({ id: m.id, name: m.name, station: stationFor(m.categoryId) })),
  };
}

/* ------------------------------------------------------------------ */
/* Counter (cashier)                                                   */
/* ------------------------------------------------------------------ */

const SEEN_MS = 90_000;

function roundStatus(r: StoredRound): CounterOrder["status"] {
  if (r.pickedAt) return "served";
  if (r.readyAt) return "ready";
  if (r.acceptedAt) return "cooking";
  return "new";
}

function counterTable(table: number, t: StoredTable | undefined, now: number): CounterTable {
  const lines = new Map<string, { name: string; qty: number; price: number }>();
  let subtotal = 0;
  let items = 0;
  for (const r of t?.rounds ?? []) {
    for (const it of r.items) {
      const m = findDish(it.menuId);
      const name = m?.name ?? "Dish";
      const key = `${it.menuId}@${it.price}`;
      const line = lines.get(key) ?? { name, qty: 0, price: it.price };
      line.qty += it.qty;
      lines.set(key, line);
      subtotal += it.price * it.qty;
      items += it.qty;
    }
  }
  const gst = Math.round(subtotal * 0.05 * 100) / 100;
  const rounds = t?.rounds ?? [];
  const lastSeen = seen().get(table) ?? 0;
  const readyRounds = rounds.filter((r) => r.readyAt && !r.pickedAt).map((r) => r.id);

  let status: FloorStatus = "free";
  let since = t?.openedAt ?? now;
  if (t && rounds.length) {
    const last = rounds.at(-1)!;
    if (t.paidAt) [status, since] = ["cleaning", t.paidAt];
    else if (t.billRequestedAt) [status, since] = ["bill", t.billRequestedAt];
    else if (readyRounds.length) [status, since] = ["ready", Math.min(...rounds.filter((r) => readyRounds.includes(r.id)).map((r) => r.readyAt!))];
    else if (rounds.some((r) => r.acceptedAt && !r.readyAt)) [status, since] = ["cooking", Math.min(...rounds.filter((r) => r.acceptedAt && !r.readyAt).map((r) => r.acceptedAt!))];
    else if (rounds.some((r) => !r.acceptedAt)) [status, since] = ["ordered", Math.min(...rounds.filter((r) => !r.acceptedAt).map((r) => r.placedAt))];
    else [status, since] = ["eating", last.pickedAt ?? last.placedAt];
  } else if (now - lastSeen < SEEN_MS) {
    [status, since] = ["seated", t?.openedAt ?? lastSeen];
  }

  return {
    table,
    status,
    since,
    rounds: rounds.length,
    items,
    subtotal,
    gst,
    total: Math.round((subtotal + gst) * 100) / 100,
    lines: [...lines.values()],
    billRequestedAt: t?.billRequestedAt ?? null,
    paidAt: t?.paidAt ?? null,
    payment: t?.payment ?? null,
    requests: (t?.requests ?? []).filter((r) => !r.doneAt && !t?.paidAt).map(({ kind, at }) => ({ kind, at })),
    readyRounds,
  };
}

export function viewCounter(now = Date.now()): CounterView {
  const s = state();
  const numbers = new Set<number>(s.tableConfig.map((c) => c.table));
  for (const [n, t] of Object.entries(s.tables)) if (t.rounds.length) numbers.add(Number(n));
  for (const n of seen().keys()) numbers.add(n);
  const tables = [...numbers].sort((a, b) => a - b).map((n) => counterTable(n, s.tables[n], now));

  const today = startOfToday();
  const sessions = [...Object.entries(s.tables).map(([n, t]) => ({ ...t, table: Number(n) })), ...s.history];
  const paidToday = sessions.filter((t) => t.paidAt && t.paidAt >= today && t.payment);
  const sales = paidToday.reduce((sum, t) => sum + (t.payment?.amount ?? 0), 0);
  const roundsToday = sessions.flatMap((t) => t.rounds.filter((r) => r.placedAt >= today).map((r) => ({ table: t.table, r })));

  const hourStart = new Date(now);
  hourStart.setMinutes(0, 0, 0);
  const hourly = Array.from({ length: 6 }, (_, i) => {
    const from = hourStart.getTime() - (5 - i) * 3_600_000;
    return {
      hour: new Date(from).getHours(),
      sales: paidToday.filter((t) => t.paidAt! >= from && t.paidAt! < from + 3_600_000).reduce((sum, t) => sum + (t.payment?.amount ?? 0), 0),
    };
  });

  const recent: CounterOrder[] = roundsToday
    .sort((a, b) => b.r.placedAt - a.r.placedAt)
    .slice(0, 8)
    .flatMap(({ table, r }) => {
      const first = findDish(r.items[0]?.menuId ?? "");
      if (!first) return [];
      return [{
        roundId: r.id, table, placedAt: r.placedAt, name: first.name, qty: r.items[0].qty,
        more: r.items.length - 1, image: first.image, status: roundStatus(r),
      }];
    });

  const open = Object.values(s.tables).filter((t) => !t.paidAt).flatMap((t) => t.rounds.filter((r) => !r.pickedAt));
  const last = paidToday.sort((a, b) => b.paidAt! - a.paidAt!)[0];

  return {
    now,
    tables,
    recent,
    kitchen: {
      new: open.filter((r) => !r.acceptedAt).length,
      cooking: open.filter((r) => r.acceptedAt && !r.readyAt).length,
      ready: open.filter((r) => r.readyAt).length,
    },
    today: {
      lastPayment: last?.payment ? { table: last.table, method: last.payment.method, amount: last.payment.amount, at: last.paidAt! } : null,
      sales: Math.round(sales * 100) / 100,
      orders: roundsToday.length,
      tablesServed: paidToday.length,
      avgBill: paidToday.length ? Math.round(sales / paidToday.length) : null,
      hourly,
    },
  };
}

/** Cashier actions. Payments are TEST MODE ONLY. */
export function counterAction(action: string, input: { table?: number; method?: PayMethod; at?: number; roundId?: string }) {
  const s = state();
  const table = input.table ?? 0;
  switch (action) {
    case "pay":
      if (!input.method) throw new Error("Choose how they paid");
      pay(table, input.method);
      return;
    case "cleaned": {
      const t = s.tables[table];
      if (!t?.paidAt) throw new Error("Collect the payment first");
      // close the session so the next guests start with an empty table
      s.history.push({ ...t, table, cleanedAt: Date.now() });
      s.tables[table] = freshTable();
      break;
    }
    case "request-done": {
      const r = s.tables[table]?.requests.find((q) => q.at === input.at && !q.doneAt);
      if (!r) throw new Error("Already handled");
      r.doneAt = Date.now();
      break;
    }
    case "all-requests-done":
      for (const r of s.tables[table]?.requests ?? []) r.doneAt ??= Date.now();
      break;
    case "picked":
      if (!input.roundId) throw new Error("Missing order");
      kitchenAction("picked", input.roundId);
      return;
    default:
      throw new Error("Unknown action");
  }
  save();
}

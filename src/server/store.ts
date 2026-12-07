// Tables, orders, the kitchen, bills and the counter. Server-only.
//
// Storage: Postgres (see db.ts). Route handlers run inside withStore(), which loads the data,
// lets these plain functions read and change it through state(), and saves what changed.
//
// Order flow (driven by the kitchen screen):
//   placed ──Start cooking──▶ cooking ──tick each dish / Mark all ready──▶ ready ──Picked up──▶ served

import { randomUUID } from "node:crypto";
import type { ItemStatus } from "@/lib/order";
import type { CounterOrder, CounterTable, CounterView, FloorStatus, KitchenTicket, KitchenView, LiveRound, PayMethod, TableView, TakeawayOrder, TakeawayView } from "@/lib/api-types";
import { DEFAULT_ROOMS, autoPlace, type FloorRoom } from "@/lib/layout";
import { resolveReceiptSettings, type ShopReceiptSettings } from "@/lib/restaurant";
import { startOfDay, startOfHour } from "./clock";
import { newCode, state } from "./db";
import { findDish, guestMenu, isOrderable, menuDishes, stationFor } from "./menu";
import type { StoredItem, StoredRound, StoredTable, StoredTakeaway, TableConfig } from "./types";

export { newCode, state };
export type { TableConfig };

const MIN = 60_000;
/** Until the kitchen starts an order, customers see this much waiting time added to the dish's prep time. */
const EXPECTED_ACCEPT_MS = 1 * MIN;
/** Rough time from "ready" to "on the table", used only for the customer's estimate. */
const EXPECTED_SERVE_MS = 1 * MIN;
/** Delay after "Picked up" before the customer tracking page shows "Served". */
const SERVE_DELAY_MS = 10_000;

export function newTableConfig(table: number, seats: number): TableConfig {
  return { table, seats, code: newCode(), codeAt: Date.now(), printedAt: null, scans: { day: "", count: 0 }, room: DEFAULT_ROOMS[0].id, x: null, z: null, turn: 0 };
}

export const tableConfigs = () => [...state().tableConfig].sort((a, b) => a.table - b.table);

/** The rooms of the floor plan (a new restaurant has one: "Main dining"). */
export const floorRooms = (): FloorRoom[] => state().settings.rooms ?? DEFAULT_ROOMS;

/** Every table with its spot on the floor plan; tables that were never placed get a free spot. */
export function placedTables() {
  const rooms = floorRooms();
  const ids = new Set(rooms.map((r) => r.id));
  return autoPlace(tableConfigs().map((c) => ({ ...c, room: ids.has(c.room) ? c.room : rooms[0].id })));
}

/** Changes are written to the database when the request finishes (see withStore in db.ts). */
export function save() {}

/* ------------------------------------------------------------------ */
/* Tables (customer side)                                              */
/* ------------------------------------------------------------------ */

function freshTable(): StoredTable {
  return {
    sessionId: randomUUID(), openedAt: Date.now(), rounds: [],
    billRequestedAt: null, paidAt: null, payment: null, rating: null, requests: [],
  };
}

/** A customer phone has this table's page open. */
export function touchTable(table: number) {
  state().seen[table] = Date.now();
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

function itemStatus(r: StoredRound, it: StoredItem, now: number): ItemStatus {
  if (r.pickedAt && now - r.pickedAt >= SERVE_DELAY_MS) return "served";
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
        const servedAt = r.pickedAt ? r.pickedAt + SERVE_DELAY_MS : readyAt + EXPECTED_SERVE_MS;
        return [{
          id: it.id, menuId: it.menuId, roundId: r.id, name: m.name, note: m.note, image: m.image, tint: m.tint,
          qty: it.qty, price: it.price, isVeg: m.isVeg, spice: m.spice,
          status: itemStatus(r, it, now), cookAt, readyAt, servedAt,
        }];
      }),
    };
  });
  const waiterCalls = t.requests.filter((r) => r.kind === "waiter");
  const customerName = t.rounds.find((r) => r.by?.trim())?.by?.trim() || "Dine In Guest";
  return {
    now, table, sessionId: t.sessionId, rounds,
    billRequestedAt: t.billRequestedAt, paidAt: t.paidAt, payment: t.payment, rating: t.rating,
    lastWaiterCallAt: waiterCalls.at(-1)?.at ?? null,
    shop: resolveReceiptSettings(state().settings.receipt),
    customerName,
  };
}

/** The dishes of a cart, checked against the live menu (prices come from the menu, not the phone). */
function cartItems(lines: Record<string, number>): StoredItem[] {
  const soldOut = new Set(state().soldOut);
  const items: StoredItem[] = [];
  for (const [menuId, raw] of Object.entries(lines ?? {})) {
    const m = findDish(menuId);
    const qty = Math.floor(Number(raw));
    if (!m || !Number.isFinite(qty) || qty < 1 || qty > 50) continue;
    if (!isOrderable(menuId)) throw new Error(`Sorry — ${m.name} is no longer on the menu. Remove it from your cart.`);
    if (soldOut.has(menuId)) throw new Error(`Sorry — ${m.name} just sold out. Remove it from your cart.`);
    items.push({ id: randomUUID(), menuId, qty, price: m.price, prep: m.prep, doneAt: null });
  }
  if (items.length === 0) throw new Error("Your cart is empty");
  return items;
}

export function placeOrder(table: number, lines: Record<string, number>, by?: string, note?: string) {
  const items = cartItems(lines);
  const t = openTableForOrder(table);
  if (t.billRequestedAt) t.billRequestedAt = null; // ordering more re-opens the bill
  t.rounds.push({
    id: randomUUID(), placedAt: Date.now(), by: by?.slice(0, 30), note: note?.trim().slice(0, 200) || undefined,
    acceptedAt: null, readyAt: null, pickedAt: null, items,
  });
  save();
}

export function addRequest(table: number, kind: string) {
  getTable(table).requests.push({ id: randomUUID(), kind: kind.slice(0, 30), at: Date.now() });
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

function findRound(roundId: string): { r: StoredRound; takeaway?: StoredTakeaway } {
  for (const t of Object.values(state().tables)) {
    const r = t.rounds.find((x) => x.id === roundId);
    if (r) return { r };
  }
  for (const o of state().takeaway) {
    const r = o.rounds.find((x) => x.id === roundId);
    if (r) return { r, takeaway: o };
  }
  throw new Error("That order is gone");
}

export function kitchenAction(action: string, roundId: string, itemId?: string) {
  const { r, takeaway } = findRound(roundId);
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
      // a takeaway order is done once the customer has it
      if (takeaway) takeaway.closedAt = now;
      break;
    case "back-to-cooking":
      if (takeaway) takeaway.closedAt = null;
      r.pickedAt = null;
      r.readyAt = null;
      for (const i of r.items) i.doneAt = null;
      break;
    default:
      throw new Error("Unknown action");
  }
  save();
}

const startOfToday = () => startOfDay();

export function viewKitchen(now = Date.now()): KitchenView {
  const tickets: KitchenTicket[] = [];
  let servedToday = 0;
  const cookTimes: number[] = [];
  const today = startOfToday();
  const allRounds: { table: number; r: StoredRound; i: number; past: boolean; takeaway: number | null }[] = [
    // a paid table has nothing left to cook, so its unpicked rounds don't show as tickets
    ...Object.entries(state().tables).flatMap(([table, t]) => t.rounds.map((r, i) => ({ table: Number(table), r, i, past: Boolean(t.paidAt), takeaway: null }))),
    ...state().history.flatMap((h) => h.rounds.map((r, i) => ({ table: h.table, r, i, past: true, takeaway: null }))),
    // takeaway is paid first, so it stays a ticket until it's handed over
    ...state().takeaway.flatMap((o) => o.rounds.map((r, i) => ({ table: 0, r, i, past: o.closedAt !== null, takeaway: o.token }))),
  ];

  for (const { table, r, i, past, takeaway } of allRounds) {
    if (r.pickedAt) {
      if (r.pickedAt >= today) servedToday += 1;
      if (r.pickedAt >= today && r.acceptedAt && r.readyAt) cookTimes.push(r.readyAt - r.acceptedAt);
      continue;
    }
    if (past) continue;
    const target = Math.max(...r.items.map((it) => it.prep)) * MIN;
    tickets.push({
      id: r.id,
      table,
      takeaway,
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

function counterTable(table: number, t: StoredTable | undefined, now: number, place: CounterTable["place"], seats: number | null): CounterTable {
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
  const lastSeen = state().seen[table] ?? 0;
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
    sessionId: t?.sessionId ?? "",
    customerName: rounds.find((r) => r.by?.trim())?.by?.trim() || "Dine In Guest",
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
    seats,
    place,
    dishes: rounds.flatMap((r, i) => r.items.flatMap((it) => {
      const m = findDish(it.menuId);
      return m ? [{ id: it.id, name: m.name, image: m.image, qty: it.qty, price: it.price, round: i + 1, status: it.doneAt && !r.pickedAt ? "ready" as const : roundStatus(r) }] : [];
    })),
    notes: rounds.flatMap((r) => (r.note?.trim() ? [r.note.trim()] : [])),
    timeline: {
      ordered: rounds[0]?.placedAt ?? null,
      cooking: rounds.map((r) => r.acceptedAt ?? null).find((x) => x) ?? null,
      ready: rounds.length && rounds.every((r) => r.readyAt) ? Math.max(...rounds.map((r) => r.readyAt!)) : null,
      served: rounds.length && rounds.every((r) => r.pickedAt) ? Math.max(...rounds.map((r) => r.pickedAt!)) : null,
    },
  };
}

export function viewCounter(now = Date.now()): CounterView {
  const s = state();
  const numbers = new Set<number>(s.tableConfig.map((c) => c.table));
  for (const [n, t] of Object.entries(s.tables)) if (t.rounds.length) numbers.add(Number(n));
  for (const n of Object.keys(s.seen)) numbers.add(Number(n));
  const placed = new Map(placedTables().map((c) => [c.table, c]));
  const tables = [...numbers].sort((a, b) => a - b).map((n) => {
    const c = placed.get(n);
    return counterTable(n, s.tables[n], now, c ? { room: c.room, x: c.x, z: c.z, turn: c.turn } : null, c?.seats ?? null);
  });

  const today = startOfToday();
  const sessions = [...Object.entries(s.tables).map(([n, t]) => ({ ...t, table: Number(n) })), ...s.history];
  const paidToday = sessions.filter((t) => t.paidAt && t.paidAt >= today && t.payment);
  // takeaway (table 0) counts in sales and orders, not in tables served
  const takeawayToday = s.takeaway.filter((o) => o.paidAt && o.paidAt >= today && o.payment).map((o) => ({ ...o, table: 0 }));
  const paidAll = [...paidToday, ...takeawayToday];
  const sales = paidAll.reduce((sum, t) => sum + (t.payment?.amount ?? 0), 0);
  const roundsToday = [...sessions, ...takeawayToday].flatMap((t) => t.rounds.filter((r) => r.placedAt >= today).map((r) => ({ table: t.table, r })));

  const hourStart = startOfHour(now);
  const hourly = Array.from({ length: 6 }, (_, i) => {
    const from = hourStart - (5 - i) * 3_600_000;
    return {
      hour: Math.round((from - startOfDay(from)) / 3_600_000),
      sales: paidAll.filter((t) => t.paidAt! >= from && t.paidAt! < from + 3_600_000).reduce((sum, t) => sum + (t.payment?.amount ?? 0), 0),
    };
  });

  const recent: CounterOrder[] = roundsToday
    .filter(({ table }) => table > 0)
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

  const open = [...Object.values(s.tables).filter((t) => !t.paidAt), ...s.takeaway.filter((o) => o.closedAt === null)].flatMap((t) => t.rounds.filter((r) => !r.pickedAt));
  const cookTimes = roundsToday.flatMap(({ r }) => (r.acceptedAt && r.readyAt ? [r.readyAt - r.acceptedAt] : []));
  const last = paidToday.sort((a, b) => b.paidAt! - a.paidAt!)[0];

  return {
    now,
    shop: resolveReceiptSettings(s.settings.receipt),
    rooms: floorRooms(),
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
      avgBill: paidAll.length ? Math.round(sales / paidAll.length) : null,
      avgCookMs: cookTimes.length ? cookTimes.reduce((a, b) => a + b, 0) / cookTimes.length : null,
      hourly,
    },
    takeaway: s.takeaway.filter((o) => o.closedAt === null).sort((a, b) => a.openedAt - b.openedAt).map(takeawayOrder),
  };
}

/** Cashier actions. Payments are TEST MODE ONLY. */
export function counterAction(action: string, input: { table?: number; method?: PayMethod; at?: number; roundId?: string; receipt?: Partial<ShopReceiptSettings> }) {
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
      delete s.seen[table];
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
    case "save-receipt": {
      const r = input.receipt ?? {};
      s.settings.receipt = {
        name: String(r.name ?? "").trim().slice(0, 60),
        tagline: String(r.tagline ?? "").trim().slice(0, 80),
        address: String(r.address ?? "").trim().slice(0, 160),
        phone: String(r.phone ?? "").trim().slice(0, 30),
        gstin: String(r.gstin ?? "").trim().slice(0, 30),
        billPrefix: String(r.billPrefix ?? "").trim().toUpperCase().slice(0, 10),
      };
      break;
    }
    default:
      throw new Error("Unknown action");
  }
  save();
}

/* ------------------------------------------------------------------ */
/* Takeaway (billed at the counter)                                    */
/* ------------------------------------------------------------------ */

function takeawayOrder(o: StoredTakeaway): TakeawayOrder {
  const r = o.rounds[0];
  const lines = new Map<string, { name: string; qty: number; price: number }>();
  let subtotal = 0;
  let items = 0;
  for (const it of r?.items ?? []) {
    const key = `${it.menuId}@${it.price}`;
    const line = lines.get(key) ?? { name: findDish(it.menuId)?.name ?? "Dish", qty: 0, price: it.price };
    line.qty += it.qty;
    lines.set(key, line);
    subtotal += it.price * it.qty;
    items += it.qty;
  }
  const gst = Math.round(subtotal * 0.05 * 100) / 100;
  return {
    id: o.sessionId,
    token: o.token,
    roundId: r?.id ?? "",
    name: r?.by ?? null,
    phone: o.phone,
    note: r?.note ?? null,
    placedAt: r?.placedAt ?? o.openedAt,
    status: r ? roundStatus(r) : "served",
    acceptedAt: r?.acceptedAt ?? null,
    readyAt: r?.readyAt ?? null,
    handedAt: r?.pickedAt ?? null,
    lines: [...lines.values()],
    items,
    subtotal,
    gst,
    total: Math.round((subtotal + gst) * 100) / 100,
    paidAt: o.paidAt ?? o.openedAt,
    payment: o.payment ?? { method: "cash", amount: 0, mode: "test" },
  };
}

/** Takeaway token numbers start at 1 each day (restaurant time). */
function nextToken(now = Date.now()) {
  const today = startOfToday();
  return Math.max(0, ...state().takeaway.filter((o) => o.openedAt >= today && o.openedAt <= now).map((o) => o.token)) + 1;
}

/**
 * Bills a takeaway order at the counter: the customer pays first (TEST MODE — no real money moves),
 * then it goes to the kitchen as "Takeaway #token".
 */
export function placeTakeaway(input: { lines: Record<string, number>; method: PayMethod; name?: string; phone?: string; note?: string }): TakeawayOrder {
  const items = cartItems(input.lines);
  const phone = String(input.phone ?? "").replace(/[^0-9+ ]/g, "").trim();
  if (phone && !/^[0-9+ ]{6,16}$/.test(phone)) throw new Error("That phone number doesn't look right");
  const now = Date.now();
  const token = nextToken(now);
  if (token > 9999) throw new Error("Too many takeaway orders today");
  const subtotal = items.reduce((a, i) => a + i.price * i.qty, 0);
  const amount = Math.round(subtotal * 1.05 * 100) / 100;
  const o: StoredTakeaway = {
    sessionId: randomUUID(),
    openedAt: now,
    rounds: [{
      id: randomUUID(), placedAt: now, by: String(input.name ?? "").trim().slice(0, 30) || undefined, note: String(input.note ?? "").trim().slice(0, 200) || undefined,
      acceptedAt: null, readyAt: null, pickedAt: null, items,
    }],
    billRequestedAt: now,
    paidAt: now,
    payment: { method: input.method, amount, mode: "test" },
    rating: null,
    requests: [],
    token,
    phone: phone || null,
    closedAt: null,
  };
  state().takeaway.push(o);
  save();
  return takeawayOrder(o);
}

export function viewTakeaway(now = Date.now()): TakeawayView {
  const s = state();
  const today = startOfToday();
  return {
    now,
    shop: resolveReceiptSettings(s.settings.receipt),
    orders: s.takeaway.filter((o) => o.openedAt >= today || o.closedAt === null).sort((a, b) => b.openedAt - a.openedAt).map(takeawayOrder),
    nextToken: nextToken(now),
    menu: guestMenu(now),
  };
}

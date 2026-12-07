// Tables, their QR codes, and who may use a table. Server-only.
//
// Every table's QR opens  <base>/t/<table>-<code>  (e.g. /t/3-h2w8zc).
// That link checks the secret code, gives the phone a table pass (cookie) and opens /table/<n>.
// Guest pages and APIs only work with a valid pass — typing /table/3 by hand isn't enough.
// "New code" on the counter makes every old QR (and pass) for that table stop working.

import { networkInterfaces } from "node:os";
import type { FloorStatus } from "@/lib/api-types";
import { floorTable } from "@/lib/floor";
import { RESTAURANT } from "@/lib/restaurant";
import { dayKey } from "./clock";
import { bad, parseTable } from "./http";
import { isStaffToken } from "./staff";
import { getTable, newCode, newTableConfig, save, state, tableConfigs, viewCounter } from "./store";

export const TABLE_COOKIE = "abc_table";
const PASS_HOURS = 12;

const config = (table: number) => state().tableConfig.find((c) => c.table === table);
const today = () => dayKey();

/* ------------------------------------------------------------------ */
/* Access                                                              */
/* ------------------------------------------------------------------ */

type CookieGetter = (name: string) => string | undefined;

/** Does this phone hold a pass for this table's active session? Staff devices may open any table. */
export function canUseTable(get: CookieGetter, table: number) {
  if (isStaffToken(get("abc_staff"))) return true;
  const c = config(table);
  const sessionId = state().tables[table]?.sessionId;
  return Boolean(c && sessionId) && get(TABLE_COOKIE) === `${table}.${c!.code}.${sessionId}`;
}

export function tablePassCookie(table: number) {
  const c = config(table);
  if (!c) return null;
  const sessionId = getTable(table).sessionId;
  return `${TABLE_COOKIE}=${encodeURIComponent(`${table}.${c.code}.${sessionId}`)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${PASS_HOURS * 3600}`;
}

export function cookieGetter(req: Request): CookieGetter {
  const jar = new Map(
    (req.headers.get("cookie") ?? "").split(/;\s*/).filter(Boolean).map((p) => {
      const i = p.indexOf("=");
      return [p.slice(0, i), decodeURIComponent(p.slice(i + 1))] as const;
    }),
  );
  return (name) => jar.get(name);
}

/** For guest API routes: the table number, or an error response to send back. */
export function guestTable(req: Request, raw: string): number | Response {
  const table = parseTable(raw);
  if (!table || !config(table)) return bad("Unknown table", 404);
  if (!canUseTable(cookieGetter(req), table)) return bad("Scan the QR code on your table to order", 403);
  return table;
}

/** Handles a scanned QR slug like "3-h2w8zc": returns the table and the pass cookie, or null if the code is wrong/old. */
export function scan(slug: string) {
  const m = /^(\d{1,3})-([a-z0-9]{4,12})$/.exec(slug.toLowerCase());
  if (!m) return null;
  const table = Number(m[1]);
  const c = config(table);
  if (!c || c.code !== m[2]) return null;
  const day = today();
  c.scans = c.scans.day === day ? { day, count: c.scans.count + 1 } : { day, count: 1 };
  save();
  return {
    table,
    cookie: tablePassCookie(table)!,
  };
}

/* ------------------------------------------------------------------ */
/* QR address                                                          */
/* ------------------------------------------------------------------ */

export type AddressKind = "local" | "lan" | "public";

export function addressKind(url: string): AddressKind {
  let host = "";
  try {
    host = new URL(url).hostname;
  } catch {
    return "local";
  }
  if (host === "localhost" || host.endsWith(".localhost") || host === "[::1]" || host.startsWith("127.")) return "local";
  if (/^(10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host) || host.endsWith(".local")) return "lan";
  return "public";
}

/** The address the counter is opened on, e.g. http://localhost:3000 */
function originOf(req: Request) {
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "localhost:3000";
  const proto = req.headers.get("x-forwarded-proto") ?? (host.startsWith("localhost") || /^[\d.:]+$/.test(host) ? "http" : "https");
  return `${proto}://${host}`;
}

/** This computer's addresses on the shop Wi-Fi, same port as now. */
function lanAddresses(req: Request) {
  const port = new URL(originOf(req)).port;
  const out: string[] = [];
  for (const list of Object.values(networkInterfaces())) {
    for (const a of list ?? []) {
      if (a.family === "IPv4" && !a.internal && !a.address.startsWith("169.254.")) out.push(`http://${a.address}${port ? `:${port}` : ""}`);
    }
  }
  return out;
}

export function cleanBaseUrl(raw: string) {
  let u: URL;
  try {
    u = new URL(/^https?:\/\//i.test(raw.trim()) ? raw.trim() : `https://${raw.trim()}`);
  } catch {
    throw new Error("That doesn't look like a web address");
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") throw new Error("Use an http or https address");
  return u.origin;
}

/* ------------------------------------------------------------------ */
/* Counter: Tables & QR                                                */
/* ------------------------------------------------------------------ */

export interface TablesView {
  now: number;
  base: { url: string; kind: AddressKind; fromSettings: boolean };
  suggestions: string[];
  wifi: { ssid: string; password: string };
  restaurant: string;
  tables: {
    table: number;
    seats: number;
    code: string;
    url: string;
    codeAt: number;
    printedAt: number | null;
    scansToday: number;
    status: FloorStatus;
    onFloor: boolean;
  }[];
}

export function viewTables(req: Request, now = Date.now()): TablesView {
  const saved = state().settings.baseUrl;
  const url = saved ?? originOf(req);
  const status = new Map(viewCounter(now).tables.map((t) => [t.table, t.status]));
  const day = today();
  return {
    now,
    base: { url, kind: addressKind(url), fromSettings: Boolean(saved) },
    suggestions: lanAddresses(req).filter((s) => s !== url),
    wifi: { ssid: RESTAURANT.wifi.ssid, password: RESTAURANT.wifi.password },
    restaurant: RESTAURANT.name,
    tables: tableConfigs().map((c) => ({
      table: c.table,
      seats: c.seats,
      code: c.code,
      url: `${url}/t/${c.table}-${c.code}`,
      codeAt: c.codeAt,
      printedAt: c.printedAt,
      scansToday: c.scans.day === day ? c.scans.count : 0,
      status: status.get(c.table) ?? "free",
      onFloor: Boolean(floorTable(c.table)),
    })),
  };
}

const seatsOk = (n: unknown) => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= 40;

export function tablesAction(action: string, input: { table?: number; seats?: number; tables?: number[]; url?: string | null }) {
  const s = state();
  const c = input.table !== undefined ? config(input.table) : undefined;
  switch (action) {
    case "add": {
      const table = Number(input.table);
      if (!Number.isInteger(table) || table < 1 || table > 999) throw new Error("Table number must be 1–999");
      if (config(table)) throw new Error(`Table ${table} already exists`);
      if (!seatsOk(input.seats)) throw new Error("Seats must be 1–40");
      s.tableConfig.push(newTableConfig(table, input.seats!));
      break;
    }
    case "edit":
      if (!c) throw new Error("Unknown table");
      if (!seatsOk(input.seats)) throw new Error("Seats must be 1–40");
      c.seats = input.seats!;
      break;
    case "remove": {
      if (!c) throw new Error("Unknown table");
      const open = s.tables[c.table];
      if (open && open.rounds.length && !open.paidAt) throw new Error(`Table ${c.table} has an open bill — settle it first`);
      s.tableConfig = s.tableConfig.filter((x) => x !== c);
      break;
    }
    case "new-code":
      if (!c) throw new Error("Unknown table");
      c.code = newCode();
      c.codeAt = Date.now();
      c.printedAt = null;
      break;
    case "printed":
      for (const n of input.tables ?? []) {
        const x = config(n);
        if (x) x.printedAt = Date.now();
      }
      break;
    case "base": {
      const next = input.url ? cleanBaseUrl(input.url) : null;
      // a new address changes every QR, so the printed cards are out of date
      if (next !== s.settings.baseUrl) for (const x of s.tableConfig) x.printedAt = null;
      s.settings.baseUrl = next;
      break;
    }
    default:
      throw new Error("Unknown action");
  }
  save();
}

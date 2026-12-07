import type { PayMethod } from "@/lib/api-types";
import type { ShopReceiptSettings } from "@/lib/restaurant";
import { attempt, bad, body } from "@/server/http";
import { isStaff } from "@/server/staff";
import { counterAction, viewCounter } from "@/server/store";
import { saveLayout, type LayoutInput } from "@/server/tables";
import { route } from "@/server/db";

const METHODS = new Set<PayMethod>(["upi", "card", "cash"]);

/** Everything the counter (cashier) screen shows. Staff only. */
export const GET = route({ history: true }, async (req: Request) => {
  if (!isStaff(req)) return bad("Staff only", 401);
  return Response.json(viewCounter());
});

/**
 * Counter actions. Staff only.
 *   { action: "pay", table, method }           — TEST MODE: records the payment, no real money moves
 *   { action: "cleaned", table }               — table wiped, ready for the next guests
 *   { action: "request-done", table, at }      — a waiter call / water / plates … was handled
 *   { action: "all-requests-done", table }
 *   { action: "picked", roundId }              — waiter took the food from the pass
 *   { action: "layout", layout: { rooms, tables } } — saves the floor plan (Edit layout)
 */
export const POST = route({ history: true }, async (req: Request) => {
  if (!isStaff(req)) return bad("Staff only", 401);
  const { action, table, method, at, roundId, receipt, layout } = await body<{ action?: string; table?: number; method?: PayMethod; at?: number; roundId?: string; receipt?: Partial<ShopReceiptSettings>; layout?: LayoutInput }>(req);
  if (!action) return bad("Missing action");
  if (action === "layout") return attempt(() => saveLayout(layout ?? {})) ?? Response.json(viewCounter());
  if (action !== "picked" && action !== "save-receipt" && !(Number.isInteger(table) && table! >= 1 && table! <= 999)) return bad("Unknown table");
  if (method && !METHODS.has(method)) return bad("Choose how they paid");
  return attempt(() => counterAction(action, { table, method, at: Number(at), roundId, receipt })) ?? Response.json(viewCounter());
});

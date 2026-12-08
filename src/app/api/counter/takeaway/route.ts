import type { PayMethod } from "@/lib/api-types";
import { attempt, bad, body } from "@/server/http";
import { isStaff } from "@/server/staff";
import { kitchenAction, placeTakeaway, viewTakeaway } from "@/server/store";
import { route } from "@/server/db";

const METHODS = new Set<PayMethod>(["upi", "card", "cash"]);

/** The counter's Takeaway page: menu, today's tokens and the next token number. Staff only. */
export const GET = route({}, async (req: Request) => {
  if (!isStaff(req)) return bad("Staff only", 401);
  return Response.json(viewTakeaway());
});

/**
 * Takeaway actions. Staff only.
 *   { action: "place", lines: { menuId: qty }, method, name?, phone?, note? }
 *       — records the payment (test mode: a demo; real payments: staff got the money) and sends the order to the kitchen
 *   { action: "handed", roundId } — the customer has their parcel
 */
export const POST = route({}, async (req: Request) => {
  if (!isStaff(req)) return bad("Staff only", 401);
  const b = await body<{ action?: string; lines?: Record<string, number>; method?: PayMethod; name?: string; phone?: string; note?: string; roundId?: string }>(req);
  if (b.action === "place") {
    if (!b.method || !METHODS.has(b.method)) return bad("Choose how they paid");
    if (!b.lines || typeof b.lines !== "object") return bad("The order is empty");
    let placed;
    const failed = attempt(() => {
      placed = placeTakeaway({ lines: b.lines!, method: b.method!, name: b.name, phone: b.phone, note: b.note });
    });
    return failed ?? Response.json({ ...viewTakeaway(), placed });
  }
  if (b.action === "handed") {
    if (!b.roundId) return bad("Missing order");
    return attempt(() => kitchenAction("picked", b.roundId!)) ?? Response.json(viewTakeaway());
  }
  return bad("Unknown action");
});

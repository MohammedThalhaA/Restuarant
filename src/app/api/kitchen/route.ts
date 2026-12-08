import { attempt, bad, body } from "@/server/http";
import { isStaff } from "@/server/staff";
import { kitchenAction, viewKitchen } from "@/server/store";
import { route } from "@/server/db";

/** Everything the kitchen screen shows. Staff only. */
export const GET = route({ history: true }, async (req: Request) => {
  if (!isStaff(req)) return bad("Staff only", 401);
  return Response.json(viewKitchen());
});

/**
 * Kitchen actions on one kitchen section's part of an order:
 *   { action: "start" | "toggle-item" | "all-ready" | "picked" | "back-to-cooking" | "cancel", roundId, station, itemId? }
 */
export const POST = route({ history: true }, async (req: Request) => {
  if (!isStaff(req)) return bad("Staff only", 401);
  const { action, roundId, itemId, station } = await body<{ action?: string; roundId?: string; itemId?: string; station?: string }>(req);
  if (!action || !roundId) return bad("Missing order");
  if (!station) return bad("Missing kitchen section — reload the page");
  return attempt(() => kitchenAction(action, roundId, itemId, station)) ?? Response.json(viewKitchen());
});

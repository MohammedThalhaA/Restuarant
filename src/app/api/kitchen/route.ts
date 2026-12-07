import { attempt, bad, body } from "@/server/http";
import { isStaff } from "@/server/staff";
import { kitchenAction, viewKitchen } from "@/server/store";
import { route } from "@/server/db";

/** Everything the kitchen screen shows. Staff only. */
export const GET = route({ history: true }, async (req: Request) => {
  if (!isStaff(req)) return bad("Staff only", 401);
  return Response.json(viewKitchen());
});

/** Kitchen actions: { action: "start" | "toggle-item" | "all-ready" | "picked" | "back-to-cooking", roundId, itemId? } */
export const POST = route({ history: true }, async (req: Request) => {
  if (!isStaff(req)) return bad("Staff only", 401);
  const { action, roundId, itemId } = await body<{ action?: string; roundId?: string; itemId?: string }>(req);
  if (!action || !roundId) return bad("Missing order");
  return attempt(() => kitchenAction(action, roundId, itemId)) ?? Response.json(viewKitchen());
});

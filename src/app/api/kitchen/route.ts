import { attempt, bad, body } from "@/server/http";
import { isStaff } from "@/server/staff";
import { kitchenAction, viewKitchen } from "@/server/store";

/** Everything the kitchen screen shows. Staff only. */
export async function GET(req: Request) {
  if (!isStaff(req)) return bad("Staff only", 401);
  return Response.json(viewKitchen());
}

/** Kitchen actions: { action: "start" | "toggle-item" | "all-ready" | "picked" | "back-to-cooking", roundId, itemId? } */
export async function POST(req: Request) {
  if (!isStaff(req)) return bad("Staff only", 401);
  const { action, roundId, itemId } = await body<{ action?: string; roundId?: string; itemId?: string }>(req);
  if (!action || !roundId) return bad("Missing order");
  return attempt(() => kitchenAction(action, roundId, itemId)) ?? Response.json(viewKitchen());
}

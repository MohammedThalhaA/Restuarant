import { attempt, bad, body } from "@/server/http";
import { isStaff } from "@/server/staff";
import { setAvailable, viewKitchen } from "@/server/store";

/** Switch a dish on/off the customer menu: { menuId, available }. Staff only. */
export async function POST(req: Request) {
  if (!isStaff(req)) return bad("Staff only", 401);
  const { menuId, available } = await body<{ menuId?: string; available?: boolean }>(req);
  if (!menuId || typeof available !== "boolean") return bad("Missing dish");
  return attempt(() => setAvailable(menuId, available)) ?? Response.json(viewKitchen());
}

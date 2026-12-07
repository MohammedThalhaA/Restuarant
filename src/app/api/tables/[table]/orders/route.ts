import { attempt, bad, body } from "@/server/http";
import { guestTable } from "@/server/tables";
import { placeOrder, viewTable } from "@/server/store";

/** Place an order round: { lines: { [menuId]: qty }, by?: name, note?: text for the kitchen }. Goes straight to the kitchen. */
export async function POST(req: Request, ctx: RouteContext<"/api/tables/[table]/orders">) {
  const table = guestTable(req, (await ctx.params).table);
  if (table instanceof Response) return table;
  const { lines, by, note } = await body<{ lines?: Record<string, number>; by?: string; note?: string }>(req);
  if (!lines || typeof lines !== "object") return bad("Nothing to order");
  return attempt(() => placeOrder(table, lines, typeof by === "string" ? by : undefined, typeof note === "string" ? note : undefined)) ?? Response.json(viewTable(table));
}

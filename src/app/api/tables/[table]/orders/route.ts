import { attempt, bad, body } from "@/server/http";
import { isStaffToken } from "@/server/staff";
import { cookieGetter, guestTable, tablePassCookie } from "@/server/tables";
import { placeOrder, viewTable } from "@/server/store";
import { route } from "@/server/db";

/** Place an order round: { lines: { [menuId]: qty }, by?: name, note?: text for the kitchen }. Goes straight to the kitchen. */
export const POST = route({}, async (req: Request, ctx: RouteContext<"/api/tables/[table]/orders">) => {
  const table = guestTable(req, (await ctx.params).table);
  if (table instanceof Response) return table;
  const { lines, by, note } = await body<{ lines?: Record<string, number>; by?: string; note?: string }>(req);
  if (!lines || typeof lines !== "object") return bad("Nothing to order");
  const err = attempt(() => placeOrder(table, lines, typeof by === "string" ? by : undefined, typeof note === "string" ? note : undefined));
  if (err) return err;
  const headers: HeadersInit = {};
  if (!isStaffToken(cookieGetter(req)("abc_staff"))) {
    const cookie = tablePassCookie(table);
    if (cookie) headers["Set-Cookie"] = cookie;
  }
  return Response.json(viewTable(table), { headers });
});

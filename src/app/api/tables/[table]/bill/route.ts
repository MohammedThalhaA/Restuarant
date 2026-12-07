import { attempt } from "@/server/http";
import { guestTable } from "@/server/tables";
import { requestBill, viewTable } from "@/server/store";
import { route } from "@/server/db";

export const POST = route({}, async (req: Request, ctx: RouteContext<"/api/tables/[table]/bill">) => {
  const table = guestTable(req, (await ctx.params).table);
  if (table instanceof Response) return table;
  return attempt(() => requestBill(table)) ?? Response.json(viewTable(table));
});

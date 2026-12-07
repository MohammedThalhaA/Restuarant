import { connection } from "next/server";
import { isStaffToken } from "@/server/staff";
import { cookieGetter, guestTable } from "@/server/tables";
import { touchTable, viewTable } from "@/server/store";

/** Live state of one table: its orders (with kitchen timing), bill and payment. */
export async function GET(req: Request, ctx: RouteContext<"/api/tables/[table]">) {
  await connection();
  const table = guestTable(req, (await ctx.params).table);
  if (table instanceof Response) return table;
  // lets the counter see a guest is sitting here (not when staff peek at the table)
  if (!isStaffToken(cookieGetter(req)("abc_staff"))) touchTable(table);
  return Response.json(viewTable(table));
}

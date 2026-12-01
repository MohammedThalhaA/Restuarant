import { attempt, bad, parseTable } from "@/server/http";
import { requestBill, viewTable } from "@/server/store";

export async function POST(_req: Request, ctx: RouteContext<"/api/tables/[table]/bill">) {
  const table = parseTable((await ctx.params).table);
  if (!table) return bad("Unknown table", 404);
  return attempt(() => requestBill(table)) ?? Response.json(viewTable(table));
}

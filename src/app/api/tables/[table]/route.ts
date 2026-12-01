import { connection } from "next/server";
import { bad, parseTable } from "@/server/http";
import { touchTable, viewTable } from "@/server/store";

/** Live state of one table: its orders (with kitchen timing), bill and payment. */
export async function GET(_req: Request, ctx: RouteContext<"/api/tables/[table]">) {
  await connection();
  const table = parseTable((await ctx.params).table);
  if (!table) return bad("Unknown table", 404);
  touchTable(table); // lets the counter see someone is sitting here
  return Response.json(viewTable(table));
}

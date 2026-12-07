import { attempt, bad, body } from "@/server/http";
import { guestTable } from "@/server/tables";
import { rate, viewTable } from "@/server/store";

export async function POST(req: Request, ctx: RouteContext<"/api/tables/[table]/rating">) {
  const table = guestTable(req, (await ctx.params).table);
  if (table instanceof Response) return table;
  const { stars, comment } = await body<{ stars?: number; comment?: string }>(req);
  if (typeof stars !== "number") return bad("Pick a star rating");
  return attempt(() => rate(table, stars, typeof comment === "string" ? comment : "")) ?? Response.json(viewTable(table));
}

import { attempt, bad, body, parseTable } from "@/server/http";
import { rate, viewTable } from "@/server/store";

export async function POST(req: Request, ctx: RouteContext<"/api/tables/[table]/rating">) {
  const table = parseTable((await ctx.params).table);
  if (!table) return bad("Unknown table", 404);
  const { stars, comment } = await body<{ stars?: number; comment?: string }>(req);
  if (typeof stars !== "number") return bad("Pick a star rating");
  return attempt(() => rate(table, stars, typeof comment === "string" ? comment : "")) ?? Response.json(viewTable(table));
}

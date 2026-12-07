import type { PayMethod } from "@/lib/api-types";
import { attempt, bad, body } from "@/server/http";
import { guestTable } from "@/server/tables";
import { pay, viewTable } from "@/server/store";
import { route } from "@/server/db";

const METHODS = new Set<PayMethod>(["upi", "card", "cash"]);

/** TEST MODE ONLY — records a payment, no real money moves. */
export const POST = route({}, async (req: Request, ctx: RouteContext<"/api/tables/[table]/pay">) => {
  const table = guestTable(req, (await ctx.params).table);
  if (table instanceof Response) return table;
  const { method } = await body<{ method?: PayMethod }>(req);
  if (!method || !METHODS.has(method)) return bad("Choose how to pay");
  return attempt(() => pay(table, method)) ?? Response.json(viewTable(table));
});

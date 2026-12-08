import type { PayMethod } from "@/lib/api-types";
import { attempt, bad, body } from "@/server/http";
import { paymentSettings } from "@/server/shop";
import { guestTable } from "@/server/tables";
import { claimPayment, pay, viewTable } from "@/server/store";
import { route } from "@/server/db";

const METHODS = new Set<PayMethod>(["upi", "card", "cash"]);

/**
 * The guest pays from their phone: { method }.
 *   Test mode: records a demo payment, no money moves.
 *   Real payments: only tells the counter how they're paying (UPI sent to the shop's UPI ID, or card /
 *   cash to the waiter) — the counter checks the money arrived and marks the bill paid.
 */
export const POST = route({}, async (req: Request, ctx: RouteContext<"/api/tables/[table]/pay">) => {
  const table = guestTable(req, (await ctx.params).table);
  if (table instanceof Response) return table;
  const { method } = await body<{ method?: PayMethod }>(req);
  if (!method || !METHODS.has(method)) return bad("Choose how to pay");
  const live = paymentSettings().live;
  return attempt(() => (live ? claimPayment(table, method) : pay(table, method))) ?? Response.json(viewTable(table));
});

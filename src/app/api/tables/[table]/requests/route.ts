import { attempt, bad, body } from "@/server/http";
import { guestTable } from "@/server/tables";
import { addRequest, viewTable } from "@/server/store";
import { route } from "@/server/db";

const KINDS = new Set(["waiter", "water", "plates", "cutlery", "tissues", "chutney", "clean"]);

/** Call the waiter or ask for something: { kind }. Shows up on the staff dashboard (later). */
export const POST = route({}, async (req: Request, ctx: RouteContext<"/api/tables/[table]/requests">) => {
  const table = guestTable(req, (await ctx.params).table);
  if (table instanceof Response) return table;
  const { kind } = await body<{ kind?: string }>(req);
  if (!kind || !KINDS.has(kind)) return bad("Unknown request");
  return attempt(() => addRequest(table, kind)) ?? Response.json(viewTable(table));
});

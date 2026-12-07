import { bad } from "@/server/http";
import { isStaff } from "@/server/staff";
import { viewReports } from "@/server/store";
import { route } from "@/server/db";

/** Day sales, item-wise sales, and payment-wise summary. Staff only. */
export const GET = route({ history: true }, async (req: Request) => {
  if (!isStaff(req)) return bad("Staff only", 401);
  return Response.json(viewReports());
});

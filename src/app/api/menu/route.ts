import { connection } from "next/server";
import { soldOutList } from "@/server/store";

/** Live menu availability for customers: which dishes are sold out right now. */
export async function GET() {
  await connection();
  return Response.json({ now: Date.now(), soldOut: soldOutList() });
}

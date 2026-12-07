import { connection } from "next/server";
import { guestMenu } from "@/server/menu";

/** The menu guests see (shown dishes only) plus what's sold out today. Phones re-check it every 15 s. */
export async function GET() {
  await connection();
  return Response.json(guestMenu());
}

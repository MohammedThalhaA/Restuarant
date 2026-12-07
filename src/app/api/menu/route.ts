import { guestMenu } from "@/server/menu";
import { route } from "@/server/db";

/** The menu guests see (shown dishes only) plus what's sold out today. Phones re-check it every 15 s. */
export const GET = route<[Request]>({}, async () => {
  return Response.json(guestMenu());
});

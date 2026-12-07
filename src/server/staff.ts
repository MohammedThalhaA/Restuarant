// Very small staff gate for the kitchen screen (a full staff login comes with the admin panel).
// Set STAFF_PIN in web/.env.local — the default "1234" is only for trying it out.
import { createHash } from "node:crypto";

const PIN = process.env.STAFF_PIN || "1234";
const COOKIE = "abc_staff";
const token = () => createHash("sha256").update(`abc-staff:${PIN}`).digest("hex");

export const pinMatches = (pin: string) => pin === PIN;

export function isStaff(req: Request) {
  const raw = req.headers.get("cookie") ?? "";
  return raw.split(/;\s*/).some((c) => c === `${COOKIE}=${token()}`);
}

/** Is this cookie value a valid staff sign-in? */
export const isStaffToken = (value: string | undefined) => value === token();

export const staffCookie = (maxAgeDays = 7) =>
  `${COOKIE}=${token()}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeDays * 86400}`;

export const clearStaffCookie = () => `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;

import { bad, body } from "@/server/http";
import { clearStaffCookie, isStaff, pinMatches, staffCookie } from "@/server/staff";

/** Is this device signed in as staff? */
export async function GET(req: Request) {
  return Response.json({ staff: isStaff(req) });
}

/** Sign in with the staff PIN: { pin }. */
export async function POST(req: Request) {
  const { pin } = await body<{ pin?: string }>(req);
  if (!pin || !pinMatches(String(pin))) return bad("Wrong PIN", 401);
  return Response.json({ staff: true }, { headers: { "Set-Cookie": staffCookie() } });
}

/** Sign out. */
export async function DELETE() {
  return Response.json({ staff: false }, { headers: { "Set-Cookie": clearStaffCookie() } });
}

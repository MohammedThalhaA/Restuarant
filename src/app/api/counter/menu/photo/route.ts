import { bad } from "@/server/http";
import { MAX_PHOTO_BYTES, savePhoto } from "@/server/menu";
import { isStaff } from "@/server/staff";

/** Upload a dish photo (the raw image as the request body). Returns { url } to put on the dish. Staff only. */
export async function POST(req: Request) {
  if (!isStaff(req)) return bad("Staff only", 401);
  if (Number(req.headers.get("content-length") ?? 0) > MAX_PHOTO_BYTES) return bad("That photo is too big (max 4 MB)", 413);
  try {
    return Response.json({ url: await savePhoto(new Uint8Array(await req.arrayBuffer())) });
  } catch (e) {
    return bad(e instanceof Error ? e.message : "Couldn't save the photo");
  }
}

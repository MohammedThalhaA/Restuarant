import { readPhoto } from "@/server/menu";

/** Dish photos uploaded on the counter. File names are random and never reused, so they cache forever. */
export async function GET(_req: Request, ctx: RouteContext<"/api/menu/photo/[name]">) {
  const photo = await readPhoto((await ctx.params).name);
  if (!photo) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(photo.bytes), {
    headers: { "content-type": photo.type, "cache-control": "public, max-age=31536000, immutable", "x-content-type-options": "nosniff" },
  });
}

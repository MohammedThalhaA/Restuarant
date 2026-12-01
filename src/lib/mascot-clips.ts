// Server-only: uses the file system. Import it from server components (pages), never from "use client" files.
import { readdirSync } from "node:fs";
import path from "node:path";
import type { MascotState } from "@/components/mascot/mascot";
import { MASCOT_STATES } from "@/components/mascot/mascot";

/** Which chef clips exist in public/mascot (e.g. cooking.mp4). Read on the server. */
export function getMascotClips(): MascotState[] {
  try {
    const files = new Set(readdirSync(path.join(process.cwd(), "public", "mascot")));
    return MASCOT_STATES.filter((s) => files.has(`${s}.mp4`));
  } catch {
    return [];
  }
}

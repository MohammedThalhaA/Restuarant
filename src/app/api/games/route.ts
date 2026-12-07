import type { NextRequest } from "next/server";
import type { GameKind } from "@/lib/games-rules";
import { attempt, bad, body } from "@/server/http";
import { guestTable } from "@/server/tables";
import { createRoom, decline, join, leave, lobby, move, rematch, touch } from "@/server/games";
import { route } from "@/server/db";

/** Lobby + my current game. Also checks this phone in as "online" (?table=5&player=<id>&name=<name>). */
export const GET = route({ games: true, lock: true }, async (req: NextRequest) => {
  const q = req.nextUrl.searchParams;
  const table = guestTable(req, q.get("table") ?? "");
  if (table instanceof Response) return table;
  const player = (q.get("player") ?? "").slice(0, 64);
  touch(player, (q.get("name") ?? "").trim(), table);
  return Response.json(lobby(player, table));
});

type Action =
  | { action: "create"; kind: GameKind; invite?: string }
  | { action: "join" | "decline" | "leave" | "rematch"; roomId: string }
  | { action: "move"; roomId: string; move: number };

/** Every game action: { table, player, name, action, ... } → returns the fresh lobby. */
export const POST = route({ games: true, lock: true }, async (req: Request) => {
  const b = await body<Action & { table?: number; player?: string; name?: string }>(req);
  const table = guestTable(req, String(b.table ?? ""));
  if (table instanceof Response) return table;
  const player = (b.player ?? "").slice(0, 64);
  const name = (b.name ?? "").trim();
  if (!player || !name) return bad("Enter your name first");
  touch(player, name, table);
  const err = attempt(() => {
    switch (b.action) {
      case "create": return createRoom(player, b.kind, b.invite);
      case "join": return join(player, b.roomId);
      case "decline": return decline(player, b.roomId);
      case "leave": return leave(player, b.roomId);
      case "rematch": return rematch(player, b.roomId);
      case "move": return move(player, b.roomId, Number(b.move));
      default: throw new Error("Unknown action");
    }
  });
  return err ?? Response.json(lobby(player, table));
});

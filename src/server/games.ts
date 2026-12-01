// 2-player table games (XO, Four in a Row). Server-only.
//
// How players find each other:
//  - every phone on the Play screen checks in every ~1.5 s ("presence"), so the lobby knows
//    who is online and at which table;
//  - a player can challenge someone at another table, or open a game anyone can join;
//  - moves are sent to the server, which checks the rules and whose turn it is; both phones
//    poll and see the new board within a second or two.
// Rooms live in memory (they're short-lived); table win counts are kept for the day.

import { randomUUID } from "node:crypto";
import type { LobbyView, RoomView } from "@/lib/api-types";
import type { Board, GameKind } from "@/lib/games-rules";
import { GAMES, applyMove, emptyBoard, outcome } from "@/lib/games-rules";

interface Player {
  id: string;
  name: string;
  table: number;
  lastSeen: number;
}

interface Room {
  id: string;
  kind: GameKind;
  status: "waiting" | "playing" | "finished";
  players: Player[]; // [0] plays X / first disc
  invitedId: string | null;
  board: Board;
  turn: 0 | 1;
  winner: 0 | 1 | null;
  draw: boolean;
  line: number[];
  lastMove: number | null;
  rematch: [boolean, boolean];
  forfeit: boolean;
  createdAt: number;
  updatedAt: number;
}

const ONLINE_MS = 12_000;
const g = globalThis as unknown as {
  __abcGames?: { players: Map<string, Player>; rooms: Map<string, Room>; wins: Map<number, number>; day: string };
};

function db() {
  const day = new Date().toDateString();
  if (!g.__abcGames || g.__abcGames.day !== day) {
    g.__abcGames = { players: new Map(), rooms: new Map(), wins: new Map(), day };
  }
  return g.__abcGames;
}

function prune(now: number) {
  const { players, rooms } = db();
  for (const [id, p] of players) if (now - p.lastSeen > 10 * 60_000) players.delete(id);
  for (const [id, r] of rooms) {
    const idle = now - r.updatedAt;
    if ((r.status === "waiting" && idle > 10 * 60_000) || (r.status === "finished" && idle > 10 * 60_000) || (r.status === "playing" && idle > 20 * 60_000)) {
      rooms.delete(id);
    }
  }
}

const online = (p: Player, now: number) => now - p.lastSeen < ONLINE_MS;

/** The room this player is in (newest first), if any. */
function roomOf(playerId: string) {
  return [...db().rooms.values()]
    .filter((r) => r.players.some((p) => p.id === playerId))
    .sort((a, b) => b.updatedAt - a.updatedAt)[0];
}

export function touch(id: string, name: string, table: number) {
  const now = Date.now();
  prune(now);
  if (!id || !name) return;
  const { players } = db();
  const p = players.get(id) ?? { id, name, table, lastSeen: now };
  Object.assign(p, { name: name.slice(0, 20), table, lastSeen: now });
  players.set(id, p);
}

function me(id: string) {
  const p = db().players.get(id);
  if (!p) throw new Error("Enter your name first");
  return p;
}

function leaveCurrent(playerId: string) {
  const r = roomOf(playerId);
  if (r) leave(playerId, r.id);
}

export function createRoom(playerId: string, kind: GameKind, inviteId?: string) {
  if (!GAMES[kind]) throw new Error("Unknown game");
  const p = me(playerId);
  if (inviteId) {
    const target = db().players.get(inviteId);
    if (!target || !online(target, Date.now())) throw new Error("That player just went offline");
    const busy = roomOf(inviteId);
    if (busy && busy.status === "playing") throw new Error(`${target.name} is in another game`);
  }
  leaveCurrent(playerId);
  const now = Date.now();
  const room: Room = {
    id: randomUUID().slice(0, 8), kind, status: "waiting", players: [p], invitedId: inviteId ?? null,
    board: emptyBoard(kind), turn: 0, winner: null, draw: false, line: [], lastMove: null,
    rematch: [false, false], forfeit: false, createdAt: now, updatedAt: now,
  };
  db().rooms.set(room.id, room);
}

function room(id: string) {
  const r = db().rooms.get(id);
  if (!r) throw new Error("That game has ended");
  return r;
}

export function join(playerId: string, roomId: string) {
  const r = room(roomId);
  const p = me(playerId);
  if (r.players.some((x) => x.id === playerId)) return;
  if (r.status !== "waiting") throw new Error("Someone else already joined");
  if (r.invitedId && r.invitedId !== playerId) throw new Error("This game is for someone else");
  leaveCurrent(playerId);
  r.players.push(p);
  r.status = "playing";
  r.invitedId = null;
  r.updatedAt = Date.now();
}

export function decline(playerId: string, roomId: string) {
  const r = room(roomId);
  if (r.invitedId !== playerId) return;
  r.invitedId = null; // the creator's game stays open for anyone
  r.updatedAt = Date.now();
}

export function move(playerId: string, roomId: string, m: number) {
  const r = room(roomId);
  const seat = r.players.findIndex((p) => p.id === playerId);
  if (seat < 0) throw new Error("You're not in this game");
  if (r.status !== "playing") throw new Error("The game isn't running");
  if (seat !== r.turn) throw new Error("Wait for your turn");
  const next = applyMove(r.kind, r.board, (seat + 1) as 1 | 2, m);
  if (!next) throw new Error(r.kind === "four" ? "That column is full" : "That square is taken");
  r.board = next;
  r.lastMove = m;
  r.updatedAt = Date.now();
  const o = outcome(r.kind, next);
  if (o.winner || o.draw) {
    r.status = "finished";
    r.winner = o.winner ? ((o.winner - 1) as 0 | 1) : null;
    r.draw = o.draw;
    r.line = o.line;
    if (r.winner !== null) {
      const t = r.players[r.winner].table;
      db().wins.set(t, (db().wins.get(t) ?? 0) + 1);
    }
  } else {
    r.turn = (1 - r.turn) as 0 | 1;
  }
}

export function leave(playerId: string, roomId: string) {
  const r = db().rooms.get(roomId);
  if (!r) return;
  const seat = r.players.findIndex((p) => p.id === playerId);
  if (seat < 0) return;
  if (r.status === "playing" && r.players.length === 2) {
    // leaving mid-game hands the win to the other player
    r.status = "finished";
    r.winner = (1 - seat) as 0 | 1;
    r.forfeit = true;
    const t = r.players[r.winner].table;
    db().wins.set(t, (db().wins.get(t) ?? 0) + 1);
    r.updatedAt = Date.now();
    r.rematch = [false, false];
    // free the leaver (they're no longer "in" this room) but keep the room so the other player sees the result
    r.players[seat] = { ...r.players[seat], id: `left-${r.players[seat].id}` };
    return;
  }
  db().rooms.delete(roomId);
}

export function rematch(playerId: string, roomId: string) {
  const r = room(roomId);
  const seat = r.players.findIndex((p) => p.id === playerId);
  if (seat < 0 || r.status !== "finished" || r.forfeit) throw new Error("Start a new game instead");
  r.rematch[seat] = true;
  if (r.rematch[0] && r.rematch[1]) {
    // swap who starts
    r.players = [r.players[1], r.players[0]];
    Object.assign(r, {
      status: "playing", board: emptyBoard(r.kind), turn: 0, winner: null, draw: false, line: [],
      lastMove: null, rematch: [false, false],
    });
  }
  r.updatedAt = Date.now();
}

function viewRoom(r: Room, playerId: string): RoomView {
  const seat = r.players.findIndex((p) => p.id === playerId);
  const invited = r.invitedId ? db().players.get(r.invitedId) : undefined;
  return {
    id: r.id, kind: r.kind, status: r.status,
    players: r.players.map((p) => ({ id: p.id.startsWith("left-") ? "" : p.id, name: p.name, table: p.table })),
    invited: invited ? { id: invited.id, name: invited.name, table: invited.table } : null,
    board: r.board, turn: r.turn, winner: r.winner, draw: r.draw, line: r.line, lastMove: r.lastMove,
    youAre: seat === 0 || seat === 1 ? seat : null, rematch: r.rematch, forfeit: r.forfeit, updatedAt: r.updatedAt,
  };
}

export function lobby(playerId: string, table: number): LobbyView {
  const now = Date.now();
  const { players, rooms, wins } = db();
  const mine = roomOf(playerId);
  const busyIds = new Set([...rooms.values()].filter((r) => r.status === "playing").flatMap((r) => r.players.map((p) => p.id)));
  const meRow = players.get(playerId);
  return {
    now,
    me: meRow ? { id: meRow.id, name: meRow.name, table: meRow.table } : null,
    online: [...players.values()]
      .filter((p) => p.id !== playerId && online(p, now))
      .sort((a, b) => Number(a.table === table) - Number(b.table === table) || a.table - b.table)
      .map((p) => ({ id: p.id, name: p.name, table: p.table, busy: busyIds.has(p.id) })),
    open: [...rooms.values()]
      .filter((r) => r.status === "waiting" && !r.invitedId && !r.players.some((p) => p.id === playerId))
      .map((r) => viewRoom(r, playerId)),
    invites: [...rooms.values()].filter((r) => r.status === "waiting" && r.invitedId === playerId).map((r) => viewRoom(r, playerId)),
    room: mine ? viewRoom(mine, playerId) : null,
    wins: [...wins.entries()].map(([t, w]) => ({ table: t, wins: w })).sort((a, b) => b.wins - a.wins),
  };
}

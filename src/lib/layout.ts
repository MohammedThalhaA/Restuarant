// Floor layout rules shared by the server and the counter's 3D floor.
//
// Every table stands on a flat floor (x, z in metres, z towards the viewer). All tables share
// one 3/4 angle (TABLE_ANGLE) so rows stay straight on screen; "turn 90" swings a table across.
// A table's footprint is its sofas + a walkway; two footprints in one room may not overlap.

export interface FloorRoom {
  id: string;
  name: string;
}

export type Turn = 0 | 90;

export interface Spot {
  x: number;
  z: number;
  turn: Turn;
}

export interface PlacedTable extends Spot {
  table: number;
  seats: number;
  room: string;
}

export const DEFAULT_ROOMS: FloorRoom[] = [{ id: "main", name: "Main dining" }];
export const MAX_ROOMS = 8;

/** Every table is drawn at this angle (radians) around the vertical axis. */
export const TABLE_ANGLE = -0.62;
/** Positions snap to this step (metres). */
export const SNAP = 0.575;
/** Where new tables go: a grid of spots, 4.6 m apart sideways, 6.9 m front to back. */
const COL = 4.6;
const ROW = 6.9;
const COLS = 4;

export const snap = (v: number) => Math.round(v / SNAP) * SNAP;
export const roundPos = (v: number) => Math.round(v * 1000) / 1000;

/** Length of the table top for a number of seats (sofas run along both long sides). */
export const tableLength = (seats: number) => Math.max(1, Math.ceil(seats / 2)) * 0.62 + 0.22;

/** Footprint along the table's own axes (w = along the sofas, d = across), walkway included. */
export function footprint(seats: number, turn: Turn) {
  const w = tableLength(seats) + 0.6;
  const d = 2.62;
  return turn === 90 ? { w: d, d: w } : { w, d };
}

/** Distance between two spots, measured along the tables' own axes. */
function local(dx: number, dz: number) {
  const c = Math.cos(TABLE_ANGLE), s = Math.sin(TABLE_ANGLE);
  return { u: dx * c - dz * s, v: dx * s + dz * c };
}

export function overlaps(a: { seats: number } & Spot, b: { seats: number } & Spot) {
  const fa = footprint(a.seats, a.turn), fb = footprint(b.seats, b.turn);
  const { u, v } = local(b.x - a.x, b.z - a.z);
  return Math.abs(u) < (fa.w + fb.w) / 2 - 0.01 && Math.abs(v) < (fa.d + fb.d) / 2 - 0.01;
}

/** The first spot on the starting grid where a table fits next to `others` (same room). */
export function freeSpot(others: PlacedTable[], seats: number, turn: Turn = 0): Spot {
  const fits = (x: number, z: number) => !others.some((o) => overlaps({ seats, x, z, turn }, o));
  for (let cols = COLS; cols <= 12; cols += 2) {
    for (let r = 0; r < 12; r++) {
      for (let c = 0; c < cols; c++) {
        const x = snap((c - (COLS - 1) / 2) * COL), z = snap((r - 1) * ROW);
        if (fits(x, z)) return { x, z, turn };
      }
    }
  }
  // very crowded: put it to the right of everything
  const right = Math.max(0, ...others.map((o) => o.x)) + COL * 2;
  return { x: snap(right), z: 0, turn };
}

/** Gives every table without a position a free spot in its room (lowest table number first). */
export function autoPlace<T extends { table: number; seats: number; room: string; x: number | null; z: number | null; turn: Turn }>(list: T[]): (T & Spot)[] {
  const placed: PlacedTable[] = list.filter((t) => t.x !== null && t.z !== null) as (T & PlacedTable)[];
  const out = new Map<number, T & Spot>(placed.map((t) => [t.table, t as T & Spot]));
  for (const t of [...list].sort((a, b) => a.table - b.table)) {
    if (out.has(t.table)) continue;
    const spot = freeSpot(placed.filter((p) => p.room === t.room), t.seats, t.turn);
    const next = { ...t, ...spot };
    placed.push(next);
    out.set(t.table, next);
  }
  return list.map((t) => out.get(t.table)!);
}

/** First problem with a room's layout, or null. */
export function layoutProblem(tables: PlacedTable[]): string | null {
  for (let i = 0; i < tables.length; i++) {
    for (let j = i + 1; j < tables.length; j++) {
      const a = tables[i], b = tables[j];
      if (a.room === b.room && overlaps(a, b)) return `Tables ${a.table} and ${b.table} overlap — move one of them`;
    }
  }
  return null;
}

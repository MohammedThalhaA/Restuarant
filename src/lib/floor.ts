// Where each table sits on the 3D floor picture (public/counter/floor.jpg).
// Positions are % of the picture's width/height, so labels stay on their table at any screen size.
// To use your own floor picture: replace the image and update these points.

export const FLOOR_IMAGE = { src: "/counter/floor.jpg", width: 2752, height: 1536 };

export interface FloorTable {
  table: number;
  seats: number;
  /** centre of the table top */
  x: number;
  y: number;
  /** where the label's pointer touches (just above the guests' heads) */
  tipX: number;
  tipY: number;
  /** close-up photo for the "Tables right now" strip */
  photo: string;
}

const pct = (px: number, of: number) => Math.round((px / of) * 1000) / 10;
const at = (table: number, seats: number, x: number, y: number, tipY: number): FloorTable => ({
  table,
  seats,
  x: pct(x, FLOOR_IMAGE.width),
  y: pct(y, FLOOR_IMAGE.height),
  tipX: pct(x, FLOOR_IMAGE.width),
  tipY: pct(tipY, FLOOR_IMAGE.height),
  photo: `/counter/tables/${table}.jpg`,
});

export const FLOOR_TABLES: FloorTable[] = [
  at(1, 8, 1070, 653, 500),
  at(2, 8, 792, 920, 800),
  at(3, 8, 1498, 1081, 915),
  at(4, 8, 1958, 792, 640),
  at(5, 4, 2354, 984, 860),
];

export const FLOOR_SPOTS = {
  kitchen: { x: pct(1690, FLOOR_IMAGE.width), y: pct(236, FLOOR_IMAGE.height) },
  counter: { x: pct(470, FLOOR_IMAGE.width), y: pct(380, FLOOR_IMAGE.height) },
};

export const floorTable = (table: number) => FLOOR_TABLES.find((t) => t.table === table);

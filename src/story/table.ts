/**
 * What lies on the table, and where. Two networks: the reader (a plate for each of 128 lamps, then ten for the digits) and
 * the writer (512 lamps, then 27 for the letters). Both together are one tile of the plain. One unit is one dial of the
 * reader; the very first dial is at 0, 0.
 */
import { FIRST } from '../net/lesson';

/** The chapters, by what one sees in them. */
export const AT = { one: 0, three: 1, plate: 2, ten: 3, deep: 4, writer: 5, plain: 6 } as const;
/** How many dials are on the table in each of them. */
export const DIALS = [1, 3, 785, 7850, 101770, 226725, 175_000_000_000];
export const CHAPTERS = DIALS.length;

export const FRONT = 128;
export const DESK = 512;

/** Plates in rows, one lamp for each. */
export interface Grid {
  /** Middle of the first plate; steps to the next one in its row and to the next row; how many in a row, how many in all. */
  x: number;
  z: number;
  dx: number;
  dz: number;
  row: number;
  n: number;
  /** Cells across and down, their size, and how many of them have a dial. */
  across: number;
  down: number;
  unit: number;
  dials: number;
  /** How high its middle is, and how far it leans. */
  y: number;
  lean: number;
  /** Its lamp: how high, how far behind the middle of the plate, how large. */
  lamp: { y: number; z: number; r: number };
  /** Where its dials lie on their sheet: plates in a row there, and the first line. */
  sheet: { row: number; y: number };
}

/** Middle of the plate one starts with. */
export const HOME: [number, number] = [13.5, 14];
const G = 34;
const GZ = 35;
export const MID = HOME[0] + (7.5 - FIRST) * G;

/** Reader: front plates, last plates. Writer: front plates, last plates. A narrow screen gets the last ones in two rows. */
export function grids(tall: boolean): [Grid, Grid, Grid, Grid] {
  const k = tall ? 1.62 : 1;
  const back = HOME[1] - 7 * GZ - 78;
  const w = 756;
  return [
    { x: HOME[0] - FIRST * G, z: HOME[1], dx: G, dz: -GZ, row: 16, n: FRONT, across: 28, down: 29, unit: 1, dials: 785, y: 0, lean: 0, lamp: { y: 6.5, z: -14.2, r: 2.4 }, sheet: { row: 16, y: 0 } },
    tall
      ? { x: MID - 2 * 104, z: back - 128, dx: 104, dz: 116, row: 5, n: 10, across: 16, down: 9, unit: 2.6 * k, dials: 129, y: 17 * k, lean: 0.55, lamp: { y: 61 * k, z: -28 * k, r: 15 * k }, sheet: { row: 10, y: 232 } }
      : { x: MID - 4.5 * 54, z: back, dx: 54, dz: 60, row: 10, n: 10, across: 16, down: 9, unit: 2.6, dials: 129, y: 17, lean: 0.55, lamp: { y: 61, z: -28, r: 15 }, sheet: { row: 10, y: 232 } },
    { x: w - 7.5 * 32, z: 25.8, dx: 32, dz: -14, row: 16, n: DESK, across: 27, down: 9, unit: 1, dials: 217, y: 0, lean: 0, lamp: { y: 3.4, z: -5.6, r: 1.7 }, sheet: { row: 32, y: 0 } },
    tall
      ? { x: w - 6.5 * 36.5, z: -516, dx: 36.5, dz: 66, row: 14, n: 27, across: 32, down: 17, unit: 1, dials: 513, y: 6, lean: 0.55, lamp: { y: 34, z: -14, r: 14 }, sheet: { row: 27, y: 144 } }
      : { x: w - 13 * 19, z: -436, dx: 19, dz: 20, row: 27, n: 27, across: 32, down: 17, unit: 0.5, dials: 513, y: 3, lean: 0.55, lamp: { y: 17.5, z: -8, r: 7.4 }, sheet: { row: 27, y: 144 } },
  ];
}
export const SHEETS = [
  { w: 448, h: 241 },
  { w: 864, h: 161 },
];
/** Where plate j of a grid is. */
export const placeOf = (g: Grid, j: number): [number, number] => [g.x + (j % g.row) * g.dx, g.z + Math.floor(j / g.row) * g.dz];
/** Which texel of its sheet dial i of plate j has. */
export const texelOf = (g: Grid, j: number, i: number): [number, number] => [(j % g.sheet.row) * g.across + (i % g.across), g.sheet.y + Math.floor(j / g.sheet.row) * g.down + Math.floor(i / g.across)];

/** One tile of the plain: its left and rear edge, and its size. */
export const tile = (tall: boolean) => (tall ? { x: -136, z: 47 - 620, w: 1178, d: 620 } : { x: -136, z: 47 - 512, w: 1178, d: 512 });
export const PER_TILE = DIALS[AT.writer];
/** How the 175 billion are laid out: so many tiles across and deep, then one more row that ends in the middle of a tile. */
export function plain(tall: boolean) {
  const t = tile(tall);
  const all = Math.floor(DIALS[AT.plain] / PER_TILE);
  const across = 2 * Math.floor(Math.sqrt((all * (tall ? 0.85 : 1.5) * t.d) / t.w) / 2) + 1;
  const deep = 2 * Math.floor((Math.floor(all / across) - 1) / 2) + 1;
  // what is left goes into rows in front, filled from the left
  const left = all - across * deep;
  return { across, deep, extra: { rows: Math.floor(left / across), tiles: left % across, dials: DIALS[AT.plain] - all * PER_TILE } };
}

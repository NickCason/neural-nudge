/**
 * How everything stands on the table in each chapter, and halfway between two of them. One pull back leads from the first
 * dial to all the others; the number of dials that are there is the number on the screen, no more and no less.
 */
import { FIRST } from '../net/lesson';
import { between, fitAll, type Aim, type V3 } from '../view/camera';
import { Board, LAMP, PLATE } from '../view/scene';
import { AT, CHAPTERS, DESK, DIALS, FRONT, grids, HOME, MID, placeOf, plain, SHEETS, texelOf, tile, type Grid } from './table';

/** All plates of the reader; as many lamps, of which those with a digit come after the 128 small ones. */
export const PLATES = FRONT + 10;
export const SIGNED = FRONT;

function lay(b: Board, first: number, g: Grid, light: number) {
  for (let j = 0; j < g.n; j++) {
    const p = (first + j) * PLATE;
    const [u, v] = texelOf(g, j, 0);
    const [x, z] = placeOf(g, j);
    b.plates.set([x, g.y, z, g.unit, g.across, g.down, u, v, g.lean, 1, light, 0], p);
    b.lamps.set([x, g.lamp.y, z + g.lamp.z, g.lamp.r, 0, -1, 0, 0], (first + j) * LAMP);
    b.lampOf[first + j] = first + j;
  }
}
/** The reader: 101,770 dials. */
export function newReader(tall: boolean) {
  const [g, h] = grids(tall);
  const b = new Board(PLATES, PLATES, [{ count: g.n, across: g.across, down: g.down }, { count: h.n, across: h.across, down: h.down }], { ...SHEETS[0], lights: 785, rows: 2 });
  lay(b, 0, g, 0);
  lay(b, FRONT, h, 1);
  return b;
}
/** The writer: 124,955 dials. */
export function newWriter(tall: boolean) {
  const [, , g, h] = grids(tall);
  const n = g.n + h.n;
  const b = new Board(n, n, [{ count: g.n, across: g.across, down: g.down }, { count: h.n, across: h.across, down: h.down }], { ...SHEETS[1], lights: 513, rows: 2 });
  lay(b, 0, g, 0);
  lay(b, DESK, h, 1);
  for (let j = 0; j < h.n; j++) b.lamps[(DESK + j) * LAMP + 5] = 10 + j;
  return b;
}
/** Where dial i of plate j of the reader lies on its sheet. */
export const onSheet = (j: number, i: number) => (j < FRONT ? (Math.floor(j / 16) * 29 + Math.floor(i / 28)) * 448 + (j % 16) * 28 + (i % 28) : (232 + (i >> 4)) * 448 + (j - FRONT) * 16 + (i & 15));

/** The plates in the order in which they are filled: the first one, the others of the reader, then the writer's. */
const START = new Float64Array(PLATES);
export const SIZE = Array.from({ length: PLATES }, (_, j) => (j < FRONT ? 785 : 129));
[FIRST, ...Array.from({ length: PLATES }, (_, j) => j).filter((j) => j !== FIRST)].reduce((n, j) => ((START[j] = n), n + SIZE[j]), 0);
/** How many of plate j's dials are there when there are n in all. */
export const share = (j: number, n: number) => Math.max(0, Math.min(SIZE[j], n - START[j]));
export const shareOfWriter = (j: number, n: number) => (j < DESK ? Math.max(0, Math.min(217, n - DIALS[AT.deep] - j * 217)) : Math.max(0, Math.min(513, n - DIALS[AT.deep] - DESK * 217 - (j - DESK) * 513)));

/** How the reader stands in a chapter. */
export interface Pose {
  /** Every plate: middle x, y, z, size of a cell, how far it leans. */
  plates: Float32Array;
  /** Every lamp: middle x, y, z, radius. */
  lamps: Float32Array;
  /** Middle x, z, half its size, how visible. */
  pad: [number, number, number, number];
  gain: number;
  threads: number;
  aim: Aim;
}
export type Part = [number, number, number, number];

const G = 34;
const ball = (x: number, y: number, z: number, r: number): V3[] => [[x - r, y, z], [x + r, y, z], [x, y + r, z], [x, y - r, z]];
const square = (x: number, z: number, a: number, b = a, y = 0): V3[] => [[x - a, y, z - b], [x + a, y, z - b], [x - a, y, z + b], [x + a, y, z + b]];

/** `part` is the part of the screen that is free for it: left, top, right, bottom, 0 to 1. */
export function pose(chapter: number, w: number, h: number, part: Part): Pose {
  const tall = w < h;
  const free = ((part[2] - part[0]) * w) / ((part[3] - part[1]) * h);
  const [front, last, desk, letters] = grids(tall);
  const plates = new Float32Array(PLATES * 5);
  const lamps = new Float32Array(PLATES * 4);
  const [X, Z] = HOME; // the middle of the first plate; its first dial is at 0, 0
  let pad: Pose['pad'] = [X - 38, Z - 0.5, 14, 0];
  let see: V3[] = [];
  let how = { el: 40, az: 0, fov: 34 };
  let [gain, threads] = [1, 0.5];
  const lamp = (j: number, x: number, y: number, z: number, r: number) => lamps.set([x, y, z, r], j * 4);

  // Whatever is not there yet waits where it will be.
  for (const [first, g] of [[0, front], [FRONT, last]] as [number, Grid][])
    for (let j = 0; j < g.n; j++) {
      const [x, z] = placeOf(g, j);
      plates.set([x, g.y, z, g.unit, g.lean], (first + j) * 5);
      lamp(first + j, x, g.lamp.y, z + g.lamp.z, g.lamp.r);
    }

  if (chapter < AT.plate) {
    const [x, r, y, z] = chapter === AT.one ? [0, 0.235, 0.82, -0.62] : [1, 0.31, 1.06, -0.86];
    lamp(SIGNED + FIRST, x, y, z, r);
    see = [...square(0, 0, 0.5), ...(chapter ? square(2, 0, 0.5) : []), ...ball(x, y, z, r * 1.32)];
    how = { el: chapter ? 41 : 40, az: 0, fov: 32 };
  } else if (chapter === AT.plate) {
    lamp(SIGNED + FIRST, X, 11, Z - 22, 4.6);
    pad = tall ? [X, Z + 14.5 + 6 + 12, 12, 1] : [X - 38, Z - 0.5, 14, 1];
    see = [...square(X, Z, 15.6, 16.1), ...ball(X, 11, Z - 22, 6), ...square(pad[0], pad[1], pad[2] + 0.6)];
    how = { el: tall ? 54 : 47, az: 0, fov: 34 };
    gain = 11;
  } else if (chapter === AT.ten) {
    const below = free < 1.5; // the pad lies in front of the plates, or beside them where there is more room
    for (let d = 0; d < 10; d++) {
      const [x, z] = [X + ((d % 5) - 3) * G, Z + Math.floor(d / 5) * (tall ? 52 : 55)];
      plates.set([x, 0, z, 1, 0], d * 5);
      lamp(SIGNED + d, x, 11, z - 23, 6.4);
      see.push(...square(x, z, 15.6, 16.1), ...ball(x, 11, z - 23, 6.4));
    }
    const half = tall ? 50 : 40;
    pad = below ? [X - G, Z + (tall ? 52 : 55) + 16 + 9 + half, half, 1] : [X - 3 * G - 16 - 12 - 38, Z + 55 + 15 - 38, 38, 1];
    see.push(...square(pad[0], pad[1], pad[2] + 1));
    how = { el: tall ? 58 : 54, az: 0, fov: 34 };
    gain = 5.5;
  } else {
    pad = tall ? [MID, Z + 16 + 18 + 118, 118, 1] : [MID - 8 * G - 16 - 56, Z + 15.5 - 56, 56, 1];
    gain = 3.4;
    if (chapter === AT.deep) {
      see = [...square(MID, Z - 3.5 * 35, 8 * G - 1, 4 * 35 - 1), ...square(pad[0], pad[1], pad[2] + 1)];
      for (let d = 0; d < 10; d++) see.push(...ball(lamps[(SIGNED + d) * 4], lamps[(SIGNED + d) * 4 + 1], lamps[(SIGNED + d) * 4 + 2], lamps[(SIGNED + d) * 4 + 3] * 1.15));
      how = { el: tall ? 57 : 40, az: 0, fov: 34 };
    } else if (chapter === AT.writer) {
      see = [...square(desk.x + 7.5 * 32, desk.z - 15.5 * 14, 8 * 32, 16 * 14)];
      for (const j of [0, letters.row - 1]) see.push(...ball(placeOf(letters, j)[0], letters.lamp.y, placeOf(letters, j)[1] + letters.lamp.z, letters.lamp.r * 1.2));
      how = { el: tall ? 57 : 44, az: 0, fov: 34 };
    } else {
      const t = tile(tall);
      const p = plain(tall);
      const [a, b] = [(p.across * t.w) / 2, (p.deep * t.d) / 2];
      see = square(t.x + t.w / 2, t.z + t.d / 2, a, b);
      how = { el: tall ? 48 : 23, az: 0, fov: 38 };
    }
  }
  return { plates, lamps, pad, gain, threads, aim: fitAll(see, part, how, w, h) };
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** By the same factor in every moment. */
const grow = (a: number, b: number, t: number) => a * (b / a) ** t;
export const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** How many dials there are on the way from one chapter to the next. */
export function dialsAt(s: number): number {
  const c = Math.min(CHAPTERS - 2, Math.floor(s));
  return Math.round(DIALS[c] * (DIALS[c + 1] / DIALS[c]) ** (s - c));
}
/** Where the camera is at any moment of the way. */
export function aimAt(all: Pose[], s: number): Aim {
  const c = Math.min(CHAPTERS - 2, Math.floor(s));
  const t = s - c;
  const [a, b] = [all[c].aim, all[c + 1].aim];
  if (t <= 0) return a;
  const m = between(a, b, t);
  // from the reader to the writer it goes over the table, not along it
  if (c === AT.deep) m.dist *= 1 + 0.35 * Math.sin(Math.PI * t);
  return m;
}

/** Between two chapters: writes into the board how the reader stands. Returns where the pad is. */
export function stand(b: Board, all: Pose[], s: number, dials: number): Pose['pad'] {
  const c = Math.min(AT.deep - 1, Math.floor(s));
  const t = Math.min(1, s - c);
  const [p, q] = [all[c], all[c + 1]];
  for (let j = 0; j < PLATES; j++) {
    for (let k = 0; k < 4; k++) b.plates[j * PLATE + k] = mix(p.plates[j * 5 + k], q.plates[j * 5 + k], smooth(t));
    b.plates[j * PLATE + 8] = mix(p.plates[j * 5 + 4], q.plates[j * 5 + 4], t);
    b.plates[j * PLATE + 11] = share(j, dials);
  }
  for (let j = 0; j < PLATES; j++) {
    const [i, o] = [j * 4, j * LAMP];
    const [ra, rb] = [p.lamps[i + 3], q.lamps[i + 3]];
    const r = grow(ra, rb, t);
    const k = Math.abs(rb / ra - 1) < 0.02 ? smooth(t) : (r - ra) / (rb - ra);
    for (let n = 0; n < 3; n++) b.lamps[o + n] = mix(p.lamps[i + n], q.lamps[i + n], k);
    b.lamps[o + 3] = r;
  }
  b.gain = grow(p.gain, q.gain, t);
  b.threads = mix(p.threads, q.threads, t);
  const [a, z] = [p.pad, q.pad];
  if (a[3] === 0) return [z[0], z[1], z[2], smooth((t - 0.45) / 0.55) * z[3]];
  // the pad makes room before new plates come
  const k = c === AT.plate ? smooth(t / 0.4) : smooth(t);
  return [mix(a[0], z[0], k), mix(a[1], z[1], k), grow(a[2], z[2], t), mix(a[3], z[3], t)];
}

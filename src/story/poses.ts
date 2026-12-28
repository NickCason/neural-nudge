/**
 * How everything stands on the table in each chapter, and halfway between two of them. One pull back leads from the first
 * dial to all the others; the number of dials that are there is the number on the screen, no more and no less.
 */
import { between, fitAll, type Aim, type V3 } from '../view/camera';
import { Board, LAMP, PLATE } from '../view/scene';

/** The plate one starts with. Its first dial is the very first one; later it is the plate for the 3. */
export const FIRST = 3;
/** 128 plates with a dial under every point of the picture, then ten with a dial for each of the 128 lamps before them. */
export const FRONT = 128;
export const PLATES = FRONT + 10;
/** The lamps that bear a digit come after the 128 small ones. */
export const SIGNED = FRONT;
export const DIALS = [1, 3, 785, 7850, 101770];
export const CHAPTERS = DIALS.length;

export const newBoard = () => {
  const b = new Board(PLATES, PLATES, [{ count: FRONT, across: 28, down: 29 }, { count: 10, across: 16, down: 9 }], { w: 448, h: 241, lights: 785, rows: 2 });
  for (let j = 0; j < PLATES; j++) {
    const p = j * PLATE;
    b.plates[p + 6] = j < FRONT ? (j % 16) * 28 : (j - FRONT) * 16;
    b.plates[p + 7] = j < FRONT ? Math.floor(j / 16) * 29 : 232;
    b.plates[p + 10] = j < FRONT ? 0 : 1;
  }
  return b;
};
/** Where dial i of plate j lies on the sheet. */
export const onSheet = (j: number, i: number) => (j < FRONT ? (Math.floor(j / 16) * 29 + Math.floor(i / 28)) * 448 + (j % 16) * 28 + (i % 28) : (232 + (i >> 4)) * 448 + (j - FRONT) * 16 + (i & 15));

/** The plates in the order in which they are filled. */
const ORDER = [FIRST, ...Array.from({ length: PLATES }, (_, j) => j).filter((j) => j !== FIRST)];
const START = new Float64Array(PLATES);
const SIZE = Array.from({ length: PLATES }, (_, j) => (j < FRONT ? 785 : 129));
ORDER.reduce((n, j) => ((START[j] = n), n + SIZE[j]), 0);
/** How many of plate j's dials are there when there are n in all. */
export const share = (j: number, n: number) => Math.max(0, Math.min(SIZE[j], n - START[j]));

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
const GZ = 35;
const ball = (x: number, y: number, z: number, r: number): V3[] => [[x - r, y, z], [x + r, y, z], [x, y + r, z], [x, y - r, z]];
const square = (x: number, z: number, a: number, b = a, y = 0): V3[] => [[x - a, y, z - b], [x + a, y, z - b], [x - a, y, z + b], [x + a, y, z + b]];

/** `part` is the part of the screen that is free for it: left, top, right, bottom, 0 to 1. */
export function pose(chapter: number, w: number, h: number, part: Part): Pose {
  const tall = w < h;
  const free = ((part[2] - part[0]) * w) / ((part[3] - part[1]) * h);
  const plates = new Float32Array(PLATES * 5);
  const lamps = new Float32Array(PLATES * 4);
  const [X, Z] = [13.5, 14]; // the middle of the first plate; its first dial is at 0, 0
  let pad: Pose['pad'] = [X - 38, Z - 0.5, 14, 0];
  let see: V3[] = [];
  let how = { el: 40, az: 0, fov: 34 };
  let [gain, threads] = [1, 0.5];
  const plate = (j: number, x: number, z: number) => plates.set([x, 0, z, 1, 0], j * 5);
  const lamp = (j: number, x: number, y: number, z: number, r: number) => lamps.set([x, y, z, r], j * 4);

  // Whatever is not there yet waits where it will be.
  const [cols, rows] = [16, 8];
  for (let j = 0; j < FRONT; j++) {
    const [x, z] = [X + ((j % cols) - 3) * G, Z - Math.floor(j / cols) * GZ];
    plate(j, x, z);
    lamp(j, x, 6.5, z - 14.2, 2.4);
  }
  const mid = X + (cols / 2 - 3.5) * G;
  const back = Z - (rows - 1) * GZ - 78;
  for (let d = 0; d < 10; d++) {
    // a narrow screen shows the last ten in two rows, and larger
    const k = tall ? 1.62 : 1;
    const x = tall ? mid + ((d % 5) - 2) * 104 : mid + (d - 4.5) * 54;
    const z = back - (tall ? (d < 5 ? 116 : 0) + 12 : 0);
    plates.set([x, 17 * k, z, 2.6 * k, 0.55], (FRONT + d) * 5);
    lamp(SIGNED + d, x, 61 * k, z - 28 * k, 15 * k);
  }

  if (chapter < 2) {
    const [x, r, y, z] = chapter === 0 ? [0, 0.235, 0.82, -0.62] : [1, 0.31, 1.06, -0.86];
    lamp(SIGNED + FIRST, x, y, z, r);
    see = [...square(0, 0, 0.5), ...(chapter ? square(2, 0, 0.5) : []), ...ball(x, y, z, r * 1.32)];
    how = { el: chapter ? 41 : 40, az: 0, fov: 32 };
    gain = 1;
  } else if (chapter === 2) {
    lamp(SIGNED + FIRST, X, 11, Z - 22, 4.6);
    pad = tall ? [X, Z + 14.5 + 6 + 12, 12, 1] : [X - 38, Z - 0.5, 14, 1];
    see = [...square(X, Z, 15.6, 16.1), ...ball(X, 11, Z - 22, 6), ...square(pad[0], pad[1], pad[2] + 0.6)];
    how = { el: tall ? 54 : 47, az: 0, fov: 34 };
    [gain, threads] = [11, 0.5];
  } else if (chapter === 3) {
    const below = free < 1.5; // the pad lies in front of the plates, or beside them where there is more room
    for (let d = 0; d < 10; d++) {
      const [x, z] = [X + ((d % 5) - 3) * G, Z + Math.floor(d / 5) * (tall ? 52 : 55)];
      plate(d, x, z);
      lamp(SIGNED + d, x, 11, z - 23, 6.4);
      see.push(...square(x, z, 15.6, 16.1), ...ball(x, 11, z - 23, 6.4));
    }
    const half = tall ? 50 : 40;
    pad = below ? [X - G, Z + (tall ? 52 : 55) + 16 + 9 + half, half, 1] : [X - 3 * G - 16 - 12 - 38, Z + 55 + 15 - 38, 38, 1];
    see.push(...square(pad[0], pad[1], pad[2] + 1));
    how = { el: tall ? 58 : 54, az: 0, fov: 34 };
    [gain, threads] = [5.5, 0.5];
  } else {
    pad = tall ? [mid, Z + 16 + 18 + 118, 118, 1] : [mid - 8 * G - 16 - 56, Z + 15.5 - 56, 56, 1];
    see = [...square(mid, Z - ((rows - 1) / 2) * GZ, (cols / 2) * G - 1, (rows / 2) * GZ - 1), ...square(pad[0], pad[1], pad[2] + 1)];
    for (let d = 0; d < 10; d++) see.push(...ball(lamps[(SIGNED + d) * 4], lamps[(SIGNED + d) * 4 + 1], lamps[(SIGNED + d) * 4 + 2], lamps[(SIGNED + d) * 4 + 3] * 1.15));
    how = { el: tall ? 57 : 40, az: 0, fov: 34 };
    [gain, threads] = [3.4, 0.5];
  }
  return { plates, lamps, pad, gain, threads, aim: fitAll(see, part, how, w, h) };
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** By the same factor in every moment. */
const grow = (a: number, b: number, t: number) => a * (b / a) ** t;
export const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** Between two chapters: writes into the board how everything stands, and says how the camera does. */
export function stand(b: Board, p: Pose, q: Pose, t: number, dials: number): { aim: Aim; pad: Pose['pad'] } {
  for (let j = 0; j < PLATES; j++) {
    const there = share(j, dials);
    for (let k = 0; k < 4; k++) b.plates[j * PLATE + k] = mix(p.plates[j * 5 + k], q.plates[j * 5 + k], smooth(t));
    b.plates[j * PLATE + 8] = mix(p.plates[j * 5 + 4], q.plates[j * 5 + 4], t);
    b.plates[j * PLATE + 11] = there;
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
  const half = grow(a[2], z[2], t);
  const pad: Pose['pad'] = a[3] === 0 ? [z[0], z[1], z[2], smooth((t - 0.45) / 0.55) * z[3]] : [mix(a[0], z[0], smooth(t)), mix(a[1], z[1], smooth(t)), half, mix(a[3], z[3], t)];
  return { aim: between(p.aim, q.aim, t), pad };
}

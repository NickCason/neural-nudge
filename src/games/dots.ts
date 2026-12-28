/**
 * Two dots: make the ten plates say a digit that nobody has written. A dot is as large as a fingertip and lies where the
 * finger puts it; its light falls straight through the dials below, nothing is centred or enlarged. Because a lamp only
 * adds up, it can be said for every dot what it gave.
 */
import type { Net } from '../net/net';

/** The pad: 28 cells across, one for every dial of a plate, and five points of ink to a cell. */
const CELLS = 28;
export const INK = CELLS * 5;
/** The radius of a dot, in cells. */
export const R = 2.2;
/** The lamp has to be as bright as its ring, and no other one may be: then two dots are the answer for most digits. */
export const ENOUGH = 0.995;
/** More dots than this would be writing. */
export const MOST = 9;
/** A place on the pad, in cells from its left and rear edge. */
export type Spot = [number, number];
/** The digits, those first that are easily said. */
export const ORDER = [4, 7, 1, 9, 2, 5, 0, 6, 3, 8];

/** The ink of one dot: point by point, how dark it gets there. */
function stamp([x, y]: Spot, put: (at: number, v: number) => void) {
  const [X, Y, reach] = [x * 5, y * 5, R * 5 + 2];
  for (let j = Math.max(0, Math.floor(Y - reach)); j < Math.min(INK, Y + reach); j++)
    for (let i = Math.max(0, Math.floor(X - reach)); i < Math.min(INK, X + reach); i++) {
      const v = (R * 5 + 1.3 - Math.hypot(i + 0.5 - X, j + 0.5 - Y)) / 2.6;
      if (v > 0) put(j * INK + i, Math.min(1, v));
    }
}
/** The dial below a point of ink. */
const cell = (at: number) => Math.floor(at / INK / 5) * CELLS + Math.floor((at % INK) / 5);

export class Dots {
  at: Spot[] = [];
  /** The light that falls on the 784 dials of a plate, and what every single dot has to do with it. */
  readonly light = new Float32Array(784);
  private share = new Float32Array(784 * MOST);
  private whose = new Int8Array(INK * INK);

  /** Draws them: onto the pad, and as light. */
  draw(pen: Float32Array) {
    const { at, light, share, whose } = this;
    pen.fill(0);
    light.fill(0);
    share.fill(0);
    at.forEach((spot, n) =>
      stamp(spot, (i, v) => {
        if (v <= pen[i]) return; // where two dots overlap, it is as bright as the brighter one
        pen[i] = v;
        whose[i] = n;
      }),
    );
    for (let i = 0; i < pen.length; i++) {
      if (!pen[i]) continue;
      light[cell(i)] += pen[i] / 25;
      share[whose[i] * 784 + cell(i)] += pen[i] / 25;
    }
  }
  /** What every dot gives a lamp of `net`, and what the lamp's own dial adds. All of it together is the lamp's sum. */
  parts(net: Net, lamp: number): { dots: number[]; own: number } {
    const { dials } = net.layers[0];
    const row = lamp * 785;
    return { dots: this.at.map((_, n) => this.share.subarray(n * 784, (n + 1) * 784).reduce((s, v, i) => s + v * dials[row + i], 0)), own: dials[row + 784] };
  }
  /** The dot under a finger, or -1. */
  under(x: number, y: number, reach = R * 1.15): number {
    let best = -1;
    let near = reach;
    this.at.forEach(([a, b], n) => {
      const d = Math.hypot(a - x, b - y);
      if (d < near) [near, best] = [d, n];
    });
    return best;
  }
}

/** Do lamps with these sums say `t`? Then its lamp is bright enough, and no other one is as bright. */
export function says(sums: ArrayLike<number>, t: number): boolean {
  for (let j = 0; j < 10; j++) if (j !== t && Math.min(1, sums[j]) >= Math.min(1, sums[t])) return false;
  return sums[t] >= ENOUGH;
}

/** All places for a dot, so many cells apart, and what a dot gives each of the ten lamps there: ten numbers a place. */
function places(dials: Float32Array, step: number): { spots: Spot[]; gives: Float32Array } {
  const spots: Spot[] = [];
  for (let y = 2.5; y < 26; y += step) for (let x = 2.5; x < 26; x += step) spots.push([x, y]);
  // A dot leaves the same mark wherever it is put, apart from where in its cell its middle lies: so few marks are enough.
  const marks = new Map<number, { dx: number; dy: number; v: number }[]>();
  const mark = (x: number, y: number) => {
    const [fx, fy] = [x % 1, y % 1];
    const key = fx * 64 + fy;
    let m = marks.get(key);
    if (!m) {
      const sum = new Map<number, number>();
      stamp([14 + fx, 14 + fy], (i, v) => sum.set(cell(i), (sum.get(cell(i)) ?? 0) + v / 25));
      m = [...sum].map(([c, v]) => ({ dx: (c % CELLS) - 14, dy: Math.floor(c / CELLS) - 14, v }));
      marks.set(key, m);
    }
    return m;
  };
  const gives = new Float32Array(spots.length * 10);
  spots.forEach(([x, y], n) => {
    for (const { dx, dy, v } of mark(x, y)) {
      const [a, b] = [Math.floor(x) + dx, Math.floor(y) + dy];
      if (a < 0 || b < 0 || a >= CELLS || b >= CELLS) continue;
      for (let j = 0; j < 10; j++) gives[n * 10 + j] += v * dials[j * 785 + b * CELLS + a];
    }
  });
  return { spots, gives };
}

/**
 * Looks for the shortest way to make these ten plates say `t`: every place for one dot, every pair of places, then the most
 * promising pairs with every third and fourth place. Null if four are not enough.
 */
export function shortest(net: Net, t: number): Spot[] | null {
  const { dials } = net.layers[0];
  type Way = { dots: Spot[]; last: number; sums: Float32Array; lead: number };
  const own = Float32Array.from({ length: 10 }, (_, j) => dials[j * 785 + 784]);
  const coarse = places(dials, 1);
  let from: Way[] = [{ dots: [], last: -1, sums: own, lead: 0 }];
  for (let n = 1; n <= 4; n++) {
    const { spots, gives } = n === 1 ? places(dials, 0.5) : coarse;
    let found: Way | null = null;
    let next: Way[] = [];
    let least = -Infinity;
    for (const w of from) {
      const { sums, dots } = w;
      // two dots are the same pair in either order
      for (let k = n === 2 ? w.last + 1 : 0; k < spots.length; k++) {
        const mine = sums[t] + gives[k * 10 + t];
        let other = 0;
        for (let j = 0; j < 10; j++) {
          const v = sums[j] + gives[k * 10 + j];
          if (j !== t && v > other) other = v;
        }
        const lead = (mine < 1 ? mine : 1) - other;
        const done = lead > 0 && mine >= ENOUGH;
        if (done ? found && lead <= found.lead : found || lead <= least) continue;
        const [x, y] = spots[k];
        if (dots.some(([a, b]) => (a - x) ** 2 + (b - y) ** 2 < 4 * R * R)) continue;
        const way: Way = { dots: [...dots, spots[k]], last: k, sums: sums.map((v, j) => v + gives[k * 10 + j]), lead };
        if (done) found = way;
        else if (next.push(way) >= 1200) {
          next = next.sort((a, b) => b.lead - a.lead).slice(0, 300);
          least = next[299].lead;
        }
      }
    }
    if (found) return found.dots;
    // for two dots every pair is tried; after that only the best are taken further
    from = n === 1 ? coarse.spots.map((spot, k) => ({ dots: [spot], last: k, sums: own.map((v, j) => v + coarse.gives[k * 10 + j]), lead: 0 })) : next.sort((a, b) => b.lead - a.lead).slice(0, 120);
  }
  return null;
}

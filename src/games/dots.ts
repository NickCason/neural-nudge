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
export const R = 2.6;
/** So much light the lamp needs; and it has to be the brightest. */
export const ENOUGH = 0.8;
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

/**
 * Looks for the shortest way to make these ten plates say `t`: every place for one dot, every pair of places, then the most
 * promising pairs with every third and fourth place. Null if four are not enough.
 */
export function shortest(net: Net, t: number): Spot[] | null {
  const { dials } = net.layers[0];
  const give = (spot: Spot) => {
    const v = new Float32Array(10);
    stamp(spot, (i, w) => {
      const c = cell(i);
      for (let j = 0; j < 10; j++) v[j] += (w / 25) * dials[j * 785 + c];
    });
    return v;
  };
  type Way = { dots: Spot[]; sums: Float32Array; lead: number };
  const places = (step: number) => {
    const all: { spot: Spot; gives: Float32Array }[] = [];
    for (let y = 2.5; y < 26; y += step) for (let x = 2.5; x < 26; x += step) all.push({ spot: [x, y], gives: give([x, y]) });
    return all;
  };
  const coarse = places(1);
  let from: Way[] = [{ dots: [], sums: Float32Array.from({ length: 10 }, (_, j) => dials[j * 785 + 784]), lead: 0 }];
  for (let n = 1; n <= 4; n++) {
    let found: Way | null = null;
    let next: Way[] = [];
    let least = -Infinity;
    for (const w of from)
      for (const { spot, gives } of n === 1 ? places(0.5) : coarse) {
        const far = w.dots.every(([a, b]) => Math.hypot(a - spot[0], b - spot[1]) >= 2 * R);
        if (!far) continue;
        let other = 0;
        for (let j = 0; j < 10; j++) if (j !== t) other = Math.max(other, w.sums[j] + gives[j]);
        const lead = Math.min(1, w.sums[t] + gives[t]) - other;
        const done = lead > 0 && w.sums[t] + gives[t] >= ENOUGH;
        if (done ? found && lead <= found.lead : found || lead <= least) continue;
        const way = { dots: [...w.dots, spot], sums: w.sums.map((v, j) => v + gives[j]), lead };
        if (done) found = way;
        else if (next.push(way) >= 1200) {
          next = next.sort((a, b) => b.lead - a.lead).slice(0, 300);
          least = next[299].lead;
        }
      }
    if (found) return found.dots;
    // for two dots every pair is tried; after that only the best are taken further
    from = n === 1 ? coarse.map(({ spot, gives }) => ({ dots: [spot], sums: from[0].sums.map((v, j) => v + gives[j]), lead: 0 })) : next.sort((a, b) => b.lead - a.lead).slice(0, 120);
  }
  return null;
}

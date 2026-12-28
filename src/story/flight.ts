/** Over the plain: which dial lies under a finger, what it is set to, and the way down to it. */
import { type Aim, between, type V3 } from '../view/camera';
import { VARIANTS } from '../view/plain';
import { type Grid, placeOf, tile } from './table';

/** One dial of the 175 billion. */
export interface Place {
  /** Which copy, counted from the first one. */
  copy: [number, number];
  grid: number;
  plate: number;
  dial: number;
  /** Where it lies in its tile, and how large it is. */
  x: number;
  z: number;
  unit: number;
}
/** The dial closest to a place of a tile. */
export function closest(gs: Grid[], copy: [number, number], x: number, z: number): Place {
  let best: Place | null = null;
  let far = Infinity;
  gs.forEach((g, grid) => {
    const col = Math.max(0, Math.min(g.row - 1, Math.round((x - g.x) / g.dx)));
    const line = Math.max(0, Math.min(Math.ceil(g.n / g.row) - 1, Math.round((z - g.z) / g.dz)));
    const plate = Math.min(g.n - 1, line * g.row + col);
    const [px, pz] = placeOf(g, plate);
    const lines = Math.ceil(g.dials / g.across);
    const i = Math.max(0, Math.min(g.across - 1, Math.floor((x - px) / g.unit + g.across / 2)));
    const j = Math.max(0, Math.min(lines - 1, Math.floor((z - pz) / g.unit + g.down / 2)));
    const dial = Math.min(g.dials - 1, j * g.across + i);
    const at = [px + ((dial % g.across) + 0.5 - g.across / 2) * g.unit, pz + (Math.floor(dial / g.across) + 0.5 - g.down / 2) * g.unit];
    const d = Math.hypot(at[0] - x, at[1] - z);
    if (d < far) [far, best] = [d, { copy, grid, plate, dial, x: at[0], z: at[1], unit: g.unit }];
  });
  return best!;
}

/** The same shuffling as in the shader, so that both know which picture lies under which copy. */
const stir = (a: number) => {
  a = Math.imul(a ^ (a >>> 16), 0x45d9f3b) >>> 0;
  a = Math.imul(a ^ (a >>> 16), 0x45d9f3b) >>> 0;
  return (a ^ (a >>> 16)) >>> 0;
};
export function variantOf(copy: [number, number], time: number): number {
  const id = stir((Math.imul(copy[0], 73856093) ^ Math.imul(copy[1], 19349663)) >>> 0);
  const n = time * (0.17 + (0.12 * ((id >>> 10) & 255)) / 256) + ((id & 1023) / 1024) * 7;
  return stir((id + Math.floor(n)) >>> 0) % VARIANTS;
}

/** The camera counts from the copy under the visitor: far from the first one, numbers would get too coarse for a single dial. */
export function seenFrom(a: Aim, from: [number, number], to: [number, number], tall: boolean): Aim {
  const t = tile(tall);
  const at: V3 = [a.at[0] + (from[0] - to[0]) * t.w, a.at[1], a.at[2] + (from[1] - to[1]) * t.d];
  return { ...a, at };
}
/** Down from one place and up to another, or straight if one is far above the other. */
export function way(a: Aim, b: Aim, t: number): Aim {
  const gap = Math.hypot(a.at[0] - b.at[0], a.at[2] - b.at[2]);
  const top = gap * 1.6;
  if (top <= Math.max(a.dist, b.dist) * 1.5) return between(a, b, t);
  const high: Aim = { ...b, at: [(a.at[0] + b.at[0]) / 2, 0, (a.at[2] + b.at[2]) / 2], dist: top, el: Math.max(a.el, 40), shift: [(a.shift[0] + b.shift[0]) / 2, (a.shift[1] + b.shift[1]) / 2] };
  const up = Math.log(top / a.dist);
  const down = Math.log(top / b.dist);
  const m = up / (up + down);
  return t < m ? between(a, high, t / m) : between(high, b, (t - m) / (1 - m));
}

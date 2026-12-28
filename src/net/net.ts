/**
 * The whole of it, in three words: multiply, add, nudge.
 *
 * Light comes from below. Every dial lets a part of its light through: MULTIPLY. A lamp gathers what comes through its
 * dials: ADD. A lamp cannot be darker than dark, and not brighter than full. If a lamp at the end is too dark or too
 * bright, every dial that had light on it turns a hair in the direction that would have helped: NUDGE. The lamps before
 * the last ones are told by those they feed how much brighter or darker they should have been, in the same way.
 *
 * There is no other formula in here, not even a hidden one: what the screen shows is what is worked out.
 *
 * A layer of `lamps` lamps with `lights` lights each has lamps * (lights + 1) dials: for each lamp one dial for every
 * light, and a last one, its own, under a light that is always on. That one says how easily the lamp comes on by itself.
 */
export interface Layer {
  lights: number;
  lamps: number;
  /** Row after row: the dials of lamp 0, then those of lamp 1 ... */
  dials: Float32Array;
}

/** Between dark and full. */
export const lamp = (sum: number) => (sum <= 0 ? 0 : sum >= 1 ? 1 : sum);

export function dice(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Net {
  readonly layers: Layer[];
  /** What came together in every lamp, layer by layer. */
  readonly sums: Float32Array[];
  /** How bright that makes it, 0 to 1. */
  readonly glow: Float32Array[];
  /** After a nudge: how much brighter (or, below zero, darker) each lamp should have been. */
  readonly gap: Float32Array[];
  /** The lights that are on: which ones, and how bright. Nobody has to look at the dark ones. */
  private which: Uint16Array;
  private bright: Float32Array;
  private on = 0;

  /** `on` is how many of its lights are usually on: the more, the closer to zero its dials start. */
  constructor(readonly sizes: number[], seed = 1, on = 110) {
    const r = dice(seed);
    this.layers = sizes.slice(1).map((lamps, l) => {
      const lights = sizes[l];
      const dials = new Float32Array(lamps * (lights + 1));
      // One layer can start with every dial at zero. Lamps that feed lamps need a little disorder, or they would all learn the same.
      if (sizes.length > 2) {
        const k = l === 0 ? 0.36 / Math.sqrt(on) : 0.3 / Math.sqrt(lights);
        for (let j = 0; j < lamps; j++) for (let i = 0; i < lights; i++) dials[j * (lights + 1) + i] = (r() + r() + r() - 1.5) * 1.4 * k;
      }
      return { lights, lamps, dials };
    });
    const each = () => sizes.slice(1).map((n) => new Float32Array(n));
    this.sums = each();
    this.glow = each();
    this.gap = each();
    this.which = new Uint16Array(sizes[0]);
    this.bright = new Float32Array(sizes[0]);
  }
  get count(): number {
    return this.layers.reduce((n, l) => n + l.dials.length, 0);
  }

  /** Light goes through, from the picture to the last lamps. */
  look(which: ArrayLike<number>, bright: ArrayLike<number>, on = which.length): Float32Array {
    this.on = on;
    for (let k = 0; k < on; k++) {
      this.which[k] = which[k];
      this.bright[k] = bright[k];
    }
    const { layers, glow, sums } = this;
    for (let l = 0; l < layers.length; l++) {
      const { lights, lamps, dials } = layers[l];
      const from = l ? glow[l - 1] : this.bright;
      for (let j = 0; j < lamps; j++) {
        const row = j * (lights + 1);
        let sum = dials[row + lights];
        if (l === 0) for (let k = 0; k < on; k++) sum += dials[row + this.which[k]] * from[k];
        else for (let i = 0; i < lights; i++) sum += dials[row + i] * from[i];
        sums[l][j] = sum;
        glow[l][j] = lamp(sum);
      }
    }
    return glow[layers.length - 1];
  }
  /** The brightest of the last lamps, or -1 if all of them stay dark. */
  get says(): number {
    const s = this.sums[this.layers.length - 1];
    let best = 0;
    for (let j = 1; j < s.length; j++) if (s[j] > s[best]) best = j;
    return s[best] > 0 ? best : -1;
  }

  /**
   * One nudge, after a look. `wish` says how bright each of the last lamps should have been; a single number means: this
   * lamp full, all others dark. Every dial turns by step x (what its lamp was short of) x (the light it had).
   */
  nudge(wish: number | ArrayLike<number>, step: number) {
    const { layers, glow, sums, gap } = this;
    const L = layers.length - 1;
    for (let j = 0; j < gap[L].length; j++) gap[L][j] = (typeof wish === 'number' ? (j === wish ? 1 : 0) : wish[j]) - glow[L][j];
    for (let l = L; l > 0; l--) {
      const { lights, lamps, dials } = layers[l];
      const g = gap[l - 1];
      g.fill(0);
      for (let j = 0; j < lamps; j++) {
        const e = gap[l][j];
        if (e === 0) continue;
        const row = j * (lights + 1);
        for (let i = 0; i < lights; i++) g[i] += dials[row + i] * e;
      }
      // A lamp that is dark, or full, would not change by a hair's turn: its dials are left alone.
      for (let i = 0; i < lights; i++) if (sums[l - 1][i] <= 0 || sums[l - 1][i] >= 1) g[i] = 0;
    }
    for (let l = 0; l <= L; l++) {
      const { lights, lamps, dials } = layers[l];
      for (let j = 0; j < lamps; j++) {
        const u = step * gap[l][j];
        if (u === 0) continue;
        const row = j * (lights + 1);
        if (l === 0) for (let k = 0; k < this.on; k++) dials[row + this.which[k]] += u * this.bright[k];
        else for (let i = 0; i < lights; i++) dials[row + i] += u * glow[l - 1][i];
        dials[row + lights] += u;
      }
    }
  }
}

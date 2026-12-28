/** The network that reads digits, as it grows from one dial to 101,770: what light falls on it, and what its lamps say. */
import { FIRST } from '../net/lesson';
import { lamp, Net } from '../net/net';
import { lightsOf } from '../net/pictures';
import { LAMP } from '../view/scene';
import { newReader, onSheet, PLATES, share, SIGNED, smooth } from './poses';
import { AT, FRONT } from './table';

export const LIGHT = 0.8;
export const WISH = 0.48;
export const CARDS = [
  { lights: [1, 1, 0], wish: 1 },
  { lights: [1, 1, 1], wish: 0 },
];

/** Moves values onto a sheet; whoever turns glows for a moment. Remembers what is still under way. */
export class Turning {
  /** The brightest glow, and the largest way still to go. */
  hot = 0;
  rest = 0;
  begin() {
    this.hot = this.rest = 0;
  }
  put(sheet: Float32Array, at: number, v: number, k: number, show: number) {
    const d = v - sheet[at];
    sheet[at] += d * k;
    const left = Math.abs(d) * (1 - k);
    if (left > this.rest) this.rest = left;
    const f = show ? Math.max(sheet[at + 1] * 0.86, Math.min(1, Math.abs(d * k) * show)) : 0;
    sheet[at + 1] = f < 0.01 ? 0 : f;
    if (f > this.hot) this.hot = f;
  }
}

export class Reader {
  board = newReader(false);
  /** The first three dials, as the visitor left them. They lie in a corner where no picture ever has any light. */
  hand = [0, 0, 0];
  plate = new Net([784, 1]);
  ten = new Net([784, 10]);
  deep = new Net([784, FRONT, 10], 3);
  /** The light of the picture, as it is and as it is going to be. */
  light = new Float32Array(784);
  want = new Float32Array(784);
  /** The light under the first three dials in the first two chapters. */
  low = [LIGHT, 0, 0];
  glow = new Float32Array(PLATES);
  turning = new Turning();

  net(c: number) {
    return c === AT.plate ? this.plate : c === AT.ten ? this.ten : this.deep;
  }
  /** The lamp of the first chapters: at most three dials. */
  sum(lights: number[]) {
    return this.hand.reduce((n, v, i) => n + v * lights[i], 0);
  }
  /** How bright every lamp is in a chapter, with the light that falls now. */
  look(c: number, out: Float32Array) {
    out.fill(0);
    if (c < AT.plate) {
      out[SIGNED + FIRST] = lamp(this.sum(this.low));
      return;
    }
    const { which, bright } = lightsOf(this.light);
    const net = this.net(c);
    const last = net.look(which, bright);
    if (c === AT.plate) out[SIGNED + FIRST] = last[0];
    else out.set(last, SIGNED);
    if (c === AT.deep) out.set(net.glow[0], 0);
  }

  private a = new Float32Array(PLATES);
  private b = new Float32Array(PLATES);
  /** Sets every lamp, and the lights below the plates. `ring` and `wish` say what a lamp should be like. */
  lamps(s: number, dials: number, ring: number, wish: (d: number) => number) {
    const { board: b, glow } = this;
    const c = Math.min(AT.deep - 1, Math.floor(s));
    const t = Math.min(1, s - c);
    if (t < 1) this.look(c, this.a);
    if (t > 0) this.look(c + 1, this.b);
    // the beams go out while the lamps with the digits are on their way to the back
    if (s > AT.ten && s < AT.deep) b.threads *= Math.max(1 - smooth((s - 3) / 0.22), smooth((s - 3.72) / 0.28));
    for (let j = 0; j < PLATES; j++) {
      glow[j] = t <= 0 ? this.a[j] : t >= 1 ? this.b[j] : this.a[j] + (this.b[j] - this.a[j]) * t;
      const o = j * LAMP;
      b.lamps[o + 4] = glow[j];
      const d = j - SIGNED;
      if (d < 0) {
        // the small lamps come when the lamps with the digits have left for the back
        b.lamps[o + 3] *= smooth((s - 3.35) / 0.4) * smooth(share(j, dials) / 700);
        b.lampOf[j] = j < 10 && s < 3.4 ? SIGNED + j : j;
        continue;
      }
      if (d !== FIRST && s < AT.ten) b.lamps[o + 3] *= smooth(share(d, dials) / 700);
      b.lamps[o + 5] = s > 1.55 ? d : -1;
      b.lamps[o + 6] += (ring - b.lamps[o + 6]) * 0.25;
      b.lamps[o + 7] = wish(d);
    }
    const u = Math.max(0, Math.min(1, s - 1));
    b.lights.set(this.light, 0);
    for (let i = 0; i < 3; i++) b.lights[i] = this.low[i] * (1 - u) + this.light[i] * u;
    b.lights[784] = 1;
    for (let i = 0; i < FRONT; i++) b.lights[785 + i] = glow[i];
    b.lights[785 + FRONT] = 1;
    b.changed.lights = true;
  }

  private row(c: number, j: number): [Float32Array, number] | null {
    if (c < AT.plate) return null;
    if (c === AT.plate) return j === FIRST ? [this.plate.layers[0].dials, 0] : null;
    if (c === AT.ten) return j < 10 ? [this.ten.layers[0].dials, j * 785] : null;
    return j < FRONT ? [this.deep.layers[0].dials, j * 785] : [this.deep.layers[1].dials, (j - FRONT) * 129];
  }
  /** The dials onto the sheet: `k` is how much of the way they turn at once. */
  write(s: number, dials: number, k: number, quiet = false) {
    const { board: b, hand, turning } = this;
    const c = Math.min(AT.deep - 1, Math.floor(s));
    const t = Math.min(1, s - c);
    const show = quiet ? 0 : b.gain * 9;
    turning.begin();
    for (let j = 0; j < PLATES; j++) {
      const n = share(j, dials);
      if (!n) continue;
      const p = t < 1 ? this.row(c, j) : null;
      const q = t > 0 ? this.row(c + 1, j) : null;
      const across = j < FRONT ? 28 : 16;
      let at = onSheet(j, 0) * 2;
      for (let i = 0, col = 0; i < n; i++) {
        const v = i < 3 && j === FIRST ? hand[i] / b.gain : (p ? p[0][p[1] + i] * (1 - t) : 0) + (q ? q[0][q[1] + i] * t : 0);
        turning.put(b.sheet, at, v, k, show);
        at += 2;
        if (++col === across) {
          col = 0;
          at += (b.size.w - across) * 2;
        }
      }
    }
    b.changed.sheet = true;
  }
}

/**
 * Pictures of 28 x 28 points, kept as lists of the lights that are on. Most of a picture is dark, and dark lights do
 * nothing: neither to a lamp nor to a dial.
 */
export class Pictures {
  constructor(readonly from: Uint32Array, readonly which: Uint16Array, readonly bright: Float32Array) {}
  get count() {
    return this.from.length - 1;
  }

  /** `px` holds four bytes a point, as a canvas gives them; the pictures lie on it in rows of `across`. */
  static cut(px: ArrayLike<number>, width: number, count: number, across: number) {
    const from = new Uint32Array(count + 1);
    const which: number[] = [];
    const bright: number[] = [];
    for (let i = 0; i < count; i++) {
      const x0 = (i % across) * 28;
      const y0 = Math.floor(i / across) * 28;
      for (let k = 0; k < 784; k++) {
        const v = px[((y0 + Math.floor(k / 28)) * width + x0 + (k % 28)) * 4];
        if (v < 12) continue;
        which.push(k);
        bright.push(v / 255);
      }
      from[i + 1] = which.length;
    }
    return new Pictures(from, Uint16Array.from(which), Float32Array.from(bright));
  }
  lights(i: number): { which: Uint16Array; bright: Float32Array } {
    const [a, b] = [this.from[i], this.from[i + 1]];
    return { which: this.which.subarray(a, b), bright: this.bright.subarray(a, b) };
  }
  /** The whole picture, dark points and all. */
  points(i: number, out = new Float32Array(784)): Float32Array {
    out.fill(0);
    const { which, bright } = this.lights(i);
    for (let k = 0; k < which.length; k++) out[which[k]] = bright[k];
    return out;
  }
}

/** The lights of any picture. */
export function lightsOf(points: ArrayLike<number>, least = 0.04): { which: number[]; bright: number[] } {
  const which: number[] = [];
  const bright: number[] = [];
  for (let i = 0; i < points.length; i++)
    if (points[i] >= least) {
      which.push(i);
      bright.push(points[i]);
    }
  return { which, bright };
}

/** Puts a drawing in the middle and makes it as large as the handwriting the network learned from: 24 of 28 across. */
export function fit(src: ArrayLike<number>, w: number, h: number, out = new Float32Array(784)): Float32Array {
  let x0 = w;
  let x1 = -1;
  let y0 = h;
  let y1 = -1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (src[y * w + x] > 0.12) {
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
  out.fill(0);
  if (x1 < 0) return out;
  const size = Math.max(x1 - x0 + 1, y1 - y0 + 1);
  const k = size / 24;
  const cx = (x0 + x1 + 1) / 2;
  const cy = (y0 + y1 + 1) / 2;
  const n = Math.max(1, Math.ceil(k));
  for (let j = 0; j < 28; j++)
    for (let i = 0; i < 28; i++) {
      let s = 0;
      for (let b = 0; b < n; b++)
        for (let a = 0; a < n; a++) {
          const X = Math.floor(cx + (i - 14 + (a + 0.5) / n) * k);
          const Y = Math.floor(cy + (j - 14 + (b + 0.5) / n) * k);
          if (X >= 0 && Y >= 0 && X < w && Y < h) s += src[Y * w + X];
        }
      out[j * 28 + i] = Math.min(1, s / (n * n));
    }
  return out;
}

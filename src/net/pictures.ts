/** `high` lines of a sheet from line `y` on, four bytes a point, as a canvas gives them. */
export type Lines = (y: number, high: number) => ArrayLike<number>;

/** Reads a sheet through a canvas that is only one row of pictures high. */
export function through(
  sheet: ImageBitmap | HTMLImageElement,
  x: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
): Lines {
  return (y, high) => {
    x.drawImage(sheet, 0, -y);
    return x.getImageData(0, 0, sheet.width, high).data;
  };
}

/** One bit for each of the 784 points. */
const MAP = 784 / 8;

/**
 * Pictures of 28 x 28 points, kept as what is lit in them: a map of each, and one byte for every light that is on, in the
 * same order. Most of a picture is dark, and dark lights do nothing: neither to a lamp nor to a dial. (As lists of whole
 * numbers it was 13 MB, once in the page and once with the teacher; so it is 3.)
 */
export class Pictures {
  /** The lights of the picture that was asked for last. */
  private readonly which = new Uint16Array(784);
  private readonly bright = new Float32Array(784);
  constructor(readonly from: Uint32Array, readonly where: Uint8Array, readonly light: Uint8Array) {}
  get count() {
    return this.from.length - 1;
  }

  /**
   * The pictures lie on a sheet in rows of `across`, and the sheet is read one row at a time. All of it at once is 32 MB,
   * and it was there three times: as a picture, as a canvas and as points. A phone may end the page for that.
   */
  static cut(lines: Lines, width: number, count: number, across: number) {
    const from = new Uint32Array(count + 1);
    const where = new Uint8Array(count * MAP);
    // the handwriting has 224 lights a picture
    let light = new Uint8Array(count * 230);
    let n = 0;
    let px: ArrayLike<number> = [];
    for (let i = 0; i < count; i++) {
      const at = i % across;
      if (!at) px = lines((i / across) * 28, 28);
      if (n + 784 > light.length) {
        const was = light;
        (light = new Uint8Array(was.length * 1.25 + 784)).set(was);
      }
      for (let k = 0; k < 784; k++) {
        const v = px[(Math.floor(k / 28) * width + at * 28 + (k % 28)) * 4];
        if (v < 12) continue;
        where[i * MAP + (k >> 3)] |= 1 << (k & 7);
        light[n++] = v;
      }
      from[i + 1] = n;
    }
    return new Pictures(from, where, light.slice(0, n));
  }
  /** Which lights are on in a picture, and how bright, 0 to 1. The lists hold until the next picture is asked for. */
  lights(i: number): { which: Uint16Array; bright: Float32Array } {
    const { where, light, which, bright } = this;
    const at = this.from[i];
    let n = 0;
    for (let b = 0; b < MAP; b++)
      for (let bits = where[i * MAP + b]; bits; bits &= bits - 1) {
        which[n] = b * 8 + 31 - Math.clz32(bits & -bits);
        bright[n] = light[at + n] / 255;
        n++;
      }
    return { which: which.subarray(0, n), bright: bright.subarray(0, n) };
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

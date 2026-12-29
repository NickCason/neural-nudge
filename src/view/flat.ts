/**
 * The same table for a browser without WebGL2, drawn flat on a plain canvas: the same dials, lamps and numbers in the same
 * places, only without glass and light. Everything one can do still works; just the way down into the plain is missing.
 */
import { project, type Camera, type V3 } from './camera';
import { type Board, LAMP, type Look, OWN, PLATE } from './scene';

const ADD = [255, 176, 78];
const TAKE = [92, 160, 255];
const TURN = 2.55;
const rgb = (c: number[], a = 1) => `rgb(${c[0]} ${c[1]} ${c[2]} / ${a})`;
const warm = (g: number) => [255, 150 + 90 * g, 60 + 150 * g];

export class FlatScene {
  readonly gl = null;
  private c: CanvasRenderingContext2D;
  private inkOn: HTMLCanvasElement;
  private sheets = new Map<Board, { on: HTMLCanvasElement; x: CanvasRenderingContext2D; data: ImageData }>();

  constructor(private canvas: HTMLCanvasElement) {
    const c = canvas.getContext('2d');
    if (!c) throw new Error('no canvas');
    this.c = c;
    this.inkOn = document.createElement('canvas');
    this.inkOn.width = this.inkOn.height = 140;
  }
  ink(v: Uint8Array) {
    const x = this.inkOn.getContext('2d')!;
    const d = x.createImageData(140, 140);
    for (let i = 0; i < v.length; i++) d.data.set([255, 246, 228, v[i]], i * 4);
    x.putImageData(d, 0, 0);
  }
  /** The visitor's own sign, once light and once dark: on a lamp that is on it has to be dark. */
  private own: [HTMLCanvasElement, HTMLCanvasElement] | null = null;
  badge(sign: HTMLCanvasElement) {
    const { data } = sign.getContext('2d')!.getImageData(0, 0, 128, 128);
    this.own = [207, 26].map((tone) => {
      const on = document.createElement('canvas');
      on.width = on.height = 128;
      const x = on.getContext('2d')!;
      const d = x.createImageData(128, 128);
      for (let i = 0; i < data.length; i += 4) d.data.set([tone, tone, tone, data[i]], i);
      x.putImageData(d, 0, 0);
      return on;
    }) as [HTMLCanvasElement, HTMLCanvasElement];
  }
  warm() {
    return false;
  }
  learn() {}
  alive() {
    return true;
  }
  readonly waiting = false;

  /** Every dial as one point of a small picture. */
  private paint(b: Board) {
    let s = this.sheets.get(b);
    if (!s) {
      const on = document.createElement('canvas');
      [on.width, on.height] = [b.size.w, b.size.h];
      const x = on.getContext('2d')!;
      s = { on, x, data: x.createImageData(b.size.w, b.size.h) };
      this.sheets.set(b, s);
    }
    const d = s.data.data;
    for (let j = 0; j < b.n; j++) {
      const p = b.plates.subarray(j * PLATE, (j + 1) * PLATE);
      const [across, down, u, v, row, n] = [p[4], p[5], p[6], p[7], p[10], p[11]];
      for (let i = 0; i < across * down; i++) {
        const at = (v + Math.floor(i / across)) * b.size.w + u + (i % across);
        if (i >= n) {
          d[at * 4 + 3] = 0;
          continue;
        }
        const w = b.sheet[at * 2] * b.gain;
        const x = b.lights[row * b.size.lights + i] * p[9];
        const a = Math.min(1, p[9]) * Math.min(1, Math.abs(w) ** 0.8 * (0.42 + 0.75 * x) + b.sheet[at * 2 + 1] * 0.5);
        const c = w >= 0 ? ADD : TAKE;
        const g = 20 + 62 * x * (1 - a);
        for (let k = 0; k < 3; k++) d[at * 4 + k] = g + (c[k] - g) * a;
        d[at * 4 + 3] = 255 * b.lit;
      }
    }
    s.x.putImageData(s.data, 0, 0);
    return s.on;
  }

  draw(v: Look) {
    const { c, canvas } = this;
    const [W, H] = [Math.round(v.w * v.dpr), Math.round(v.h * v.dpr)];
    if (canvas.width !== W || canvas.height !== H) [canvas.width, canvas.height] = [W, H];
    const cam = v.camera;
    const at = (p: V3): [number, number] => {
      const [x, y] = project(cam, p);
      return [x * v.w, y * v.h];
    };
    const px = (p: V3) => v.h / (project(cam, p)[2] * cam.half * 2); // pixels a unit is wide there
    c.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
    c.fillStyle = '#050506';
    c.fillRect(0, 0, v.w, v.h);
    const quad = (p: V3[]) => {
      c.beginPath();
      p.map(at).forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.closePath();
    };
    /** Lays a picture onto the table; three corners are enough, the fourth is a hair off. */
    const lay = (img: CanvasImageSource, from: [number, number, number, number], o: V3, u: V3, w: V3) => {
      const [a, b, d] = [at(o), at(u), at(w)];
      c.save();
      c.transform((b[0] - a[0]) / from[2], (b[1] - a[1]) / from[2], (d[0] - a[0]) / from[3], (d[1] - a[1]) / from[3], a[0], a[1]);
      c.drawImage(img, ...from, 0, 0, from[2], from[3]);
      c.restore();
    };

    if (v.plain) this.plain(v, cam, at);
    if (v.padOn > 0.02) {
      const [x, z, h] = v.pad;
      c.globalAlpha = v.padOn;
      quad([[x - h, 0, z - h], [x + h, 0, z - h], [x + h, 0, z + h], [x - h, 0, z + h]]);
      c.fillStyle = '#17181c';
      c.fill();
      c.strokeStyle = '#a79e8e';
      c.lineWidth = 2;
      c.stroke();
      lay(this.inkOn, [0, 0, 140, 140], [x - h, 0, z - h], [x + h, 0, z - h], [x - h, 0, z + h]);
      c.globalAlpha = 1;
    }
    for (const b of v.boards) {
      const img = this.paint(b);
      c.globalAlpha = b.veil;
      for (let j = 0; j < b.n; j++) {
        const p = b.plates.subarray(j * PLATE, (j + 1) * PLATE);
        if (p[11] < 1) continue;
        const [ca, sa] = [Math.cos(p[8]), Math.sin(p[8])];
        const on = (x: number, y: number): V3 => [p[0] + (x - p[4] / 2) * p[3], p[1] - (y - p[5] / 2) * sa * p[3], p[2] + (y - p[5] / 2) * ca * p[3]];
        const size = px(on(0.5, 0.5)) * p[3];
        if (size < 26) {
          c.imageSmoothingEnabled = size < 1.2;
          lay(img, [p[6], p[7], p[4], p[5]], on(0, 0), on(p[4], 0), on(0, p[5]));
          continue;
        }
        for (let i = 0; i < Math.min(p[11], p[4] * p[5]); i++) this.dial(b, p, i, on, at, size, b.lamps.subarray(b.lampOf[j] * LAMP));
      }
      for (let j = 0; j < b.m; j++) this.lamp(b.lamps.subarray(j * LAMP, (j + 1) * LAMP), b.lit, at, px);
      c.globalAlpha = 1;
    }
  }

  private dial(b: Board, p: Float32Array, i: number, on: (x: number, y: number) => V3, at: (p: V3) => [number, number], size: number, lamp: Float32Array) {
    const { c } = this;
    const [col, row] = [i % p[4], Math.floor(i / p[4])];
    const t = ((p[7] + row) * b.size.w + p[6] + col) * 2;
    const v = Math.max(-1, Math.min(1, b.sheet[t] * b.gain));
    const x = b.lights[p[10] * b.size.lights + i];
    const m = on(col + 0.5, row + 0.5);
    const [X, Y] = at(m);
    const flat = Math.abs(at(on(col + 0.5, row + 1))[1] - Y) / Math.abs(at(on(col + 1, row + 0.5))[0] - X);
    const color = v >= 0 ? ADD : TAKE;
    if (Math.abs(v) * x > 0.03) {
      const [lx, ly] = at([lamp[0], lamp[1], lamp[2]]);
      c.strokeStyle = rgb(color, 0.35 * Math.abs(v) * x);
      c.lineWidth = size * 0.3 * Math.sqrt(Math.abs(v));
      c.beginPath();
      c.moveTo(X, Y);
      c.lineTo(lx, ly);
      c.stroke();
    }
    const round = (r: number, a0 = 0, a1 = 2 * Math.PI) => {
      c.beginPath();
      c.ellipse(X, Y, r * size, r * size * flat, 0, a0, a1);
    };
    const up = -Math.PI / 2;
    c.lineWidth = size * 0.03;
    c.strokeStyle = '#3a3b40';
    round(0.41, up - TURN, up + TURN);
    c.stroke();
    if (Math.abs(v) > 0.004) {
      c.strokeStyle = rgb(color);
      round(0.41, v > 0 ? up : up + v * TURN, v > 0 ? up + v * TURN : up);
      c.stroke();
    }
    c.fillStyle = '#5d6068';
    round(0.36);
    c.fill();
    c.fillStyle = '#121214';
    round(0.24);
    c.fill();
    c.fillStyle = rgb(color.map((k) => k * (0.12 + 0.88 * x)));
    round(0.2 * Math.sqrt(Math.abs(v)));
    c.fill();
    const a = up + v * TURN;
    c.strokeStyle = '#fff';
    c.beginPath();
    c.moveTo(X + Math.cos(a) * 0.26 * size, Y + Math.sin(a) * 0.26 * size * flat);
    c.lineTo(X + Math.cos(a) * 0.34 * size, Y + Math.sin(a) * 0.34 * size * flat);
    c.stroke();
  }

  private lamp(l: Float32Array, lit: number, at: (p: V3) => [number, number], px: (p: V3) => number) {
    const { c } = this;
    const m: V3 = [l[0], l[1], l[2]];
    const r = l[3] * px(m);
    if (r < 0.6) return;
    const [x, y] = at(m);
    const g = Math.max(0, Math.min(1, l[4]));
    const circle = (q: number) => {
      c.beginPath();
      c.arc(x, y, q, 0, 2 * Math.PI);
    };
    if (g > 0.02 && r > 3) {
      const f = c.createRadialGradient(x, y, r, x, y, r * 2.1);
      f.addColorStop(0, rgb(warm(g), 0.5 * g * lit));
      f.addColorStop(1, rgb(warm(g), 0));
      c.fillStyle = f;
      circle(r * 2.1);
      c.fill();
    }
    c.fillStyle = rgb(warm(g).map((k, i) => (34 + i) * (1 - g ** 0.6) + k * g ** 0.6), lit);
    circle(r);
    c.fill();
    if (l[6] > 0.02) {
      c.lineWidth = Math.max(1, r * 0.13);
      c.strokeStyle = l[7] > 0.02 ? rgb(warm(l[7]).map((k) => k * (0.4 + 0.6 * l[7])), l[6]) : rgb([92, 88, 80], l[6] * 0.7);
      circle(r * 1.2);
      c.stroke();
    }
    if (l[5] === OWN && this.own) c.drawImage(this.own[+(g > 0.35)], x - r * 0.62, y - r * 0.62, r * 1.24, r * 1.24);
    else if (l[5] >= 0 && r > 5) {
      c.fillStyle = g > 0.35 ? '#1a1208' : '#cfc9bf';
      c.font = `600 ${r * 1.05}px "Recursive Variable", system-ui, sans-serif`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('0123456789abcdefghijklmnopqrstuvwxyz␣'[l[5]], x, y + r * 0.06);
    }
  }

  /** The plain from above: its outline, and a sparkle that stands for all those copies. */
  private plain(v: Look, cam: Camera, at: (p: V3) => [number, number]) {
    const { c } = this;
    const { reach, tile: t } = v.plain!;
    const [x0, x1] = [t.x - reach[0] * t.w, t.x + t.w * (1 + reach[0])];
    const [z0, z1] = [t.z - reach[1] * t.d, t.z + t.d * (1 + reach[1])];
    if (cam.eye[2] < z1) return;
    c.beginPath();
    [[x0, 0, z0], [x1, 0, z0], [x1, 0, z1], [x0, 0, z1]].map((p) => at(p as V3)).forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
    c.fillStyle = '#20180f';
    c.fill();
    let n = 7;
    const r = () => ((n = (n * 16807) % 2147483647) - 1) / 2147483646;
    for (let i = 0; i < 5000; i++) {
      const [x, y] = at([x0 + (x1 - x0) * r(), 0, z0 + (z1 - z0) * r()]);
      c.fillStyle = rgb(ADD, 0.2 + 0.8 * r());
      c.fillRect(x, y, 1.6, 1.2);
    }
  }
}

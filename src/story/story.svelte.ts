/**
 * What happens on the table: turning, painting, writing, nudging, and the way from one chapter to the next. Everything a
 * lamp shows is worked out by the networks in src/net; this file only decides what light falls where, and when.
 */
import { LEARN, LETTERS, TEST } from '../data/sheet';
import { lamp, Net } from '../net/net';
import { fit, lightsOf, type Pictures } from '../net/pictures';
import { camera, onTable, project, type Camera } from '../view/camera';
import { LAMP, PLATE, Scene } from '../view/scene';
import { CHAPTERS, DIALS, FIRST, FRONT, newBoard, onSheet, PLATES, pose, share, SIGNED, smooth, stand, type Part, type Pose } from './poses';

export interface Term {
  light: number;
  dial: number;
}
/** What the words on the screen may read. */
export const ui = $state({
  live: false,
  failed: false,
  /** The chapter one is in, or on the way to. */
  at: 0,
  moving: false,
  dials: 1,
  /** Which chapters have been solved. */
  done: Array(CHAPTERS).fill(false) as boolean[],
  /** The sum of the lamp in question: a few of its terms, how many more there are, and what comes out. */
  terms: [] as Term[],
  more: 0,
  out: 0,
  /** Chapter 2: which of the two pictures lies under the dials, and what the lamp makes of both. */
  card: 0,
  cards: [0, 0],
  /** Pictures (or rounds) it has been nudged with. */
  seen: [0, 0, 0, 0, 0],
  /** How many of 100 pictures it has never been nudged with come out right. */
  right: [0, 0, 50, 0, 0],
  held: false,
  /** 1 paints amber, -1 blue. */
  brush: 1,
  painted: false,
  /** The visitor has written something; what the brightest lamp says to it (-1: all dark), and how bright that is. */
  mine: false,
  says: -1,
  sure: 0,
  ready: false,
  /** How many terms of a long sum there is room for. */
  room: 2,
});

export const LIGHT = 0.8;
export const WISH = 0.48;
export const CARDS = [
  { lights: [1, 1, 0], wish: 1 },
  { lights: [1, 1, 1], wish: 0 },
];
/** How far one nudge turns a dial, chapter by chapter; and how many pictures a second it may get to when held. */
const STEP = [0, 0.3, 0.005, 0.005, 0.02];
const FASTEST = [0, 9, 60, 900, 7000];
const FULL = 2.55; // radians from zero to full
const INK = 140;
const OTHERS = [0, 1, 2, 4, 5, 6, 7, 8, 9];

const calm = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

class Story {
  readonly board = newBoard();
  /** The first three dials, as the visitor left them. */
  hand = [0, 0, 0];
  private plate = new Net([784, 1]);
  private ten = new Net([784, 10]);
  private deep = new Net([784, FRONT, 10], 3);
  private pictures: Pictures | null = null;

  private scene: Scene | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private poses: Pose[] = [];
  private view: Camera | null = null;
  private pad: Pose['pad'] = [0, 0, 1, 0];
  private size = { w: 1, h: 1 };
  private part: (w: number, h: number, chapter: number) => Part = () => [0, 0, 1, 1];

  /** Where one is on the way back: 0 is the single dial, 4 the last chapter. */
  private s = 0;
  private trip: { from: number; to: number; t: number; len: number } | null = null;

  /** The light of the picture, as it is and as it is going to be. */
  private light = new Float32Array(784);
  private want = new Float32Array(784);
  private low = [LIGHT, 0, 0];
  private shown = 0;
  private pen = new Float32Array(INK * INK);
  private ink = new Uint8Array(INK * INK);
  private restAt = 0;

  private glow = new Float32Array(PLATES);
  private ring = 1;
  private spark = 0;
  private dirty = true;
  private flashing = false;
  private rest = 0;

  private beat: { t: number; len: number; told: boolean } | null = null;
  private beats = 0;
  private fast = 0;
  private owed = 0;
  private showAt = 0;
  private testAt = 0;

  private drag: { kind: 'turn' | 'write' | 'paint'; id: number; dial: number; angle: number; x: number; z: number; right: number } | null = null;
  private going = false;
  private was = 0;

  /* ---------- the stage ---------- */
  async mount(canvas: HTMLCanvasElement, part: (w: number, h: number, chapter: number) => Part) {
    this.canvas = canvas;
    this.part = part;
    try {
      this.scene = new Scene(canvas);
    } catch (e) {
      console.warn(e);
      ui.failed = true;
      return;
    }
    this.resize();
    addEventListener('resize', this.resize);
    canvas.addEventListener('pointerdown', this.down);
    canvas.addEventListener('pointermove', this.move);
    canvas.addEventListener('pointerup', this.up);
    canvas.addEventListener('pointercancel', this.up);
    ui.live = true;
    this.wake();
  }
  resize = () => {
    const [w, h] = [innerWidth, innerHeight];
    this.size = { w, h };
    ui.room = w < h ? 1 : 2;
    this.poses = DIALS.map((_, c) => pose(c, w, h, this.part(w, h, c)));
    this.wake();
  };
  /** The handwriting has arrived. */
  give(p: Pictures) {
    this.pictures = p;
    ui.ready = true;
    this.lay(3);
    this.wake();
  }
  /** Puts a picture under the plates. */
  private lay(i: number) {
    if (!this.pictures) return;
    this.shown = i;
    this.pictures.points(i, this.want);
    ui.mine = false;
  }

  go(chapter: number) {
    const to = clamp(chapter, 0, CHAPTERS - 1);
    if (to === ui.at && !this.trip) return;
    this.let();
    ui.at = to;
    if (to === 1 && this.s < 1) this.pick(0);
    // What one plate has learned stays when nine others join it.
    if (to >= 3 && ui.seen[3] === 0) this.ten.layers[0].dials.set(this.plate.layers[0].dials, FIRST * 785);
    const steps = Math.abs(to - this.s);
    this.trip = { from: this.s, to, t: 0, len: calm() ? 0.001 : 1.5 + 1.15 * Math.max(0, steps - 0.4) ** 0.8 };
    ui.moving = true;
    this.judge();
    this.wake();
  }

  /* ---------- light goes through ---------- */
  /** How bright every lamp is in a chapter, with the light that falls now. */
  private look(c: number, out: Float32Array): void {
    out.fill(0);
    const { hand, low } = this;
    if (c < 2) {
      out[SIGNED + FIRST] = lamp(hand[0] * low[0] + hand[1] * low[1] + hand[2] * low[2]);
      return;
    }
    const { which, bright } = lightsOf(this.light);
    const net = c === 2 ? this.plate : c === 3 ? this.ten : this.deep;
    const last = net.look(which, bright);
    if (c === 2) out[SIGNED + FIRST] = last[0];
    else out.set(last, SIGNED);
    if (c === 4) out.set(net.glow[0], 0);
  }
  /** How bright a lamp should be. */
  private wish(c: number, d: number): number {
    if (c === 0) return WISH;
    if (c === 1) return CARDS[ui.card].wish;
    return d === this.shown % 10 ? 1 : 0;
  }

  private a = new Float32Array(PLATES);
  private b = new Float32Array(PLATES);
  private lamps() {
    const { board: b, s } = this;
    const c = Math.min(CHAPTERS - 2, Math.floor(s));
    const t = s - c;
    this.look(c, this.a);
    if (t > 0) this.look(c + 1, this.b);
    // the beams go out while the lamps with the digits are on their way to the back
    if (s > 3 && s < 4) b.threads *= Math.max(1 - smooth((s - 3) / 0.22), smooth((s - 3.72) / 0.28));
    let top = SIGNED;
    for (let j = 0; j < PLATES; j++) {
      const g = t > 0 ? this.a[j] + (this.b[j] - this.a[j]) * t : this.a[j];
      this.glow[j] = g;
      const o = j * LAMP;
      b.lamps[o + 4] = g;
      const d = j - SIGNED;
      const there = share(j < SIGNED ? j : s <= 3 ? d : FRONT + d, ui.dials);
      if (d < 0) {
        // the small lamps come when the lamps with the digits have left for the back
        b.lamps[o + 3] *= smooth((s - 3.35) / 0.4) * smooth(there / 700);
        b.lamps[o + 5] = -1;
        continue;
      }
      if (d !== FIRST) b.lamps[o + 3] *= s < 3 ? smooth(there / 700) : 1;
      b.lamps[o + 5] = s > 1.55 ? d : -1;
      const near = Math.round(s);
      const ring = near === 0 ? this.ring : near === 1 ? 1 : ui.mine || !this.pictures ? 0 : 1;
      b.lamps[o + 6] += (ring - b.lamps[o + 6]) * 0.25;
      b.lamps[o + 7] = this.wish(near, d);
      if (b.lamps[o + 4] > b.lamps[top * LAMP + 4]) top = j;
    }
    if (this.spark > 0) b.lamps[(SIGNED + FIRST) * LAMP + 4] = Math.min(1, this.glow[SIGNED + FIRST] + this.spark * 0.35);
    // which lamp gathers which plate's light: the lamps with the digits move on to plates of their own in the last chapter
    for (let j = 0; j < PLATES; j++) b.lampOf[j] = j < 10 && s < 3.4 ? SIGNED + j : j < FRONT ? j : j;
    // lights below: the picture, and the 128 lamps for the plates behind
    const u = clamp(s - 1, 0, 1);
    b.lights.set(this.light, 0);
    for (let i = 0; i < 3; i++) b.lights[i] = this.low[i] * (1 - u) + this.light[i] * u;
    b.lights[784] = 1;
    for (let i = 0; i < FRONT; i++) b.lights[785 + i] = this.glow[i];
    b.lights[785 + FRONT] = 1;
    b.changed.lights = true;
  }

  /** The dials onto the sheet. Whoever turns glows for a moment. */
  private write(k: number, quiet = false) {
    const { board: b, s, hand } = this;
    const c = Math.min(CHAPTERS - 2, Math.floor(s));
    const t = s - c;
    const row = (ch: number, j: number): [Float32Array, number] | null => {
      if (ch < 2) return null;
      if (ch === 2) return j === FIRST ? [this.plate.layers[0].dials, 0] : null;
      if (ch === 3) return j < 10 ? [this.ten.layers[0].dials, j * 785] : null;
      return j < FRONT ? [this.deep.layers[0].dials, j * 785] : [this.deep.layers[1].dials, (j - FRONT) * 129];
    };
    const { sheet } = b;
    const show = b.gain * 9;
    let hot = 0;
    let rest = 0;
    for (let j = 0; j < PLATES; j++) {
      const n = share(j, ui.dials);
      if (!n) continue;
      const p = row(c, j);
      const q = t > 0 ? row(c + 1, j) : null;
      const [across, w0] = j < FRONT ? [28, 448] : [16, 448];
      let at = onSheet(j, 0) * 2;
      for (let i = 0, col = 0; i < n; i++) {
        let v = p ? p[0][p[1] + i] : 0;
        if (t > 0) v += ((q ? q[0][q[1] + i] : 0) - v) * t;
        if (i < 3 && j === FIRST) v = hand[i] / b.gain;
        const d = v - sheet[at];
        sheet[at] += d * k;
        const left = Math.abs(d) * (1 - k);
        if (left > rest) rest = left;
        const f = quiet ? 0 : Math.max(sheet[at + 1] * 0.86, Math.min(1, Math.abs(d * k) * show));
        sheet[at + 1] = f < 0.01 ? 0 : f;
        if (f > hot) hot = f;
        at += 2;
        if (++col === across) {
          col = 0;
          at += (w0 - across) * 2;
        }
      }
    }
    b.changed.sheet = true;
    this.flashing = hot > 0.01;
    this.rest = rest * b.gain;
  }

  /* ---------- nudging ---------- */
  press() {
    if (ui.at === 0 || this.trip) return;
    ui.held = true;
    this.beats = 0;
    this.fast = 0;
    this.owed = 0;
    if (ui.mine) this.next();
    if (!this.beat) this.start();
    this.wake();
  }
  let() {
    ui.held = false;
    this.fast = 0;
  }
  /** The next picture to learn from. */
  private next() {
    const c = ui.at;
    if (c === 1) return this.pick(1 - ui.card);
    const n = ui.seen[c];
    const k = (n * 7919) % (LEARN / 10);
    this.lay(c === 2 ? (n % 2 ? k * 10 + OTHERS[(n >> 1) % 9] : k * 10 + FIRST) : (n * 7919) % LEARN);
  }
  /** One nudge that one can follow: the light arrives, the lamp is compared with its ring, the wish runs back, the dials turn. */
  private start() {
    if (this.beats > 0 || ui.seen[ui.at] > 0) this.next();
    this.beat = { t: 0, len: Math.max(60, 780 * 0.7 ** this.beats), told: false };
    this.beats++;
  }
  /** All dials turn, by the picture that lies there. */
  private nudge() {
    const c = ui.at;
    if (c === 1) {
      const { lights, wish } = CARDS[ui.card];
      const gap = wish - lamp(this.hand.reduce((n, v, i) => n + v * lights[i], 0));
      this.hand = this.hand.map((v, i) => clamp(v + STEP[1] * gap * lights[i], -1, 1));
    } else if (this.pictures) {
      const { which, bright } = this.pictures.lights(this.shown);
      const net = this.net(c);
      net.look(which, bright);
      net.nudge(c === 2 ? [this.shown % 10 === FIRST ? 1 : 0] : this.shown % 10, STEP[c]);
    }
    ui.seen[c]++;
    this.dirty = true;
  }
  private net(c: number) {
    return c === 2 ? this.plate : c === 3 ? this.ten : this.deep;
  }
  /** Everything it has learned in this chapter is gone. */
  forget() {
    const c = ui.at;
    this.let();
    this.beat = null;
    if (c === 0) this.hand[0] = 0;
    if (c === 1) this.hand = [this.hand[0] > 0.9 ? 0.6 : this.hand[0], 0, 0];
    if (c === 2) this.plate = new Net([784, 1]);
    if (c === 3) this.ten = new Net([784, 10]);
    if (c === 4) this.deep = new Net([784, FRONT, 10], 4 + (ui.seen[4] % 97));
    ui.seen[c] = 0;
    ui.painted = false;
    this.dirty = true;
    this.judge();
    this.wake();
  }
  /** How well does it do? */
  private judge() {
    const c = ui.at;
    const { hand } = this;
    if (c === 1) {
      ui.cards = CARDS.map(({ lights }) => lamp(hand.reduce((n, v, i) => n + v * lights[i], 0)));
      if (ui.cards[0] > 0.93 && ui.cards[1] < 0.07) ui.done[1] = true;
    }
    if (c < 2 || !this.pictures) return;
    const net = this.net(c);
    let right = 0;
    for (let k = 0; k < 100; k++) {
      const i = c === 2 ? LEARN + Math.floor(k / 2) * 10 + (k % 2 ? OTHERS[(k >> 1) % 9] : FIRST) : LEARN + ((k * 7) % (TEST / 10)) * 10 + (k % 10);
      const { which, bright } = this.pictures.lights(i);
      const out = net.look(which, bright);
      if (c === 2 ? out[0] > 0.5 === (i % 10 === FIRST) : net.says === i % 10) right++;
    }
    ui.right[c] = right;
    if (right >= [0, 0, 84, 80, 92][c]) ui.done[c] = true;
  }
  /** The picture of chapter 2 that lies under the three dials. */
  pick(card: number) {
    ui.card = card;
    this.wake();
  }
  /** Somebody's letter instead of a digit. */
  letter() {
    if (!this.pictures) return;
    this.let();
    this.beat = null;
    this.pictures.points(LEARN + TEST + Math.floor(Math.random() * LETTERS), this.want);
    ui.mine = true;
    this.pen.fill(0);
    this.restAt = 0;
    this.foreign = true;
    this.wake();
  }
  private foreign = false;

  /* ---------- hands ---------- */
  private on(e: PointerEvent, y = 0): [number, number] | null {
    if (!this.view) return null;
    return onTable(this.view, e.clientX / this.size.w, e.clientY / this.size.h, y);
  }
  private down = (e: PointerEvent) => {
    if (this.trip || this.drag) return;
    const p = this.on(e);
    if (!p) return;
    const [x, z] = p;
    const c = ui.at;
    const [px, pz, half, there] = this.pad;
    const take = (d: Omit<NonNullable<Story['drag']>, 'id' | 'x' | 'z'>) => {
      this.canvas!.setPointerCapture(e.pointerId);
      this.drag = { ...d, id: e.pointerId, x, z };
      this.wake();
    };
    if (c < 2) {
      const i = clamp(Math.round(x), 0, c === 0 ? 0 : 2);
      if (Math.hypot(x - i, z) < 0.75) take({ kind: 'turn', dial: i, angle: Math.atan2(x - i, -z), right: 0 });
    } else if (there > 0.5 && Math.abs(x - px) < half * 1.12 && Math.abs(z - pz) < half * 1.12) {
      this.let();
      this.beat = null;
      if (!ui.mine || this.foreign || performance.now() - this.restAt > 1300) this.pen.fill(0);
      this.foreign = false;
      ui.mine = true;
      take({ kind: 'write', dial: 0, angle: 0, right: 0 });
      this.dab(x, z, x, z);
    } else if (c === 2 && Math.abs(x - 13.5) < 15 && Math.abs(z - 14) < 15.5) {
      this.let();
      this.beat = null;
      take({ kind: 'paint', dial: 0, angle: 0, right: 0 });
      this.paint(x, z, x, z);
    }
  };
  private move = (e: PointerEvent) => {
    const d = this.drag;
    if (!d || e.pointerId !== d.id) return;
    const p = this.on(e);
    if (!p) return;
    const [x, z] = p;
    if (d.kind === 'turn') {
      const a = Math.atan2(x - d.dial, -z);
      if (Math.hypot(x - d.dial, z) > 0.08) {
        let by = a - d.angle;
        if (by > Math.PI) by -= 2 * Math.PI;
        if (by < -Math.PI) by += 2 * Math.PI;
        this.turn(d.dial, this.hand[d.dial] + by / FULL);
      }
      d.angle = a;
    } else if (d.kind === 'write') this.dab(d.x, d.z, x, z);
    else this.paint(d.x, d.z, x, z);
    [d.x, d.z] = [x, z];
    this.wake();
  };
  private up = (e: PointerEvent) => {
    if (!this.drag || e.pointerId !== this.drag.id) return;
    if (this.drag.kind === 'write') this.restAt = performance.now();
    if (this.drag.kind === 'turn' && ui.at === 0) this.match(0.022);
    this.drag = null;
  };
  /** Sets one of the first three dials. */
  turn(i: number, v: number) {
    this.hand[i] = clamp(v, -1, 1);
    this.dirty = true;
    this.judge();
    if (ui.at === 0 && !ui.done[0]) this.match(0.006);
    this.wake();
  }
  private match(within: number) {
    if (Math.abs(lamp(this.hand[0] * LIGHT) - WISH) > within || (ui.done[0] && this.ring < 0.5)) return;
    this.hand[0] = WISH / LIGHT;
    ui.done[0] = true;
    this.spark = 1;
    this.dirty = true;
    this.wake();
  }
  private dab(x0: number, z0: number, x1: number, z1: number) {
    const [px, pz, half] = this.pad;
    const to = (x: number, z: number) => [((x - px) / half + 1) * (INK / 2), ((z - pz) / half + 1) * (INK / 2)];
    const [a, b] = [to(x0, z0), to(x1, z1)];
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2));
    for (let k = 1; k <= n; k++) {
      const [x, y] = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n];
      for (let j = Math.max(0, Math.floor(y - 9)); j <= Math.min(INK - 1, y + 9); j++)
        for (let i = Math.max(0, Math.floor(x - 9)); i <= Math.min(INK - 1, x + 9); i++) {
          const v = clamp((7.6 - Math.hypot(i - x, j - y)) / 2.6, 0, 1);
          if (v > this.pen[j * INK + i]) this.pen[j * INK + i] = v;
        }
    }
    fit(this.pen, INK, INK, this.want);
  }
  private paint(x0: number, z0: number, x1: number, z1: number) {
    const d = this.plate.layers[0].dials;
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.6));
    for (let k = 1; k <= n; k++) {
      const [x, z] = [x0 + ((x1 - x0) * k) / n, z0 + ((z1 - z0) * k) / n];
      for (let j = Math.max(0, Math.floor(z - 2)); j <= Math.min(27, z + 2); j++)
        for (let i = Math.max(0, Math.floor(x - 2)); i <= Math.min(27, x + 2); i++) {
          const near = clamp(1.7 - Math.hypot(i - x, j - z), 0, 1);
          const at = j * 28 + i;
          if (near > 0 && !(j === 0 && i < 3)) d[at] = clamp(d[at] + ui.brush * 0.012 * near, -0.05, 0.05);
        }
    }
    ui.painted = true;
    this.dirty = true;
    this.judge();
  }

  /* ---------- time ---------- */
  wake() {
    if (this.going || !this.scene) return;
    this.going = true;
    this.was = performance.now();
    requestAnimationFrame(this.step);
  }
  private step = (now: number) => {
    const dt = clamp((now - this.was) / 1000, 0, 0.05);
    this.was = now;
    let busy = !!this.drag;

    if (this.trip) {
      const m = this.trip;
      m.t += dt / m.len;
      const u = m.t >= 1 ? 1 : m.t < 0.5 ? 4 * m.t ** 3 : 1 - (2 - 2 * m.t) ** 3 / 2;
      this.s = m.from + (m.to - m.from) * u;
      if (m.t >= 1) {
        this.trip = null;
        ui.moving = false;
      }
      const c = Math.min(CHAPTERS - 2, Math.floor(this.s));
      const n = Math.round(DIALS[c] * (DIALS[c + 1] / DIALS[c]) ** (this.s - c));
      if (n !== ui.dials) ui.dials = n;
      this.dirty = busy = true;
    }

    if (this.teach(dt, now)) busy = true;

    // the light changes softly
    let moved = 0;
    const k = 1 - Math.exp(-dt * (this.fast > 0 ? 14 : 11));
    for (let i = 0; i < 784; i++) {
      const d = this.want[i] - this.light[i];
      this.light[i] += d * k;
      moved += Math.abs(d);
    }
    const low = ui.at === 0 ? [LIGHT, 0, 0] : CARDS[ui.card].lights;
    for (let i = 0; i < 3; i++) {
      const d = low[i] - this.low[i];
      this.low[i] += d * k;
      moved += Math.abs(d) * 4;
    }
    if (moved < 0.15) {
      this.light.set(this.want);
      this.low = [...low];
    } else busy = true;
    const ring = ui.done[0] && ui.at === 0 ? 0 : 1;
    if (Math.abs(ring - this.ring) > 0.004) {
      this.ring += (ring - this.ring) * (1 - Math.exp(-dt * 5));
      busy = true;
    }
    if (this.spark > 0) {
      this.spark = Math.max(0, this.spark - dt * 1.4);
      busy = true;
    }

    if (this.dirty || this.flashing) {
      const soft = this.trip || this.fast > 0 || this.drag ? 1 : 1 - Math.exp(-dt * 16);
      this.write(soft, !!this.trip);
      busy = true;
      this.dirty = this.rest > 0.002;
    }

    this.draw();
    if (busy) requestAnimationFrame(this.step);
    else this.going = false;
  };

  /** While Nudge is held: first one can follow every single one, then they come too fast to see. */
  private teach(dt: number, now: number): boolean {
    const b = this.board;
    if (this.beat) {
      const q = this.beat;
      q.t += (dt * 1000) / q.len;
      const back = clamp((q.t - 0.34) / 0.42, 0, 1);
      b.back = [back, back > 0 && back < 1 ? clamp((q.len - 90) / 260, 0, 1) : 0];
      this.gaps();
      if (q.t >= 0.72 && !q.told) {
        q.told = true;
        this.nudge();
      }
      if (q.t >= 1) {
        this.beat = null;
        b.back = [0, 0];
        this.judge();
        if (ui.held) {
          if (q.len > 1000 / Math.min(12, FASTEST[ui.at])) this.start();
          else if (FASTEST[ui.at] <= 12) this.beat = { t: 0, len: 1000 / FASTEST[ui.at], told: false }, this.next();
          else this.fast = 12;
        }
      }
      return true;
    }
    if (!ui.held || this.fast <= 0) return false;
    this.fast = Math.min(FASTEST[ui.at], this.fast * Math.exp(dt * 1.7));
    this.owed = Math.min(this.owed + dt * this.fast, this.fast * 0.1 + 1);
    const t0 = performance.now();
    while (this.owed >= 1 && performance.now() - t0 < 8) {
      // not every one of them is shown: a picture that changes more often than twice a second would only flicker
      const n = ui.seen[ui.at];
      const k = (n * 7919) % (LEARN / 10);
      const i = ui.at === 2 ? (n % 2 ? k * 10 + OTHERS[(n >> 1) % 9] : k * 10 + FIRST) : (n * 7919) % LEARN;
      if (now - this.showAt > 420) {
        this.showAt = now;
        this.lay(i);
      }
      const was = this.shown;
      this.shown = i;
      this.nudge();
      this.shown = was;
      this.owed--;
    }
    if (now - this.testAt > 200) {
      this.testAt = now;
      this.judge();
    }
    return true;
  }
  /** How much brighter each lamp should be, for the wish that runs back down. */
  private gaps() {
    const { board: b, glow } = this;
    b.gap.fill(0);
    const c = ui.at;
    if (c < 4) for (let j = 0; j < 10; j++) b.gap[j] = this.wish(c, j) - glow[SIGNED + j];
    else {
      for (let d = 0; d < 10; d++) b.gap[FRONT + d] = this.wish(c, d) - glow[SIGNED + d];
      const { dials } = this.deep.layers[1];
      for (let i = 0; i < FRONT; i++) for (let d = 0; d < 10; d++) b.gap[i] += dials[d * 129 + i] * b.gap[FRONT + d];
    }
  }

  private draw() {
    const { scene, board: b, size, poses } = this;
    const c = Math.min(CHAPTERS - 2, Math.floor(this.s));
    const { aim, pad } = stand(b, poses[c], poses[c + 1], this.s - c, ui.dials);
    this.pad = pad;
    this.view = camera(aim, size.w, size.h);
    this.lamps();
    this.tell();
    const { ink, pen, light } = this;
    for (let q = 0; q < ink.length; q++) ink[q] = 255 * (ui.mine && !this.foreign ? Math.min(1, pen[q]) : light[Math.floor(q / (INK * 5)) * 28 + Math.floor((q % INK) / 5)]);
    scene!.ink(ink);
    const shine: [number, number, number, number][] = [];
    for (let d = 0; d < 10; d++) {
      const o = (SIGNED + d) * LAMP;
      if (d === FIRST || this.s > 2.02) shine.push([b.lamps[o], b.lamps[o + 1], b.lamps[o + 2], b.lamps[o + 4] * b.lamps[o + 3] ** 0 * 0.02]);
    }
    scene!.draw({ w: size.w, h: size.h, dpr: Math.min(devicePixelRatio || 1, 2), camera: this.view, boards: [b], pad: [pad[0], pad[1], pad[2]], padOn: pad[3], shine, mirror: 0.1 * smooth((this.s - 3.5) * 2), bloom: 0.85, expose: 1.2 });
  }

  private toldAt = 0;
  /** The sum of the lamp in question, for the words. */
  private tell() {
    const c = Math.round(this.s);
    const now = performance.now();
    const { hand, low, light, glow } = this;
    if (c < 2) {
      ui.terms = (c === 0 ? [0] : [0, 1, 2]).map((i) => ({ light: low[i], dial: hand[i] }));
      ui.more = 0;
      ui.out = glow[SIGNED + FIRST];
      return;
    }
    let top = FIRST;
    if (c > 2) for (let d = 0; d < 10; d++) if (glow[SIGNED + d] > glow[SIGNED + top]) top = d;
    ui.sure = glow[SIGNED + top];
    ui.says = ui.sure > 0.02 ? top : -1;
    if (this.fast > 0 && now - this.toldAt < 140) return;
    this.toldAt = now;
    const net = this.net(c);
    const last = net.layers[net.layers.length - 1];
    const from = c === 4 ? glow : light;
    const row = c === 2 ? 0 : top * (last.lights + 1);
    const best: [number, number][] = [];
    for (let i = 0; i < last.lights; i++) {
      if (from[i] < 0.04) continue;
      const v = Math.abs(from[i] * last.dials[row + i]) + from[i] * 1e-4;
      if (best.length < ui.room || v > best[best.length - 1][0]) {
        best.push([v, i]);
        best.sort((x, y) => y[0] - x[0]);
        if (best.length > ui.room) best.pop();
      }
    }
    ui.terms = best.map(([, i]) => ({ light: from[i], dial: last.dials[row + i] }));
    ui.more = last.lights + 1 - best.length;
    ui.out = glow[SIGNED + (c === 2 ? FIRST : top)];
  }

  /** For tests, and for words that lie on the picture: where a point of the table is on the screen, in CSS pixels. */
  at(x: number, y: number, z: number): [number, number] {
    const [u, v] = project(this.view!, [x, y, z]);
    return [u * this.size.w, v * this.size.h];
  }
  get padAt() {
    return this.pad;
  }
  get error() {
    return this.scene?.gl.getError() ?? -1;
  }
  get plateAt() {
    return [...this.board.plates.subarray(FIRST * PLATE, FIRST * PLATE + 3)];
  }
}
export const story = new Story();

/**
 * The reader as a thing in somebody else's room: a slab of black glass with 101,770 dials in it, ten globes that stand
 * behind them, and a pad to write on. It draws itself with the host's WebGL2 context into whatever the host has bound, for
 * the host's camera, in linear light; it learns in a worker of its own, by the same rule as in the app.
 *
 * Lengths are metres on the slab: x to the right, z towards the visitor, y up; the origin is the middle of its front edge.
 */
import { LEARN, LETTERS, TEST } from '../data/sheet';
import { lesson, picture } from '../net/lesson';
import { Net } from '../net/net';
import { fit, type Pictures } from '../net/pictures';
import { School } from '../net/school';
import Teacher from '../net/teacher?worker&inline';
import { pose, SIGNED, stand } from '../story/poses';
import { Reader } from '../story/reader';
import type { Heard } from '../story/sound';
import { AT, DIALS, FRONT } from '../story/table';
import { cameraOf } from '../view/camera';
import type { Tidy, Turn } from '../view/gl';
import { LAMP, Scene } from '../view/scene';

export { Ears } from '../story/sound';

export interface TableOptions {
  /** Folder with digits.webp, and recursive.woff2 for the digits on the globes. */
  base: string;
  /** The size of one dial, in metres. */
  dial?: number;
  /** Awaited before every step that may hold up the page (the signs, each program, the first try): the host lets the next one come when nobody moves. Without it they come by themselves, with pauses. */
  turn?: Turn;
  /**
   * Whatever the table does on the card between two pictures of yours is run through this, and you put your own context right
   * afterwards, as after `draw` (three.js: `renderer.resetState()`). Then the card is asked nothing. Without it the table reads
   * some thirty settings and puts them back, and in Safari the first of these questions waits for everything the card has to do.
   */
  tidy?: Tidy;
}
type Matrix = ArrayLike<number>;

const INK = 140;
const FASTEST = 7000;
/** The slab, in dials: left, rear, right, front. */
const SLAB: [number, number, number, number] = [-240, -372, 448, 44];
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export class NeuralTable {
  /** Metres: how wide the slab is, how deep, and how high the globes reach above it. */
  readonly size: { w: number; d: number; h: number };
  /** Say what is heard; `Ears` makes it into sound. */
  heard: (what: Heard, much?: number, more?: number) => void = () => {};

  private reader = new Reader();
  private poses = DIALS.map((_, c) => pose(c, 2560, 1080, [0, 0, 1, 1]));
  private pad = this.poses[AT.deep].pad;
  private at: (x: number, z: number) => [number, number];
  private shown = 3;
  private seen_ = 0;
  private right_ = 0;
  private mine = false;
  private held = false;
  private fast = false;
  private beat: { t: number; len: number; told: boolean } | null = null;
  private beats = 0;
  private showAt = 0;
  private testAt = 0;
  private now = 0;
  private dirty = true;
  private pen = new Float32Array(INK * INK);
  private ink = new Uint8Array(INK * INK);
  private last: [number, number] | null = null;
  private restAt = -9;

  private constructor(private scene: Scene, private school: School, private pictures: Pictures, private unit: number) {
    this.size = { w: (SLAB[2] - SLAB[0]) * unit, d: (SLAB[3] - SLAB[1]) * unit, h: 77 * unit };
    this.at = (x, z) => [x / unit + (SLAB[0] + SLAB[2]) / 2, z / unit + SLAB[3]];
    this.reader.board.inTurn = true;
    this.school.onnews = () => {
      this.seen_ = this.school.n;
      this.dirty = true;
    };
  }
  /**
   * What has to be worked out before the first picture, a few milliseconds at a time: whoever waits for it has pictures of his
   * own to draw. The first picture is already the one that stays, always the same: a host can lay a still of it there until the
   * part is built, and nothing jumps.
   */
  private *begin(): Generator<void> {
    const { reader } = this;
    this.lay(3);
    yield;
    yield* this.judging();
    reader.light.set(reader.want);
    for (let k = 0; k < 40; k++) {
      this.stand();
      if (k % 5 === 4) yield;
    }
    reader.write(AT.deep, DIALS[AT.deep], 1, true);
    this.dirty = false;
  }
  /** Puts plates and lamps where they belong and works out how bright every lamp is. */
  private stand() {
    stand(this.reader.board, this.poses, AT.deep, DIALS[AT.deep]);
    this.reader.lamps(AT.deep, DIALS[AT.deep], this.mine ? 0 : 1, (d) => (d === this.shown % 10 ? 1 : 0));
  }
  static async set(gl: WebGL2RenderingContext, o: TableOptions): Promise<NeuralTable> {
    const base = o.base.replace(/\/?$/, '/');
    if (!document.fonts.check('600 40px "Recursive Variable"') || ![...document.fonts].some((f) => /Recursive Variable/.test(f.family)))
      await new FontFace('Recursive Variable', `url(${base}recursive.woff2)`, { weight: '300 1000' }).load().then((f) => document.fonts.add(f)).catch(() => {});
    await document.fonts.load('600 40px "Recursive Variable"').catch(() => []);
    const school = new School(() => new Teacher());
    const pictures = await school.pictures(`${base}digits.webp`);
    await o.turn?.();
    const make = () => new Scene(gl, 0, o.turn, o.tidy);
    const scene = o.tidy ? o.tidy(make) : make();
    await scene.built; // whoever used a program before it is built would hold up the whole room
    await o.turn?.();
    const table = new NeuralTable(scene, school, pictures, o.dial ?? 0.0016);
    for (const _ of table.begin()) await o.turn?.();
    return table;
  }
  /** Gives everything back to the card and sends the teacher home. After that it cannot be drawn any more. */
  dispose() {
    this.release();
    this.school.close();
    this.scene.dispose();
  }
  /** What it holds on the card, in bytes. */
  get holds(): number {
    return this.scene.holds;
  }

  /* ---------- what it says ---------- */
  /** Pictures it has been nudged with; how many of 100 it has never seen come out right. */
  get seen() {
    return this.seen_;
  }
  get right() {
    return this.right_;
  }
  /** The brightest globe (-1: all dark), and how bright it is, 0 to 1. */
  get says(): { digit: number; sure: number } {
    const g = this.reader.glow.subarray(SIGNED);
    let top = 0;
    for (let d = 1; d < 10; d++) if (g[d] > g[top]) top = d;
    return { digit: g[top] > 0.02 ? top : -1, sure: g[top] };
  }
  get words(): { big: string; line: string } {
    const { digit, sure } = this.says;
    if (this.mine && this.seen_) return digit < 0 ? { big: 'It says nothing', line: 'All ten stay dark.' } : { big: `It says ${digit}`, line: `with ${Math.round(sure * 100)} % light` };
    if (!this.seen_) return { big: '101,770 dials', line: 'None of them knows anything yet.' };
    return { big: `${this.right_} of 100 right`, line: `after ${this.seen_.toLocaleString('en-US')} pictures` };
  }
  /** The ten globes, for light in the host's room: middle in metres, radius, how bright. */
  get globes(): { x: number; y: number; z: number; r: number; glow: number }[] {
    const { lamps } = this.reader.board;
    const { unit: u } = this;
    return Array.from({ length: 10 }, (_, d) => {
      const o = (SIGNED + d) * LAMP;
      return { x: (lamps[o] - (SLAB[0] + SLAB[2]) / 2) * u, y: lamps[o + 1] * u, z: (lamps[o + 2] - SLAB[3]) * u, r: lamps[o + 3] * u, glow: lamps[o + 4] };
    });
  }
  /** The pad: middle and half its size, in metres on the slab. */
  get paper(): { x: number; z: number; half: number } {
    const [x, z, h] = this.pad;
    return { x: (x - (SLAB[0] + SLAB[2]) / 2) * this.unit, z: (z - SLAB[3]) * this.unit, half: h * this.unit };
  }

  /* ---------- hands ---------- */
  /** A finger on the slab. True if it is on the pad and writes; then keep calling it until `lift`. */
  write(x: number, z: number): boolean {
    const [px, pz, h] = this.pad;
    const [X, Z] = this.at(x, z);
    const p: [number, number] = [((X - px) / h + 1) * (INK / 2), ((Z - pz) / h + 1) * (INK / 2)];
    if (!this.last) {
      if (Math.abs(X - px) > h * 1.1 || Math.abs(Z - pz) > h * 1.1) return false;
      this.release();
      if (!this.mine || this.now - this.restAt > 1.3) this.pen.fill(0);
      this.mine = true;
      this.last = p;
    }
    const [a, b] = this.last;
    const far = Math.hypot(p[0] - a, p[1] - b);
    const n = Math.max(1, Math.ceil(far / 2));
    for (let k = 1; k <= n; k++) {
      const [u, v] = [a + ((p[0] - a) * k) / n, b + ((p[1] - b) * k) / n];
      for (let j = Math.max(0, Math.floor(v - 9)); j <= Math.min(INK - 1, v + 9); j++)
        for (let i = Math.max(0, Math.floor(u - 9)); i <= Math.min(INK - 1, u + 9); i++) this.pen[j * INK + i] = Math.max(this.pen[j * INK + i], clamp((7.6 - Math.hypot(i - u, j - v)) / 2.6, 0, 1));
    }
    this.heard('pen', far / 8);
    this.last = p;
    fit(this.pen, INK, INK, this.reader.want);
    return true;
  }
  lift() {
    this.last = null;
    this.restAt = this.now;
    this.heard('pen');
  }
  /** The amber key goes down. The longer it stays down, the faster it learns. */
  press() {
    this.held = true;
    this.beats = 0;
    if (this.mine) this.lay(picture('deep', this.seen_));
  }
  release() {
    this.held = false;
    this.beat = null;
    this.reader.board.back = [0, 0];
    if (!this.fast) return;
    this.fast = false;
    this.school.stop();
    this.heard('rain');
  }
  /** Shows it somebody's digit, or somebody's letter: it will call that a digit too. */
  show(what: number | 'letter') {
    this.release();
    this.lay(what === 'letter' ? LEARN + TEST + Math.floor(Math.random() * LETTERS) : LEARN + Math.floor(Math.random() * (TEST / 10)) * 10 + what);
    this.pen.fill(0);
    this.mine = true;
    this.last = null;
  }
  /** Everything it has learned is gone. */
  forget() {
    this.release();
    this.school.drop();
    this.reader.deep = new Net([784, FRONT, 10], 4 + (this.seen_ % 97));
    this.seen_ = 0;
    this.dirty = true;
    this.judge();
  }
  private lay(i: number) {
    this.shown = i;
    this.pictures.points(i, this.reader.want);
    this.mine = false;
  }
  private judge() {
    for (const _ of this.judging());
  }
  private *judging(): Generator<void> {
    let n = 0;
    for (let k = 0; k < 100; k++) {
      const i = LEARN + ((k * 7) % (TEST / 10)) * 10 + (k % 10);
      const { which, bright } = this.pictures.lights(i);
      this.reader.deep.look(which, bright);
      if (this.reader.deep.says === i % 10) n++;
      if (k % 10 === 9) yield;
    }
    this.right_ = n;
  }

  /* ---------- time ---------- */
  /** Lets time pass, in seconds. True when it has to be drawn again although nobody has moved. */
  update(dt: number): boolean {
    const { reader, school } = this;
    this.now += dt;
    let busy = this.held || school.open;
    if (this.held && !this.fast && !(school.open && !this.beat)) {
      let left = Math.min(dt, 0.5) * 1000;
      while (left > 0 && !this.fast) {
        if (!this.beat) {
          if (this.beats > 0 || this.seen_ > 0) this.lay(picture('deep', this.seen_));
          this.beat = { t: 0, len: Math.max(60, 1150 * 0.7 ** this.beats++), told: false };
        }
        const q = this.beat;
        const takes = Math.min(left, (1 - q.t) * q.len);
        q.t += takes / q.len + 1e-6;
        left -= Math.max(takes, 0.5);
        const back = clamp((q.t - 0.34) / 0.42, 0, 1);
        reader.board.back = [back, back > 0 && back < 1 ? clamp((q.len - 90) / 260, 0, 1) : 0];
        this.gaps();
        if (q.t >= 0.72 && !q.told) {
          q.told = true;
          this.heard('turned', 30, 0.8);
          lesson('deep', reader.deep, this.seen_++, { pictures: this.pictures, book: null });
          this.dirty = true;
        }
        if (q.t >= 1) {
          this.beat = null;
          reader.board.back = [0, 0];
          this.judge();
          if (q.len <= 84) {
            this.fast = true;
            school.teach('deep', reader.deep, this.seen_, 12, FASTEST);
          }
        }
      }
    }
    if (this.fast) {
      if (this.now - this.showAt > 0.42) {
        this.showAt = this.now;
        this.lay(picture('deep', this.seen_));
      }
      if (this.now - this.testAt > 0.22) {
        this.testAt = this.now;
        this.judge();
        this.heard('rain', clamp(Math.log(1 + school.rate / 12) / 4, 0, 1), 1 - this.right_ / 100);
      }
    }
    const k = 1 - Math.exp(-Math.min(dt, 0.05) * 11);
    let moved = 0;
    for (let i = 0; i < 784; i++) {
      const d = reader.want[i] - reader.light[i];
      reader.light[i] += d * k;
      moved += Math.abs(d);
    }
    if (moved < 0.15) reader.light.set(reader.want);
    else busy = true;
    if (this.dirty || reader.turning.hot > 0.01) {
      reader.write(AT.deep, DIALS[AT.deep], this.fast ? 1 : 1 - Math.exp(-dt * 16));
      this.dirty = reader.turning.rest * reader.board.gain > 0.002;
      busy = true;
    }
    return busy;
  }
  /** How much brighter each lamp should be: this runs back down the beams. */
  private gaps() {
    const { board, glow, deep } = this.reader;
    board.gap.fill(0);
    for (let d = 0; d < 10; d++) board.gap[FRONT + d] = (d === this.shown % 10 ? 1 : 0) - glow[SIGNED + d];
    const { dials } = deep.layers[1];
    for (let i = 0; i < FRONT; i++) for (let d = 0; d < 10; d++) board.gap[i] += dials[d * 129 + i] * board.gap[FRONT + d];
  }

  /**
   * Draws the slab, the dials, the light on its way and the globes into the framebuffer that is bound, w x h pixels of it,
   * in linear light. `model` puts the slab into the room (its own metres to the room's). Have your opaque things drawn
   * already and leave the depth test on: what stands in front of the table then hides it. Afterwards the context's state
   * is no longer yours (three.js: renderer.resetState()).
   */
  draw(camera: { projection: Matrix; view: Matrix; model: Matrix }, w: number, h: number, dpr = 1) {
    const { reader, unit: u, scene } = this;
    const b = reader.board;
    this.stand();
    const own = this.mine && this.pen.some((v) => v > 0);
    for (let q = 0; q < this.ink.length; q++) this.ink[q] = 255 * (own ? Math.min(1, this.pen[q]) : reader.light[Math.floor(q / (INK * 5)) * 28 + Math.floor((q % INK) / 5)]);
    scene.ink(this.ink);
    // from the table's own numbers to metres on the slab, then into the room
    const m = camera.model;
    const [ox, oz] = [-((SLAB[0] + SLAB[2]) / 2) * u, -SLAB[3] * u];
    const model = Array.from({ length: 16 }, (_, i) => (i < 12 ? m[i] * u : m[i] + m[i - 12] * ox + m[i - 4] * oz));
    const { gl } = scene;
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    const shine: [number, number, number, number][] = [];
    for (let d = 0; d < 10; d++) {
      const o = (SIGNED + d) * LAMP;
      shine.push([b.lamps[o], b.lamps[o + 1], b.lamps[o + 2], b.lamps[o + 4] * 0.02]);
    }
    const [px, pz, ph] = this.pad;
    scene.paint({ w: w / dpr, h: h / dpr, dpr, camera: cameraOf(camera.projection, camera.view, model), boards: [b], pad: [px, pz, ph], padOn: 1, shine, mirror: 0.1, bloom: 0, expose: 1, slab: SLAB }, w, h);
  }
}

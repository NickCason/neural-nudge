/**
 * What happens on the table: turning, painting, writing, nudging, and the way from one chapter to the next. Everything a
 * lamp shows is worked out by the networks in src/net; this file only decides what light falls where, and when.
 */
import { LEARN, LETTERS, TEST } from '../data/sheet';
import { type Book, FIRST, type Kind, lesson, OTHERS, picture, read, WINDOW } from '../net/lesson';
import { lamp, Net } from '../net/net';
import { fit, lightsOf, type Pictures } from '../net/pictures';
import { School } from '../net/school';
import { type Aim, between, camera, type Camera, onTable, project } from '../view/camera';
import { KINDS_OF_LIGHT, VARIANTS } from '../view/plain';
import { FlatScene } from '../view/flat';
import { LAMP, PLATE, Scene } from '../view/scene';
import { closest, type Place, seenFrom, variantOf, way } from './flight';
import { aimAt, dialsAt, newReader, newWriter, pose, SIGNED, smooth, stand, type Part, type Pose } from './poses';
import { CARDS, LIGHT, Reader, WISH } from './reader';
import type { Heard } from './sound';
import { AT, CHAPTERS, DESK, DIALS, FRONT, grids, PER_TILE, plain, tile } from './table';
import { newNet, spell, Writer } from './writer';

export { CARDS } from './reader';
export interface Term {
  light: number;
  dial: number;
}
/** What the words on the screen may read. */
export const ui = $state({
  live: false,
  failed: false,
  /** No graphics card for us: the table is drawn flat, and nobody can fly down to the plain. */
  flat: false,
  /** The handwriting is there; the book is there; somebody teaches away from the page (very old browsers cannot do that, and without it there are no games). */
  ready: false,
  book: false,
  taught: false,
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
  /** The first dials for the keyboard: where they are on the screen and how large, and how far they are turned. */
  grips: [] as [number, number, number][],
  turned: [0, 0, 0],
  /** How many terms of a long sum there is room for. */
  room: 2,
  /** Three dials: which of the two pictures lies under them, and what the lamp makes of both. */
  card: 0,
  cards: [0, 0],
  /** Pictures (or rounds, or letters) it has been nudged with. */
  seen: Array(CHAPTERS).fill(0) as number[],
  /** How many of 100 it has never been nudged with come out right. */
  right: [0, 0, 50, 0, 0, 0, 0],
  held: false,
  /** 1 paints amber, -1 blue. */
  brush: 1,
  painted: false,
  /** The visitor has written something; what the brightest lamp says to it (-1: all dark), and how bright that is. */
  mine: false,
  says: -1,
  sure: 0,
  /** What the writer has written, and whether it is looking at the book just now (then: which letter comes next there). */
  text: '',
  next: '',
  /** Down on the plain: the dial one looks at. */
  down: false,
  flying: false,
  spot: null as { light: number; dial: number; out: number; home: boolean } | null,
});

/** A game that has the table to itself for a while; the walk waits until it is over. Places on the table as everywhere, `at` in CSS pixels. */
export interface Game {
  /** The table is free for it now. */
  begin(): void;
  /** A finger comes down on the table: true if the game takes it. Then where it goes, and that it is gone. */
  down(x: number, z: number, at: [number, number]): boolean;
  move(x: number, z: number): void;
  up(): void;
  /** What the pointer looks like there. */
  shape(x: number, z: number, at: [number, number]): string;
  /** Lets time pass; true if something is moving. */
  step(dt: number, now: number): boolean;
  /** How bright a lamp of the reader should be; its ring shows it. */
  wish(d: number): number;
  /** Rings round the ten lamps. */
  readonly rings: boolean;
  /** Nudge may be held. */
  readonly may: boolean;
  /** How quickly the light follows the hand. */
  readonly quick?: number;
  /** A dial of 1 / gain is shown fully turned; where the dials turn by less than usual, a game asks for more. */
  readonly gain?: number;
  /** Nudge has been pressed. */
  press?(): void;
  /** Nobody is looking at the page any more. */
  pause?(): void;
  /** Where the picture lies, if not where the walk has it. */
  readonly pad?: Pose['pad'] | null;
  /** Last of all before the table is drawn. */
  dress(): void;
  /** Where one looks from, if not from where the walk does. */
  view?(w: number, h: number, part: Part): Aim | null;
  /** Puts everything back as it was. */
  leave(): void;
}
const KIND: (Kind | null)[] = [null, null, 'plate', 'ten', 'deep', 'writer', null];
/** How many a second it may get to when Nudge is held. */
const FASTEST = [0, 9, 60, 900, 7000, 14000, 0];
const TURN = 2.55; // radians from zero to full
const THREE = 0.3; // how far a nudge turns the three dials
const INK = 140;

const calm = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);
type Two = [number, number];
/** The part of the screen that the words leave free in a chapter, or in the game that is played there. */
export type Layout = (w: number, h: number, chapter: number, game?: boolean) => Part;

class Story {
  readonly reader = new Reader();
  readonly writer = new Writer();
  pictures: Pictures | null = null;
  book: Book | null = null;
  readonly school = new School(() => new Worker(new URL('../net/teacher.ts', import.meta.url), { type: 'module' }));

  private scene: Scene | FlatScene | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private poses: Pose[] = [];
  private view: Camera | null = null;
  pad: Pose['pad'] = [0, 0, 1, 0];
  private size = { w: 1, h: 1 };
  tall: boolean | null = null;
  private part: Layout = () => [0, 0, 1, 1];

  /** Where one is on the way back: 0 is the single dial, 6 the plain. */
  private s = 0;
  private trip: { from: number; to: number; t: number; len: number } | null = null;

  /** The picture that lies under the plates; its last figure is the digit on it. */
  shown = 0;
  readonly pen = new Float32Array(INK * INK);
  private ink = new Uint8Array(INK * INK);
  private restAt = 0;
  foreign = false;
  private ring = 1;
  private spark = 0;
  /** The dials on the sheets are not yet where they should be. */
  dirty = true;

  private beat: { t: number; len: number; told: boolean } | null = null;
  private beats = 0;
  private fast = false;
  private showAt = 0;
  private testAt = 0;
  /** What a visitor in a hurry has skipped, the networks learn by themselves. */
  private homework: { c: number; upto: number }[] = [];
  lines = 0;
  /** The game that is on, if any. */
  game: Game | null = null;

  /** Over the plain: which copy the camera counts from, where it is, and where it is going. */
  private origin: Two = [0, 0];
  private aim: Aim | null = null;
  private flight: { from: Aim; to: Aim; t: number; len: number; then: () => void } | null = null;
  private back: { from: Aim; t: number } | null = null;
  private place: Place | null = null;
  private pin: [number, number, number] = [0, 0, 0];
  private time = 4;
  private show = new Uint8Array(785 * VARIANTS * KINDS_OF_LIGHT);
  private factsAt = -1e9;
  private stale = true;

  private drag: { kind: 'turn' | 'write' | 'paint' | 'game'; id: number; dial: number; angle: number; x: number; z: number } | null = null;
  private tap: { id: number; x: number; y: number } | null = null;
  private going = false;
  private was = 0;
  /**
   * If pictures come too slowly, they get a little coarser. If that does not help, it is not the card's fault (a phone that
   * saves its battery, say), and they are made as fine as before. `fine` is 1 for the screen's own; the rest is the count.
   */
  private fine = 1;
  private run = 0;
  private pace = { n: 0, sum: 0, before: 0, settled: false };

  /* ---------- the stage ---------- */
  /** Whoever makes the sounds hangs in here. */
  heard: (what: Heard, much?: number, more?: number) => void = () => {};
  /** Called when the graphics card has let go of the canvas: whoever owns the page gives it a new one. */
  lost: () => void = () => {};

  /** Each try gets a canvas of its own, and asks for another kind of card: one that has lost its card never gets it back. */
  attach(canvas: HTMLCanvasElement, tries: number, flat: boolean, part: Layout) {
    this.scene = flat ? new FlatScene(canvas) : new Scene(canvas, tries);
    if (this.badge) this.scene.badge(this.badge);
    ui.flat = flat;
    this.canvas = canvas;
    this.part = part;
    canvas.addEventListener('pointerdown', this.down);
    canvas.addEventListener('pointermove', this.move);
    canvas.addEventListener('pointermove', this.over);
    canvas.addEventListener('pointerup', this.up);
    canvas.addEventListener('pointercancel', this.up);
    canvas.addEventListener('wheel', this.wheel, { passive: false });
    canvas.addEventListener('webglcontextlost', this.gone);
    if (!ui.live) {
      this.school.onnews = () => this.news();
      addEventListener('resize', this.resize);
      // back from another app or tab: draw once more, whatever the system has kept
      document.addEventListener('visibilitychange', () => (document.hidden ? this.game?.pause?.() : this.wake()));
      addEventListener('pageshow', () => this.wake());
      this.beckon(2200);
    }
    this.resize();
    this.stale = true;
    this.factsAt = -1e9;
    ui.live = true;
    ui.failed = false;
    this.wake();
    if (this.early) this.go(this.early);
    this.early = 0;
  }
  /** Where somebody wanted to go before the scene was there. */
  private early = 0;
  private badge: HTMLCanvasElement | null = null;
  /** A sign of the visitor's own, 128 x 128, white on black: a lamp bears it that asks for number OWN. */
  wear(sign: HTMLCanvasElement) {
    this.badge = sign;
    this.scene?.badge(sign);
    this.wake();
  }
  detach() {
    this.scene = null;
    this.canvas = null;
    this.drag = this.tap = null;
  }
  private gone = (e?: Event) => {
    e?.preventDefault();
    if (!this.scene) return;
    this.detach();
    this.lost();
  };
  resize = () => {
    const [w, h] = [innerWidth, innerHeight];
    this.size = { w, h };
    ui.room = w < h ? 1 : 2;
    if (this.tall !== w < h) {
      this.tall = w < h;
      const { reader, writer } = this;
      reader.board = newReader(this.tall);
      const old = writer.board;
      writer.board = newWriter(this.tall);
      [writer.board.gain, writer.board.threads] = [old.gain, old.threads];
      const [, , a, b] = grids(this.tall);
      writer.size = [a.lamp.r, b.lamp.r];
      this.stale = this.dirty = true;
      if (this.s > AT.deep) writer.put(ui.dials, 1, true);
    }
    this.poses = DIALS.map((_, c) => pose(c, w, h, this.part(w, h, c)));
    if (this.place) this.aim = this.above(this.place);
    else this.aim = this.game ? this.seen() : null;
    this.wake();
  };
  /** Fetches the handwriting. */
  async fetch(url: string) {
    this.pictures = await this.school.pictures(url);
    ui.taught = this.school.there;
    ui.ready = true;
    this.lay(3);
    this.wake();
  }
  /** The book has arrived. */
  lend(b: Book) {
    this.book = this.writer.book = b;
    this.school.send({ do: 'book', letters: b.letters });
    ui.book = true;
    this.wake();
  }
  /** Puts a picture under the plates. */
  lay(i: number) {
    if (!this.pictures) return;
    this.shown = i;
    this.pictures.points(i, this.reader.want);
    ui.mine = false;
  }

  /** Where one looks from in a game. */
  private seen(): Aim | null {
    const { w, h } = this.size;
    return this.game?.view?.(w, h, this.part(w, h, ui.at, true)) ?? null;
  }
  /** A game begins: what the walk was busy with stops, and the camera goes where the game wants it. */
  play(g: Game) {
    this.touched();
    this.let();
    this.beat = null;
    this.homework = [];
    this.school.drop();
    this.game = g;
    g.begin();
    this.back = null;
    const to = this.seen();
    if (to) this.launch(aimAt(this.poses, this.s), to, () => {});
    this.wake();
  }
  /** The game wants to look from somewhere else now, or from where the walk does. */
  lookAgain() {
    const walk = aimAt(this.poses, this.s);
    this.launch(this.aim ?? walk, this.seen() ?? walk, () => (this.aim = this.seen()));
  }
  /** Where the walk has the pad at a stop. */
  padOf(chapter: number): Pose['pad'] {
    return this.poses[chapter].pad;
  }
  /** It is over: everything back to where the walk was. */
  stop() {
    const { game } = this;
    if (!game) return;
    this.let();
    this.drag = null;
    game.leave();
    this.game = null;
    this.dirty = this.stale = true;
    this.judge();
    // the camera goes back on the way, wherever the walk goes on to
    if (this.aim) this.back = { from: this.aim, t: 0 };
    this.aim = this.flight = null;
    ui.flying = false;
    this.wake();
  }

  go(chapter: number) {
    const to = clamp(chapter, 0, CHAPTERS - 1);
    if (!this.poses.length) {
      this.early = to;
      return;
    }
    this.stop();
    if (this.place || this.flight) {
      // first up from the plain, then on
      if (to === AT.plain) return this.surface();
      if (this.place) this.surface(() => this.go(to), 0.5);
      else {
        const { then } = this.flight!;
        this.flight!.then = () => {
          then();
          this.go(to);
        };
      }
      return;
    }
    if (to === ui.at && !this.trip) return;
    this.touched();
    this.let();
    this.beat = null;
    ui.at = to;
    if (to === AT.three && this.s < 1) this.pick(0);
    // What one plate has learned stays when nine others join it.
    if (to >= AT.ten && ui.seen[AT.ten] === 0) this.reader.ten.layers[0].dials.set(this.reader.plate.layers[0].dials, FIRST * 785);
    if (to >= AT.writer && ui.seen[AT.deep] < 6000) this.study(AT.deep, 14000);
    if (to === AT.plain && ui.seen[AT.writer] < 40000) this.study(AT.writer, 60000);
    if (to >= AT.writer) this.lines = 90;
    const far = Math.abs(this.way(to) - this.way(this.s));
    this.trip = { from: this.s, to, t: 0, len: calm() ? 0.001 : Math.min(5.6, 1 + 0.6 * far) };
    ui.moving = true;
    this.stale = true;
    if (to === AT.plain) for (let i = 0; i < 3; i++) this.scene?.warm();
    this.judge();
    this.wake();
  }
  /** How long the way is: every doubling of the distance counts the same, and so does every chapter. */
  private way(s: number): number {
    let n = 0;
    for (let c = 0; c < s; c++) n += (0.7 + Math.abs(Math.log(this.poses[c + 1].aim.dist / this.poses[c].aim.dist))) * Math.min(1, s - c);
    return n;
  }
  private along(from: number, to: number, u: number): number {
    const goal = this.way(from) + (this.way(to) - this.way(from)) * u;
    let c = 0;
    while (c < CHAPTERS - 2 && this.way(c + 1) < goal) c++;
    const [a, b] = [this.way(c), this.way(c + 1)];
    return c + clamp((goal - a) / (b - a), 0, 1);
  }

  /* ---------- nudging ---------- */
  /** How bright a lamp of the reader should be. */
  private wish = (d: number): number => {
    if (this.game) return this.game.wish(d);
    const c = Math.round(this.s);
    if (c === AT.one) return WISH;
    if (c === AT.three) return CARDS[ui.card].wish;
    return d === this.shown % 10 ? 1 : 0;
  };
  private net(c: number): Net {
    return c === AT.writer ? this.writer.net : this.reader.net(c);
  }
  private get may() {
    return !this.trip && ui.at > AT.one && ui.at < AT.plain && (ui.at === AT.three || (ui.at === AT.writer ? ui.book : ui.ready));
  }
  press() {
    if (this.game) {
      if (!this.game.may) return;
      ui.held = true;
      this.game.press?.();
      this.quickly();
      return;
    }
    if (!this.may) return;
    ui.held = true;
    this.beats = 0;
    this.homework = [];
    this.school.stop();
    if (ui.mine) this.next();
    this.wake();
  }
  /** In a game nobody has to follow the first nudges again: straight on with many. */
  quickly(rate = 600) {
    this.fast = true;
    this.school.teach(KIND[ui.at]!, this.net(ui.at), ui.seen[ui.at], rate, FASTEST[ui.at]);
    this.wake();
  }
  let() {
    ui.held = false;
    if (this.fast) {
      this.fast = false;
      this.heard('rain', 0, 0);
      this.school.stop();
      this.lines = 260;
    }
  }
  /** The next picture to learn from, or the next eight letters. */
  private next() {
    const c = ui.at;
    if (c === AT.three) return this.pick(1 - ui.card);
    if (c === AT.writer) return this.writer.open(this.book!.place(ui.seen[c]));
    this.lay(picture(KIND[c]!, ui.seen[c]));
  }
  /** One nudge that one can follow: the light arrives, the lamp is compared with its ring, the wish runs back, the dials turn. */
  private start() {
    if (this.beats > 0 || ui.seen[ui.at] > 0 || ui.at === AT.writer) this.next();
    // the first ones are slow enough to follow; where the wish has two stations to go, they take a little longer
    const two = ui.at >= AT.deep;
    this.reader.board.inTurn = this.writer.board.inTurn = two;
    this.beat = { t: 0, len: Math.max(60, (two ? 1150 : 780) * 0.7 ** this.beats), told: false };
    this.beats++;
  }
  /** All dials turn, by what lies there. */
  private nudge() {
    const c = ui.at;
    const { reader } = this;
    if (c === AT.three) {
      const { lights, wish } = CARDS[ui.card];
      const gap = wish - lamp(reader.sum(lights));
      reader.hand = reader.hand.map((v, i) => clamp(v + THREE * gap * lights[i], -1, 1));
    } else lesson(KIND[c]!, this.net(c), ui.seen[c], this);
    ui.seen[c]++;
    this.dirty = true;
  }
  /** Everything it has learned in this chapter is gone. */
  forget() {
    const c = ui.at;
    const { reader, writer } = this;
    this.let();
    this.school.drop();
    this.homework = [];
    this.beat = null;
    if (c === AT.one) reader.hand[0] = 0;
    if (c === AT.three) reader.hand = [reader.hand[0] > 0.9 ? 0.6 : reader.hand[0], 0, 0];
    if (c === AT.plate) reader.plate = new Net([784, 1]);
    if (c === AT.ten) reader.ten = new Net([784, 10]);
    if (c === AT.deep) reader.deep = new Net([784, FRONT, 10], 4 + (ui.seen[c] % 97));
    if (c === AT.writer) {
      writer.net = newNet(6 + (ui.seen[c] % 97));
      this.lines = 60;
    }
    ui.seen[c] = 0;
    ui.done[c] = false;
    ui.painted = false;
    this.dirty = true;
    this.judge();
    this.wake();
  }
  /** The networks learn by themselves what the visitor has skipped. */
  private study(c: number, upto: number) {
    if (!this.homework.some((h) => h.c === c)) this.homework.push({ c, upto });
  }
  /** The worker has sent new dials. */
  private news() {
    const { school } = this;
    ui.seen[KIND.indexOf(school.kind)] = school.n;
    this.dirty = this.stale = true;
    if (this.homework.length && school.n >= this.homework[0].upto) {
      school.stop();
      if (!school.open) this.homework.shift();
    }
    this.wake();
  }
  /** While Nudge is held: first one can follow every single one, then they come too fast to see. */
  private teach(dt: number, now: number): boolean {
    const { school, writer } = this;
    if (!ui.held && !this.beat && this.homework.length) {
      const h = this.homework[0];
      const ready = h.c === AT.writer ? ui.book : ui.ready;
      if (!school.open && ready) {
        if (ui.seen[h.c] >= h.upto) this.homework.shift();
        else school.teach(KIND[h.c]!, this.net(h.c), ui.seen[h.c], FASTEST[h.c], FASTEST[h.c]);
      }
      return this.homework.length > 0;
    }
    const b = ui.at === AT.writer ? writer.board : this.reader.board;
    if (ui.held && !this.beat && !this.fast && school.open) return true; // the last lessons are still on their way
    // It goes by the clock, not by the pictures: a slow device draws fewer of them, but learns just as fast.
    let left = dt * 1000;
    while (left > 0 && !this.fast) {
      if (!this.beat) {
        if (!ui.held) break;
        this.start();
      }
      const q = this.beat!;
      const takes = Math.min(left, (1 - q.t) * q.len);
      q.t += takes / q.len + 1e-6;
      left -= Math.max(takes, 0.5);
      const back = clamp((q.t - 0.34) / 0.42, 0, 1);
      b.back = [back, back > 0 && back < 1 ? clamp((q.len - 90) / 260, 0, 1) : 0];
      this.gaps();
      if (q.t >= 0.72 && !q.told) {
        q.told = true;
        const many = ui.at === AT.three ? CARDS[ui.card].lights.filter((l) => l).length : ui.at === AT.writer ? 40 : 30;
        const far = Math.max(...b.gap.map(Math.abs));
        if (far > 0.02) this.heard('turned', many, far);
        this.nudge();
      }
      if (q.t >= 1) {
        this.beat = null;
        b.back = [0, 0];
        this.judge();
        const top = FASTEST[ui.at];
        if (ui.held && q.len <= 1000 / Math.min(12, top)) {
          if (top <= 12 || !school.there) {
            this.beat = { t: 0, len: 1000 / Math.min(60, top), told: false };
            this.next();
          } else {
            this.fast = true;
            school.teach(KIND[ui.at]!, this.net(ui.at), ui.seen[ui.at], 12, top);
          }
        } else if (!ui.held && ui.at === AT.writer) this.lines = 60;
      }
      if (this.fast || left <= 0) return true;
    }
    if (!this.fast) return ui.held || !!this.beat || school.open;
    // not every picture is shown: one that changes more often than twice a second would only flicker
    if (ui.at === AT.writer) {
      writer.own();
      this.lines = 260;
    } else if (now - this.showAt > 420) {
      this.showAt = now;
      this.lay(picture(KIND[ui.at]!, ui.seen[ui.at]));
    }
    if (now - this.testAt > 220) {
      this.testAt = now;
      this.judge();
      this.heard('rain', clamp(Math.log(1 + school.rate / 12) / 4, 0, 1), 1 - ui.right[ui.at] / (ui.at === AT.writer ? 60 : 100));
    }
    return true;
  }
  /** How much brighter each lamp should be, for the wish that runs back down. */
  gaps() {
    const { reader, writer } = this;
    const c = ui.at;
    const back = (gap: Float32Array, first: number, last: { dials: Float32Array; lights: number; lamps: number }) => {
      for (let i = 0; i < first; i++) for (let d = 0; d < last.lamps; d++) gap[i] += last.dials[d * (last.lights + 1) + i] * gap[first + d];
    };
    if (c === AT.writer) {
      const { gap } = writer.board;
      gap.fill(0);
      for (let d = 0; d < 27; d++) gap[DESK + d] = (d === writer.wished ? 1 : 0) - writer.glow[d];
      back(gap, DESK, writer.net.layers[1]);
      return;
    }
    const { gap } = reader.board;
    gap.fill(0);
    if (c < AT.deep) for (let j = 0; j < 10; j++) gap[j] = this.wish(j) - reader.glow[SIGNED + j];
    else {
      for (let d = 0; d < 10; d++) gap[FRONT + d] = this.wish(d) - reader.glow[SIGNED + d];
      back(gap, FRONT, reader.deep.layers[1]);
    }
  }
  /** How well does it do? */
  judge() {
    const c = ui.at;
    const { reader } = this;
    if (c === AT.three) {
      ui.cards = CARDS.map(({ lights }) => lamp(reader.sum(lights)));
      if (ui.cards[0] > 0.93 && ui.cards[1] < 0.07) ui.done[c] = true;
    }
    if (c < AT.plate || c > AT.writer) return;
    const net = this.net(c);
    let right = 0;
    if (c === AT.writer) {
      if (!this.book) return;
      const { letters, length, learned } = this.book;
      for (let k = 0; k < 100; k++) {
        const at = learned + WINDOW + Math.floor(((length - learned - 2 * WINDOW - 2) * k) / 100);
        read(net, letters, at);
        if (net.says === letters[at + WINDOW]) right++;
      }
    } else {
      if (!this.pictures) return;
      for (let k = 0; k < 100; k++) {
        const i = c === AT.plate ? LEARN + Math.floor(k / 2) * 10 + (k % 2 ? OTHERS[(k >> 1) % 9] : FIRST) : LEARN + ((k * 7) % (TEST / 10)) * 10 + (k % 10);
        const { which, bright } = this.pictures.lights(i);
        const out = net.look(which, bright);
        if (c === AT.plate ? out[0] > 0.5 === (i % 10 === FIRST) : net.says === i % 10) right++;
      }
    }
    ui.right[c] = right;
    if (right >= [0, 0, 84, 80, 92, 44][c]) ui.done[c] = true;
  }
  /** The picture that lies under the three dials. */
  pick(card: number) {
    ui.card = card;
    this.wake();
  }
  /** Somebody's digit, for those who cannot draw one. */
  sample(d: number) {
    this.offer(LEARN + Math.floor(Math.random() * (TEST / 10)) * 10 + d);
  }
  /** Somebody's letter instead of a digit. */
  letter() {
    this.offer(LEARN + TEST + Math.floor(Math.random() * LETTERS));
  }
  private offer(i: number) {
    if (!this.pictures) return;
    this.let();
    this.beat = null;
    this.pictures.points(i, this.reader.want);
    ui.mine = this.foreign = true;
    this.pen.fill(0);
    this.wake();
  }

  /* ---------- hands ---------- */
  private on(x: number, y: number): Two | null {
    return this.view && onTable(this.view, x / this.size.w, y / this.size.h);
  }
  /** What one could do here, shown by the pointer. */
  private over = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || this.drag || !this.view) return;
    const p = this.on(e.clientX, e.clientY);
    const c = ui.at;
    let shape = '';
    if (p && !this.trip) {
      const [x, z] = p;
      const [px, pz, half] = this.pad;
      if (this.game) shape = this.game.shape(x, z, [e.clientX, e.clientY]);
      else if (c < AT.plate) shape = Math.hypot(x - clamp(Math.round(x), 0, c === AT.one ? 0 : 2), z) < 0.6 ? 'grab' : '';
      else if (c === AT.plain) shape = this.flight || ui.flat ? '' : 'zoom-in';
      else if (c < AT.writer && Math.abs(x - px) < half && Math.abs(z - pz) < half) shape = 'crosshair';
      else if (c === AT.plate && Math.abs(x - 13.5) < 14.5 && Math.abs(z - 14) < 15) shape = 'crosshair';
    }
    this.canvas!.style.cursor = shape;
  };
  /** Until somebody touches it, the first dial moves a little by itself now and then: this is what one can do. */
  private hint: { t: number } | null = null;
  private untouched = true;
  private beckon(after: number) {
    if (calm()) return;
    setTimeout(() => {
      if (!this.untouched || ui.at !== AT.one || this.trip) return;
      this.hint = { t: 0 };
      this.wake();
    }, after);
  }
  private down = (e: PointerEvent) => {
    this.touched();
    if (this.trip || this.drag) return;
    const c = ui.at;
    if (this.game) {
      const p = this.on(e.clientX, e.clientY);
      if (!p || !this.game.down(p[0], p[1], [e.clientX, e.clientY])) return;
      this.canvas!.setPointerCapture(e.pointerId);
      this.drag = { kind: 'game', id: e.pointerId, dial: 0, angle: 0, x: p[0], z: p[1] };
      this.wake();
      return;
    }
    if (c === AT.plain) {
      this.tap = { id: e.pointerId, x: e.clientX, y: e.clientY };
      return;
    }
    const p = this.on(e.clientX, e.clientY);
    if (!p) return;
    const [x, z] = p;
    const [px, pz, half, there] = this.pad;
    const take = (kind: NonNullable<Story['drag']>['kind'], dial = 0, angle = 0) => {
      this.canvas!.setPointerCapture(e.pointerId);
      this.drag = { kind, id: e.pointerId, dial, angle, x, z };
      if (kind !== 'turn') {
        this.let();
        this.beat = null;
      }
      this.wake();
    };
    if (c < AT.plate) {
      const i = clamp(Math.round(x), 0, c === AT.one ? 0 : 2);
      if (Math.hypot(x - i, z) < 0.75) take('turn', i, Math.atan2(x - i, -z));
    } else if (c < AT.writer && there > 0.5 && Math.abs(x - px) < half * 1.12 && Math.abs(z - pz) < half * 1.12) {
      if (!ui.mine || this.foreign || performance.now() - this.restAt > 1300) this.pen.fill(0);
      this.foreign = false;
      ui.mine = true;
      take('write');
      this.dab(x, z, x, z);
    } else if (c === AT.plate && Math.abs(x - 13.5) < 15 && Math.abs(z - 14) < 15.5) {
      take('paint');
      this.paint(x, z, x, z);
    }
  };
  private move = (e: PointerEvent) => {
    const d = this.drag;
    if (!d || e.pointerId !== d.id) return;
    const p = this.on(e.clientX, e.clientY);
    if (!p) return;
    const [x, z] = p;
    if (d.kind === 'game') this.game?.move(x, z);
    else if (d.kind === 'turn') {
      const a = Math.atan2(x - d.dial, -z);
      if (Math.hypot(x - d.dial, z) > 0.08) {
        let by = a - d.angle;
        if (by > Math.PI) by -= 2 * Math.PI;
        if (by < -Math.PI) by += 2 * Math.PI;
        this.turn(d.dial, this.reader.hand[d.dial] + by / TURN);
      }
      d.angle = a;
      if (ui.at === AT.one && !ui.done[0]) this.heard('tune', lamp(this.reader.hand[0] * LIGHT), WISH);
    } else {
      this.heard('pen', Math.hypot(x - d.x, z - d.z) / (d.kind === 'write' ? this.pad[2] : 14) / 0.12);
      if (d.kind === 'write') this.dab(d.x, d.z, x, z);
      else this.paint(d.x, d.z, x, z);
    }
    [d.x, d.z] = [x, z];
    this.wake();
  };
  /** The wheel turns the dial under the pointer. */
  private wheel = (e: WheelEvent) => {
    e.preventDefault();
    if (ui.at > AT.three || this.trip || this.drag || this.game) return;
    const p = this.on(e.clientX, e.clientY);
    const i = p && clamp(Math.round(p[0]), 0, ui.at === AT.one ? 0 : 2);
    if (!p || i === null || Math.hypot(p[0] - i, p[1]) > 0.6) return;
    const by = clamp(e.deltaY * [1, 16, 400][e.deltaMode], -120, 120);
    this.turn(i, this.reader.hand[i] - by * 0.00035);
  };
  private up = (e: PointerEvent) => {
    if (this.tap && e.pointerId === this.tap.id) {
      const near = Math.hypot(e.clientX - this.tap.x, e.clientY - this.tap.y) < 12;
      this.tap = null;
      if (near && e.type === 'pointerup') this.visit(e.clientX, e.clientY);
      return;
    }
    if (!this.drag || e.pointerId !== this.drag.id) return;
    if (this.drag.kind === 'game') this.game?.up();
    if (this.drag.kind === 'write') this.restAt = performance.now();
    if (this.drag.kind === 'turn' && ui.at === AT.one) this.match(0.022);
    this.heard('tune');
    this.heard('pen');
    this.drag = null;
  };
  private touched() {
    if (!this.untouched) return;
    this.untouched = false;
    if (this.hint) this.reader.hand[0] = 0;
    this.hint = null;
    this.dirty = true;
  }
  /** Sets one of the first three dials. */
  turn(i: number, v: number) {
    this.touched();
    const old = this.reader.hand[i];
    this.reader.hand[i] = clamp(v, -1, 1);
    if (Math.floor(old * 20 + 0.5) !== Math.floor(this.reader.hand[i] * 20 + 0.5)) this.heard('tick', Math.abs(v));
    this.dirty = true;
    this.judge();
    if (ui.at === AT.one && !ui.done[0]) this.match(0.006);
    this.wake();
  }
  private match(within: number) {
    const { hand } = this.reader;
    if (Math.abs(lamp(hand[0] * LIGHT) - WISH) > within || (ui.done[0] && this.ring < 0.5)) return;
    hand[0] = WISH / LIGHT;
    ui.done[0] = true;
    this.heard('tune');
    this.heard('match');
    this.spark = 1;
    this.dirty = true;
    this.wake();
  }
  /** The pen on the pad, from one place to the next; what is written lies under the plates at once, in the middle and as large as the others. */
  dab(x0: number, z0: number, x1: number, z1: number, wide = 7.6) {
    const [px, pz, half] = this.pad;
    const { pen } = this;
    const to = (x: number, z: number) => [((x - px) / half + 1) * (INK / 2), ((z - pz) / half + 1) * (INK / 2)];
    const [a, b] = [to(x0, z0), to(x1, z1)];
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2));
    for (let k = 1; k <= n; k++) {
      const [x, y] = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n];
      for (let j = Math.max(0, Math.floor(y - wide - 1)); j <= Math.min(INK - 1, y + wide + 1); j++)
        for (let i = Math.max(0, Math.floor(x - wide - 1)); i <= Math.min(INK - 1, x + wide + 1); i++) {
          const v = clamp((wide - Math.hypot(i - x, j - y)) / 2.6, 0, 1);
          if (v > pen[j * INK + i]) pen[j * INK + i] = v;
        }
    }
    fit(pen, INK, INK, this.reader.want);
  }
  private paint(x0: number, z0: number, x1: number, z1: number) {
    const d = this.reader.plate.layers[0].dials;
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

  /* ---------- over the plain ---------- */
  /** What the copies are copies of: the dials as they are now, and twelve pictures and texts for them to look at. */
  private facts(now: number) {
    if (!this.scene || !this.pictures || !this.book || now - this.factsAt < 700 || !this.stale) return;
    this.factsAt = now;
    this.stale = false;
    const { reader, writer, show, book, pictures } = this;
    const put = (kind: number, v: number, from: ArrayLike<number>) => {
      const at = (kind * VARIANTS + v) * 785;
      for (let i = 0; i < from.length; i++) show[at + i] = Math.round(255 * clamp(from[i], 0, 1));
      if (kind % 3 < 2) show[at + [784, FRONT, 0, WINDOW * 27, DESK][kind]] = 255; // the dial of its own is always lit
    };
    const points = new Float32Array(784);
    for (let v = 0; v < VARIANTS; v++) {
      // under the first copy lies what lay there before
      if (v) pictures.points(LEARN + v * 11 + 1, points);
      else points.set(reader.want);
      const { which, bright } = lightsOf(points);
      reader.deep.look(which, bright);
      put(0, v, points);
      put(1, v, reader.deep.glow[0]);
      put(2, v, reader.deep.glow[1]);
      const letters = v ? book.letters.subarray(book.learned + 40 + v * 97) : writer.window;
      read(writer.net, letters, 0);
      const lit = new Float32Array(WINDOW * 27);
      for (let k = 0; k < WINDOW; k++) lit[k * 27 + letters[k]] = 1;
      put(3, v, lit);
      put(4, v, writer.net.glow[0]);
      put(5, v, writer.net.glow[1]);
    }
    this.scene.learn({ grids: grids(this.tall!), tile: tile(this.tall!), gains: [this.poses[AT.deep].gain, writer.board.gain], show }, [reader.board, writer.board]);
  }
  /** What a dial is set to, and what light falls on it. */
  private spot(p: Place) {
    const { reader, writer, show } = this;
    const layer = [reader.deep.layers[0], reader.deep.layers[1], writer.net.layers[0], writer.net.layers[1]][p.grid];
    const own = p.grid === 0 && p.plate === FIRST && p.dial < 3;
    const dial = own ? reader.hand[p.dial] : layer.dials[p.plate * (layer.lights + 1) + p.dial];
    const light = show[([0, 1, 3, 4][p.grid] * VARIANTS + this.pin[2]) * 785 + p.dial] / 255;
    return { light, dial, out: light * dial, home: own && p.dial === 0 && p.copy[0] === 0 && p.copy[1] === 0 };
  }
  private above(p: Place): Aim {
    const { w, h } = this.size;
    const part = this.part(w, h, AT.one);
    return { at: [p.x, 0, p.z + 0.02 * p.unit], dist: p.unit * (w < h ? 3.6 : 2.9), el: 52, az: 0, fov: 32, shift: [part[0] + part[2] - 1, 1 - part[1] - part[3]] };
  }
  /** A finger on the plain: down to the dial below it. */
  private visit(x: number, y: number) {
    if (this.flight || !this.scene || ui.flat) return;
    const p = this.on(x, y);
    if (!p) return;
    const t = tile(this.tall!);
    const c: Two = [Math.floor((p[0] - t.x) / t.w), Math.floor((p[1] - t.z) / t.d)];
    const copy: Two = [c[0] + this.origin[0], c[1] + this.origin[1]];
    const { across, deep } = plain(this.tall!);
    if (Math.abs(copy[0]) > (across - 1) / 2 || Math.abs(copy[1]) > (deep - 1) / 2) return;
    const place = closest(grids(this.tall!), copy, p[0] - c[0] * t.w, p[1] - c[1] * t.d);
    const v = variantOf(copy, this.time);
    if (!this.place) {
      // from up there nobody can aim at a single dial: take the one on that plate that has the most to say
      const g = grids(this.tall!)[place.grid];
      const layer = [this.reader.deep.layers[0], this.reader.deep.layers[1], this.writer.net.layers[0], this.writer.net.layers[1]][place.grid];
      let best = -1;
      for (let i = 0; i < g.dials - 1; i++) {
        const says = Math.abs(layer.dials[place.plate * (layer.lights + 1) + i]) * this.show[([0, 1, 3, 4][place.grid] * VARIANTS + v) * 785 + i];
        if (says > best) [best, place.dial] = [says, i];
      }
      const old = [g.x + (place.plate % g.row) * g.dx, g.z + Math.floor(place.plate / g.row) * g.dz];
      place.x = old[0] + ((place.dial % g.across) + 0.5 - g.across / 2) * g.unit;
      place.z = old[1] + (Math.floor(place.dial / g.across) + 0.5 - g.down / 2) * g.unit;
    }
    this.fly(place, v);
  }
  /** To the very first dial. */
  home() {
    if (ui.at !== AT.plain || this.trip || ui.flat) return;
    this.flight = null;
    this.fly({ copy: [0, 0], grid: 0, plate: FIRST, dial: 0, x: 0, z: 0, unit: 1 }, 0);
  }
  private fly(p: Place, v: number) {
    const from = seenFrom(this.aim ?? aimAt(this.poses, this.s), this.origin, p.copy, this.tall!);
    this.origin = p.copy;
    this.pin = [...p.copy, v];
    this.place = p;
    ui.down = true;
    ui.spot = null;
    const to = this.above(p);
    this.launch(from, to, () => {
      ui.spot = this.spot(p);
    });
  }
  /** Back up, until all of it is in sight again. */
  surface(then: () => void = () => {}, haste = 1) {
    if (!this.place) return;
    const top = this.poses[AT.plain].aim;
    this.place = null;
    ui.spot = null;
    ui.down = false;
    const done = () => {
      this.origin = [0, 0];
      this.aim = null;
      this.pin = [0, 0, 0];
      then();
    };
    this.launch(this.aim!, seenFrom(top, [0, 0], this.origin, this.tall!), done, haste);
  }
  private launch(from: Aim, to: Aim, then: () => void, haste = 1) {
    const far = Math.abs(Math.log(to.dist / from.dist)) + (Math.hypot(to.at[0] - from.at[0], to.at[2] - from.at[2]) > from.dist * 3 && to.dist < from.dist * 3 ? 6 : 0);
    this.flight = { from, to, t: 0, len: calm() ? 0.001 : (1 + 0.42 * far) * haste, then };
    ui.flying = true;
    this.wake();
  }

  /* ---------- time ---------- */
  wake() {
    if (this.going || !this.scene) return;
    this.going = true;
    this.run = 0;
    this.was = performance.now();
    requestAnimationFrame(this.step);
  }
  private step = (now: number) => {
    const real = clamp((now - this.was) / 1000, 0, 0.5);
    const dt = Math.min(real, 0.05);
    this.was = now;
    if (++this.run > 6 && real < 0.2 && !ui.flat && !this.pace.settled) {
      const p = this.pace;
      p.sum += real;
      if (++p.n >= 45) {
        const took = p.sum / p.n;
        p.n = p.sum = 0;
        if (p.before && took > p.before * 0.88) {
          this.fine /= 0.82;
          p.settled = true;
        } else if (took > 0.027 && this.fine > 0.6) {
          p.before = took;
          this.fine *= 0.82;
        } else p.before = 0;
      }
    }
    const { reader, writer } = this;
    let busy = !!this.drag;

    if (this.trip) {
      const m = this.trip;
      m.t += dt / m.len;
      this.s = m.t >= 1 ? m.to : this.along(m.from, m.to, ease(m.t));
      if (m.t >= 1) {
        this.trip = null;
        ui.moving = false;
        // In this moment nothing moves and the visitor reads: some browsers stand still while the card builds a program.
        // So the four of the plain are built one by one, at every arrival the next.
        setTimeout(() => this.scene?.warm(), 60);
      }
      const n = dialsAt(this.s);
      if (n !== ui.dials) ui.dials = n;
      this.dirty = busy = true;
    }
    if (this.flight) {
      const f = this.flight;
      f.t += dt / f.len;
      this.aim = f.t >= 1 ? f.to : way(f.from, f.to, ease(f.t));
      busy = true;
      if (f.t >= 1) {
        this.flight = null;
        ui.flying = false;
        f.then();
      }
    }

    if (this.back) {
      this.back.t += calm() ? 1 : dt / 0.9;
      if (this.back.t >= 1) this.back = null;
      busy = true;
    }
    if (this.hint) {
      this.hint.t += dt / 1.9;
      reader.hand[0] = this.hint.t < 1 ? 0.2 * Math.sin(Math.PI * this.hint.t) ** 2 : 0;
      this.dirty = busy = true;
      if (this.hint.t >= 1) {
        this.hint = null;
        this.beckon(3800);
      }
    }

    if (this.teach(real, now)) busy = true;
    if (this.game?.step(real, now)) busy = true;

    // the light changes softly
    const k = 1 - Math.exp(-dt * (this.game?.quick ?? (this.fast ? 14 : 11)));
    let moved = 0;
    const { light, want } = reader;
    for (let i = 0; i < 784; i++) {
      const d = want[i] - light[i];
      light[i] += d * k;
      moved += Math.abs(d);
    }
    const low = ui.at === AT.one ? [LIGHT, 0, 0] : CARDS[ui.card].lights;
    for (let i = 0; i < 3; i++) {
      const d = low[i] - reader.low[i];
      reader.low[i] += d * k;
      moved += Math.abs(d) * 4;
    }
    if (moved < 0.15) {
      light.set(want);
      reader.low = [...low];
    } else busy = true;
    const ring = ui.done[0] && ui.at === AT.one ? 0 : 1;
    if (Math.abs(ring - this.ring) > 0.004) {
      this.ring += (ring - this.ring) * (1 - Math.exp(-dt * 5));
      busy = true;
    }
    if (this.spark > 0) {
      this.spark = Math.max(0, this.spark - dt * 1.4);
      busy = true;
    }

    // the writer writes as long as it has paper
    if (this.s > AT.deep + 0.5 && this.s < AT.writer + 0.3 && writer.wished < 0 && this.lines > 0 && ui.book && !this.game) {
      const n = writer.write(dt, 17);
      if (n) this.heard('letter', writer.text.endsWith(' ') ? 1 : 0);
      this.lines -= n;
      busy = true;
    }
    if (this.s > AT.deep && writer.lamps(this.s, ui.dials, this.fast ? 0.4 : k * 1.6, 1)) busy = true;

    const soft = this.trip || this.fast || this.drag || this.hint ? 1 : 1 - Math.exp(-dt * 16);
    if (this.dirty || reader.turning.hot > 0.01 || writer.turning.hot > 0.01) {
      if (this.s < AT.writer || this.dirty) reader.write(this.s, ui.dials, soft, !!this.trip);
      if (this.s > AT.deep) writer.put(ui.dials, soft, !!this.trip);
      this.dirty = Math.max(reader.turning.rest * reader.board.gain, writer.turning.rest * writer.board.gain) > 0.002;
      busy = true;
    }
    if (this.s > AT.writer) {
      this.facts(now);
      if ((!this.place || this.flight) && !calm()) this.time += dt;
      if (!this.place && !ui.flat && !calm()) busy = true; // the light on the plain never rests
    }

    if (!this.scene) {
      this.going = false;
      return;
    }
    this.draw();
    if (!this.scene.alive(now)) {
      this.going = false;
      this.gone();
      return;
    }
    const high = Math.log(this.view!.eye[1]);
    const speed = this.trip || this.flight ? Math.abs(high - this.high) / Math.max(dt, 0.008) / 3.4 : 0;
    if (speed || this.windy) this.heard('wind', speed);
    this.windy = speed > 0;
    this.high = high;
    const sea = this.s > 5.6 && !(this.place && !this.flight);
    if (sea !== this.wet) this.heard('sea', (this.wet = sea) ? 1 : 0);
    if (busy || this.scene.waiting) requestAnimationFrame(this.step);
    else this.going = false;
  };

  private draw() {
    const { scene, reader, writer, size, poses, s } = this;
    const own = stand(reader.board, poses, s, ui.dials);
    if (this.game?.gain) reader.board.gain = this.game.gain;
    const pad = (this.pad = this.game?.pad ?? own);
    const { back } = this;
    const aim = this.aim ?? (back ? between(back.from, aimAt(poses, s), ease(back.t)) : aimAt(poses, s));
    this.view = camera(aim, size.w, size.h);
    const near = Math.round(s);
    const ring = this.game ? +this.game.rings : near === AT.one ? this.ring : near === AT.three ? 1 : ui.mine || !this.pictures || near > AT.deep ? 0 : 1;
    reader.lamps(s, ui.dials, ring, this.wish);
    const { lamps } = reader.board;
    if (this.spark > 0) lamps[(SIGNED + FIRST) * LAMP + 4] = Math.min(1, reader.glow[SIGNED + FIRST] + this.spark * 0.35);
    this.game?.dress();
    this.tell();

    const { ink, pen } = this;
    if (s < AT.writer) {
      for (let q = 0; q < ink.length; q++) ink[q] = 255 * (ui.mine && !this.foreign ? Math.min(1, pen[q]) : reader.light[Math.floor(q / (INK * 5)) * 28 + Math.floor((q % INK) / 5)]);
      scene!.ink(ink);
    }
    const shine: [number, number, number, number][] = [];
    for (let d = 0; d < 10; d++) {
      const o = (SIGNED + d) * LAMP;
      if (d === FIRST || s > 2.02) shine.push([lamps[o], lamps[o + 1], lamps[o + 2], lamps[o + 4] * 0.02]);
    }
    // the words lie over the reader while the writer is at work
    reader.board.lit = 1 - 0.9 * smooth((s - 4.3) / 0.5) * (1 - smooth((s - AT.writer) / 0.12));
    const over = s > AT.writer && ui.ready && ui.book;
    reader.board.veil = writer.board.veil = 1 - smooth((s - AT.writer - 0.05) / 0.12);
    if (over) {
      const f = smooth((s - AT.writer) / 0.05);
      writer.board.threads = 0.5 * (1 - f);
      reader.board.threads *= 1 - f;
    } else writer.board.threads = 0.5;
    const boards = this.origin[0] || this.origin[1] || s >= AT.writer + 0.17 ? [] : s > AT.deep ? [reader.board, writer.board] : [reader.board];
    scene!.draw({
      w: size.w, h: size.h, dpr: Math.min(devicePixelRatio || 1, 2) * this.fine, camera: this.view, boards,
      pad: [pad[0], pad[1], pad[2]], padOn: pad[3], shine, mirror: 0.1 * smooth((s - 3.5) * 2), bloom: 0.85, expose: 1.2,
      plain: over ? this.sky() : undefined,
    });
  }
  private sky() {
    const p = plain(this.tall!);
    const [a, b] = [p.across - 1, p.deep - 1];
    const k = Math.max(1, ui.dials / PER_TILE);
    const u = this.s >= AT.plain ? 1 : Math.min(1, (Math.sqrt((a + b) ** 2 + 4 * a * b * (k - 1)) - (a + b)) / (2 * a * b));
    const far = Math.log(this.view!.eye[1] / 700) / Math.log(400);
    return {
      origin: this.origin, reach: [(a / 2) * u, (b / 2) * u] as Two, time: this.time, tile: tile(this.tall!), pin: this.pin, city: smooth(far),
      extra: [p.extra.rows, p.extra.tiles, p.extra.dials, this.s >= AT.plain ? 1 : 0] as [number, number, number, number],
    };
  }

  private high = 0;
  private windy = false;
  private wet = false;
  private toldAt = 0;
  /** The sum of the lamp in question, for the words. */
  private tell() {
    const c = Math.round(this.s);
    const now = performance.now();
    const { reader, writer } = this;
    if (this.s > AT.deep) {
      ui.text = writer.text;
      ui.next = writer.wished < 0 ? '' : spell([writer.wished]);
    }
    if (c < AT.plate) {
      ui.terms = (c === AT.one ? [0] : [0, 1, 2]).map((i) => ({ light: reader.low[i], dial: reader.hand[i] }));
      ui.more = 0;
      ui.out = reader.glow[SIGNED + FIRST];
      ui.turned = [...reader.hand];
      if (!this.trip) {
        const r = Math.abs(this.at(0.44, 0, 0)[0] - this.at(-0.44, 0, 0)[0]) / 2;
        ui.grips = (c === AT.one ? [0] : [0, 1, 2]).map((i) => [...this.at(i, 0, 0), r]);
      }
      return;
    }
    if (c === AT.plain) {
      ui.terms = ui.spot ? [{ light: ui.spot.light, dial: ui.spot.dial }] : [];
      ui.more = 0;
      ui.out = ui.spot?.out ?? 0;
      return;
    }
    const glow = c === AT.writer ? writer.glow : reader.glow.subarray(SIGNED);
    let top = c === AT.plate ? FIRST : 0;
    if (c > AT.plate) for (let d = 1; d < glow.length; d++) if (glow[d] > glow[top]) top = d;
    if (c < AT.writer) {
      ui.sure = glow[top];
      ui.says = ui.sure > 0.02 ? top : -1;
    }
    if ((this.fast || c === AT.writer) && now - this.toldAt < 140) return;
    this.toldAt = now;
    const net = this.net(c);
    const last = net.layers[net.layers.length - 1];
    const from = c === AT.writer ? net.glow[0] : c === AT.deep ? reader.glow : reader.light;
    const row = c === AT.plate ? 0 : top * (last.lights + 1);
    const best: Two[] = [];
    const room = c === AT.deep ? 1 : ui.room; // there the sum has one line, the scene needs the rest
    for (let i = 0; i < last.lights; i++) {
      if (from[i] < 0.04) continue;
      const v = Math.abs(from[i] * last.dials[row + i]) + from[i] * 1e-4;
      if (best.length < room || v > best[best.length - 1][0]) {
        best.push([v, i]);
        best.sort((x, y) => y[0] - x[0]);
        if (best.length > room) best.pop();
      }
    }
    ui.terms = best.map(([, i]) => ({ light: from[i], dial: last.dials[row + i] }));
    ui.more = last.lights + 1 - best.length;
    ui.out = glow[top];
  }

  /** For tests: stands still at any moment of the way. */
  peek(s: number) {
    this.trip = null;
    ui.moving = false;
    this.s = s;
    ui.dials = dialsAt(s);
    this.dirty = true;
    this.wake();
  }
  /** For tests, and for words that lie on the picture: where a point of the table is on the screen, in CSS pixels. */
  at(x: number, y: number, z: number): Two {
    const [u, v] = project(this.view!, [x, y, z]);
    return [u * this.size.w, v * this.size.h];
  }
  get padAt() {
    return this.pad;
  }
  get error() {
    return this.scene?.gl?.getError() ?? (ui.flat ? 0 : -1);
  }
  get plateAt() {
    return [...this.reader.board.plates.subarray(FIRST * PLATE, FIRST * PLATE + 3)];
  }
}
export const story = new Story();

/**
 * The games on the table. Each has a stop of the walk to itself for a while and gives it back exactly as it was. What
 * wins a game is always what the stop is about: reading the dials, spreading what is known, guessing the next letter.
 */
import { LEARN, TEST } from '../data/sheet';
import { picture, read, WINDOW } from '../net/lesson';
import { Net } from '../net/net';
import { lightsOf } from '../net/pictures';
import { SIGNED, smooth, type Part } from '../story/poses';
import { type Game, story, ui } from '../story/story.svelte';
import { AT, FRONT, grids, HOME, MID, placeOf } from '../story/table';
import { newNet, spell } from '../story/writer';
import { type Aim, fitAll, type V3 } from '../view/camera';
import { LAMP, PLATE } from '../view/scene';
import { Dots, ENOUGH, MOST, ORDER, says, shortest, type Spot } from './dots';
import { Duel } from './letters';
import { LEAST, Pulled } from './pull';

export type Name = 'dots' | 'pull' | 'letters';
/** Where each of them is played. */
export const STOP: Record<Name, number> = { dots: AT.ten, pull: AT.deep, letters: AT.writer };
export const gameAt = (stop: number): Name | null => (Object.keys(STOP) as Name[]).find((n) => STOP[n] === stop) ?? null;

/** What has been reached so far; it stays on this device. */
interface Kept {
  /** For every digit the fewest dots; 0: not yet. */
  dots: number[];
  /** The fewest lamps that still read well enough; 0: not played. */
  pull: number;
  /** Letters right, of twenty: the visitor's best game, and the writer's in it. */
  letters: [number, number];
}
const KEY = 'nn-games';
function kept(): Kept {
  const fresh: Kept = { dots: Array(10).fill(0), pull: 0, letters: [0, 0] };
  try {
    return { ...fresh, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  } catch {
    return fresh;
  }
}

/** What the words on the screen may read. */
export const play = $state({
  on: null as Name | null,
  /** It learns a little first, or there would be nothing to play with. */
  warming: false,
  best: kept(),
  dots: {
    target: ORDER[0],
    /** What every dot gives the lamp, what its own dial adds, and what comes out. */
    parts: [] as number[],
    own: 0,
    light: 0,
    /** The brightest of the other lamps, if it is as bright as this one; otherwise -1. */
    rival: -1,
    solved: false,
    /** The solution was shown, not found. */
    shown: false,
    /** The shortest way the page has found; 0: none with four or fewer. */
    fewest: 0,
  },
  pull: {
    left: FRONT,
    dials: 0,
    /** How many times somebody has nudged in this game. */
    nudged: 0,
    /** It reads too little now; `right` is how much, `with_` how many lamps were there before the last one went. */
    over: false,
    last: 0,
    right: 0,
  },
  letters: {
    phase: 'run' as 'run' | 'ask' | 'show' | 'over',
    /** The page as far as it can be seen. */
    text: '',
    round: 0,
    you: 0,
    it: 0,
    answer: '',
    yours: '',
    its: '',
    /** When all is guessed, it writes on by itself: where the page ends, and what it adds. */
    end: '',
    own: '',
    /** So many letters it has been nudged with by now, and for how many seconds. */
    read: 0,
    time: 0,
  },
});
export const won = {
  get dots() {
    return play.best.dots.some((n) => n > 0);
  },
  get pull() {
    return play.best.pull > 0 && play.best.pull <= FRONT / 2;
  },
  get letters() {
    return play.best.letters[0] > play.best.letters[1];
  },
};
function keep() {
  try {
    localStorage.setItem(KEY, JSON.stringify(play.best));
  } catch {
    // then it is forgotten when the page is closed
  }
}

const calm = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
/** How far something goes in a moment of its way: the same at every frame rate. */
const near = (dt: number, speed: number) => 1 - Math.exp(-dt * speed);

/** What the walk had reached at a stop, to be put back. */
const mark = (c: number) => ({ seen: ui.seen[c], right: ui.right[c], done: ui.done[c] });
function back(c: number, was: ReturnType<typeof mark>) {
  ui.seen[c] = was.seen;
  ui.right[c] = was.right;
  ui.done[c] = was.done;
}

/* ---------- two dots ---------- */
class TwoDots implements Game {
  readonly rings = true;
  readonly may = false;
  readonly quick = 34;
  private dots = new Dots();
  private held = -1;
  private grip: Spot = [0, 0];
  private spark = 0;
  private showAt = 0;
  private way: Spot[] | null = null;
  /** Dots on their way, when the page shows how it is done. */
  private coming: { at: Spot; in_: number }[] = [];

  begin() {
    const seen = ui.seen[AT.ten];
    play.warming = seen < 4000;
    if (play.warming) story.school.teach('ten', story.reader.ten, seen, 1500, 3000);
    else this.ask(this.next());
  }
  /** The next digit that has not been said yet. */
  next(): number {
    const t = play.dots.target;
    const open = ORDER.filter((d) => !play.best.dots[d]);
    if (open.includes(t) && !play.dots.solved) return t;
    if (open.length) return open[0];
    return ORDER[(ORDER.indexOf(t) + 1) % 10];
  }
  ask(t: number) {
    this.dots.at = [];
    this.coming = [];
    this.held = -1;
    Object.assign(play.dots, { target: t, solved: false, shown: false });
    this.way = shortest(story.reader.ten, t);
    play.dots.fewest = this.way?.length ?? 0;
    this.draw();
  }
  /** The pad is empty again, the digit stays. */
  clear() {
    this.ask(play.dots.target);
  }
  /** The page puts the dots down itself. */
  show() {
    if (!this.way) return;
    const { way } = this;
    this.dots.at = [];
    this.held = -1;
    Object.assign(play.dots, { solved: false, shown: true });
    this.coming = way.map((at, n) => ({ at, in_: 0.35 + 0.95 * n }));
    this.draw();
  }
  /** Light and sums, as the dots lie now. */
  private draw() {
    const { dots } = this;
    const { reader } = story;
    const d = play.dots;
    dots.draw(story.pen);
    reader.want.set(dots.light);
    ui.mine = true;
    story.foreign = false;
    const { which, bright } = lightsOf(dots.light, 1e-3);
    reader.ten.look(which, bright);
    const sums = reader.ten.sums[0];
    const { dots: parts, own } = dots.parts(reader.ten, d.target);
    [d.parts, d.own, d.light] = [parts, own, Math.max(0, Math.min(1, sums[d.target]))];
    d.rival = sums[d.target] < ENOUGH ? -1 : sums.findIndex((s, j) => j !== d.target && Math.min(1, s) >= d.light);
    if (!d.solved && dots.at.length && !this.coming.length && says(sums, d.target)) {
      d.solved = true;
      this.held = -1;
      this.spark = 1;
      story.heard('match');
      const old = play.best.dots[d.target];
      if (!d.shown && (!old || dots.at.length < old)) {
        play.best.dots[d.target] = dots.at.length;
        keep();
      }
    }
    story.wake();
  }
  /** For the keyboard: one more dot in the middle, the last one a step further, or away with it. */
  put() {
    if (play.warming || play.dots.solved || this.coming.length || this.dots.at.length >= MOST) return;
    this.dots.at.push([14, 14]);
    story.heard('dot');
    this.draw();
  }
  push(dx: number, dy: number) {
    const last = this.dots.at[this.dots.at.length - 1];
    if (!last || play.dots.solved || this.coming.length) return;
    this.dots.at[this.dots.at.length - 1] = [Math.max(1, Math.min(27, last[0] + dx)), Math.max(1, Math.min(27, last[1] + dy))];
    this.draw();
  }
  undo() {
    if (play.dots.solved || this.coming.length) return;
    this.dots.at.pop();
    this.draw();
  }
  private cell(x: number, z: number): Spot {
    const [px, pz, half] = story.pad;
    return [((x - px) / half + 1) * 14, ((z - pz) / half + 1) * 14];
  }
  /** The lamp under a finger. */
  private lampAt([X, Y]: [number, number]): number {
    const { lamps } = story.reader.board;
    for (let d = 0; d < 10; d++) {
      const o = (SIGNED + d) * LAMP;
      const [x, y] = story.at(lamps[o], lamps[o + 1], lamps[o + 2]);
      const r = Math.abs(story.at(lamps[o] + lamps[o + 3], lamps[o + 1], lamps[o + 2])[0] - x);
      if (Math.hypot(X - x, Y - y) < r * 1.35) return d;
    }
    return -1;
  }
  down(x: number, z: number, at: [number, number]) {
    if (play.warming || this.coming.length) return false;
    const d = this.lampAt(at);
    if (d >= 0) {
      this.ask(d);
      return false;
    }
    const [a, b] = this.cell(x, z);
    if (play.dots.solved || Math.min(a, b) < -1.5 || Math.max(a, b) > 29.5) return false;
    this.held = this.dots.under(a, b);
    if (this.held < 0) {
      if (this.dots.at.length >= MOST) return false;
      this.held = this.dots.at.push([a, b]) - 1;
      this.grip = [0, 0];
      story.heard('dot');
    } else this.grip = [this.dots.at[this.held][0] - a, this.dots.at[this.held][1] - b];
    this.draw();
    return true;
  }
  move(x: number, z: number) {
    if (this.held < 0) return;
    const [a, b] = this.cell(x, z);
    this.dots.at[this.held] = [a + this.grip[0], b + this.grip[1]];
    this.draw();
  }
  up() {
    if (this.held < 0) return;
    // a dot that was pulled off the pad is gone; one that only hangs over the edge comes back onto it
    const [a, b] = this.dots.at[this.held];
    if (Math.min(a, b) < -2 || Math.max(a, b) > 30) this.dots.at.splice(this.held, 1);
    else this.dots.at[this.held] = [Math.max(1, Math.min(27, a)), Math.max(1, Math.min(27, b))];
    this.held = -1;
    this.draw();
  }
  shape(x: number, z: number, at: [number, number]) {
    if (play.warming) return '';
    if (this.lampAt(at) >= 0) return 'pointer';
    const [a, b] = this.cell(x, z);
    if (play.dots.solved || Math.min(a, b) < 0 || Math.max(a, b) > 28) return '';
    return this.dots.under(a, b) >= 0 ? 'grab' : 'crosshair';
  }
  step(dt: number, now: number) {
    if (play.warming) {
      if (now - this.showAt > 420) {
        this.showAt = now;
        story.lay(picture('ten', ui.seen[AT.ten]));
        story.judge();
      }
      if (ui.seen[AT.ten] >= 4000) {
        story.school.drop();
        play.warming = false;
        story.judge();
        this.ask(this.next());
      }
      return true;
    }
    if (this.coming.length) {
      for (const c of this.coming) c.in_ -= dt;
      while (this.coming.length && this.coming[0].in_ <= 0) {
        this.dots.at.push(this.coming.shift()!.at);
        story.heard('dot');
        this.draw();
      }
    }
    this.spark = Math.max(0, this.spark - dt * 1.2);
    return this.spark > 0 || this.coming.length > 0;
  }
  wish(d: number) {
    if (play.warming) return d === story.shown % 10 ? 1 : 0;
    return d === play.dots.target ? 1 : 0;
  }
  dress() {
    const { lamps, plates } = story.reader.board;
    const t = play.dots.target;
    // the plate to be read stands out
    for (let d = 0; d < 10; d++) plates[d * PLATE + 9] = play.warming ? 1 : d === t ? 1.5 : 0.6;
    if (this.spark > 0) lamps[(SIGNED + t) * LAMP + 4] = Math.min(1, lamps[(SIGNED + t) * LAMP + 4] + this.spark * 0.35);
  }
  leave() {
    const { plates } = story.reader.board;
    for (let d = 0; d < 10; d++) plates[d * PLATE + 9] = 1;
    if (play.warming) story.school.drop();
    play.warming = false;
    story.pen.fill(0);
    story.lay(3);
    play.on = null;
  }
}

/* ---------- pull the lamps ---------- */
class PullTheLamps implements Game {
  readonly rings = true;
  private own = story.reader.deep;
  private was = mark(AT.deep);
  private p = new Pulled();
  /** How much light each lamp has given lately; how brightly its plate is lit; how far it is on its way out. */
  private use = new Float32Array(FRONT).fill(0.5);
  private lit = new Float32Array(FRONT).fill(1);
  private out = new Float32Array(FRONT);
  /** Until it comes back, when all of them do. */
  private wait = new Float32Array(FRONT);
  private last = -1;
  private from: Spot = [0, 0];
  private showAt = -1e9;
  private dark = 0;
  private fell = 0;

  begin() {
    play.warming = this.was.seen < 9000;
    if (play.warming) story.school.teach('deep', this.own, this.was.seen, 2000, 7000);
    else this.again();
  }
  get may() {
    return !play.warming && !play.pull.over;
  }
  /** All lamps are in again. */
  again() {
    const net = new Net([784, FRONT, 10]);
    net.layers.forEach((l, i) => l.dials.set(this.own.layers[i].dials));
    story.school.drop();
    story.reader.deep = net;
    back(AT.deep, this.was);
    const { gone } = this.p;
    this.wait.forEach((_, j) => (this.wait[j] = gone[j] && !calm() ? 0.05 * (j % 16) + 0.06 * Math.floor(j / 16) : 0));
    this.p = new Pulled();
    this.use.fill(0.5);
    this.dark = 0;
    Object.assign(play.pull, { left: FRONT, dials: this.p.dials, nudged: 0, over: false, last: 0, right: ui.right[AT.deep] });
    story.dirty = true;
    story.judge();
    story.wake();
  }
  press() {
    play.pull.nudged++;
  }
  private take(j: number): boolean {
    const { school, reader } = story;
    if (play.warming || play.pull.over || !this.p.take(reader.deep, j)) return false;
    // whoever is just being taught has to be told that a lamp is missing now
    const { rate } = school;
    if (school.open) {
      school.drop();
      if (ui.held) story.quickly(Math.max(600, rate));
    }
    story.heard('pulled', this.p.left / FRONT);
    story.dirty = true;
    story.judge();
    const right = ui.right[AT.deep];
    const { pull } = play;
    if (right < LEAST) {
      Object.assign(pull, { over: true, last: this.p.left + 1 });
      this.dark = this.fell = 1;
      story.let();
      school.drop();
      story.heard('fell');
    } else if (!play.best.pull || this.p.left < play.best.pull) {
      play.best.pull = this.p.left;
      keep();
    }
    [pull.left, pull.dials, pull.right] = [this.p.left, this.p.dials, right];
    return true;
  }
  /** So many of them without looking. */
  blind(many = 10) {
    for (let n = 0; n < many && !play.pull.over && this.p.left > 1; n++) this.take(this.p.any());
    story.wake();
  }
  /** Which plate lies under a place of the table. */
  private plate(x: number, z: number): number {
    const [g] = grids(story.tall!);
    const [col, line] = [Math.round((x - g.x) / g.dx), Math.round((z - g.z) / g.dz)];
    return col < 0 || col >= g.row || line < 0 || line >= g.n / g.row ? -1 : line * g.row + col;
  }
  down(x: number, z: number) {
    const j = this.plate(x, z);
    if (j < 0 || !this.may) return false;
    this.from = [x, z];
    this.last = j;
    this.take(j);
    return true;
  }
  move(x: number, z: number) {
    // a quick hand skips none of the plates it passes
    const [a, b] = this.from;
    const n = Math.ceil(Math.hypot(x - a, z - b) / 9);
    for (let k = 1; k <= n && !play.pull.over; k++) {
      const j = this.plate(a + ((x - a) * k) / n, b + ((z - b) * k) / n);
      if (j >= 0 && j !== this.last) this.take(j);
      this.last = j;
    }
    this.from = [x, z];
  }
  up() {}
  shape(x: number, z: number) {
    const j = this.plate(x, z);
    return this.may && j >= 0 && !this.p.gone[j] ? 'pointer' : '';
  }
  step(dt: number, now: number) {
    const { reader } = story;
    if (play.warming) {
      if (now - this.showAt > 420) {
        this.showAt = now;
        story.lay(picture('deep', ui.seen[AT.deep]));
        story.judge();
      }
      if (ui.seen[AT.deep] >= 9000) {
        story.school.drop();
        play.warming = false;
        story.judge();
        this.was = mark(AT.deep);
        this.again();
      }
      return true;
    }
    // somebody's digit, one after the other, none of which it was ever nudged with
    if (!ui.held && !play.pull.over && now - this.showAt > 950) {
      this.showAt = now;
      story.lay(LEARN + Math.floor(Math.random() * TEST));
    }
    const { gone } = this.p;
    for (let j = 0; j < FRONT; j++) {
      this.use[j] += (reader.glow[j] - this.use[j]) * near(dt, 0.35);
      this.wait[j] = Math.max(0, this.wait[j] - dt);
      const goal = gone[j] || this.wait[j] > 0 ? 0 : 0.14 + 0.96 * Math.min(1, this.use[j] * 2.6);
      this.lit[j] += (goal - this.lit[j]) * near(dt, gone[j] ? 9 : 4);
      this.out[j] = gone[j] ? Math.min(1, this.out[j] + dt / (calm() ? 0.01 : 0.55)) : this.wait[j] > 0 ? this.out[j] : Math.max(0, this.out[j] - dt / 0.5);
    }
    if (!play.pull.over) this.dark = Math.max(0, this.dark - dt);
    this.fell = Math.max(0, this.fell - dt * 0.55);
    play.pull.right = ui.right[AT.deep];
    return true;
  }
  wish(d: number) {
    return d === story.shown % 10 ? 1 : 0;
  }
  dress() {
    const { lamps, plates } = story.reader.board;
    const { lit, out } = this;
    for (let j = 0; j < FRONT; j++) {
      plates[j * PLATE + 9] = lit[j];
      if (!out[j]) continue;
      const o = j * LAMP;
      lamps[o + 1] += 60 * out[j] ** 2;
      lamps[o + 3] *= Math.max(0, 1 - out[j]) ** 0.6;
      lamps[o + 4] = Math.min(1, lamps[o + 4] + 0.9 * (1 - out[j]));
    }
    // it has read too little: the ten go out, and so do the plates for a moment
    if (this.dark) for (let d = 0; d < 10; d++) lamps[(SIGNED + d) * LAMP + 4] *= 1 - 0.85 * smooth(this.dark);
    if (this.fell > 0) for (let j = 0; j < FRONT; j++) plates[j * PLATE + 9] *= 1 - 0.9 * smooth(this.fell);
  }
  /** Upright, the picture lies small below the plates: they need the room, and a finger has to find them. */
  get pad(): [number, number, number, number] | null {
    return story.tall ? [MID, HOME[1] + 17 + 12 + 50, 50, 1] : null;
  }
  view(w: number, h: number, part: Part): Aim | null {
    if (w >= h) return null;
    // and one looks more from above: then a plate is as high as it is wide
    const [g, l] = grids(true);
    const see: V3[] = [];
    for (const j of [0, g.row - 1, g.n - g.row, g.n - 1]) {
      const [x, z] = placeOf(g, j);
      see.push([x - 16, 0, z - 16.5], [x + 16, 0, z - 16.5], [x - 16, 0, z + 16.5], [x + 16, 0, z + 16.5]);
    }
    for (let d = 0; d < l.n; d++) {
      const [x, z] = placeOf(l, d);
      const { y, z: b, r } = l.lamp;
      see.push([x - r, y, z + b], [x + r, y, z + b], [x, y + r, z + b]);
    }
    const [px, pz, half] = this.pad!;
    see.push([px - half, 0, pz + half], [px + half, 0, pz + half]);
    return fitAll(see, part, { el: 66, az: 0, fov: 34 }, w, h);
  }
  leave() {
    const { plates } = story.reader.board;
    for (let j = 0; j < FRONT; j++) plates[j * PLATE + 9] = 1;
    story.school.drop();
    // what it learned to be played with, it keeps; what was pulled out is there again
    if (play.warming) this.was = mark(AT.deep);
    play.warming = false;
    story.reader.deep = this.own;
    back(AT.deep, this.was);
    play.on = null;
  }
}

/* ---------- next letter ---------- */
class NextLetter implements Game {
  readonly rings = false;
  readonly may = false;
  private own = { net: story.writer.net, window: story.writer.window.slice(), text: story.writer.text };
  private was = mark(AT.writer);
  private duel = new Duel(story.book!);
  /** The page can be read up to here. */
  private upto = 0;
  private due = 0;
  private left = 0;

  begin() {
    this.again();
  }
  /** A new page, and a new writer that knows nothing. */
  again() {
    const { writer, school } = story;
    school.drop();
    this.duel = new Duel(story.book!);
    this.upto = this.duel.start + (calm() ? this.duel.at - this.duel.start : 12);
    writer.net = newNet(11 + Math.floor(Math.random() * 9999));
    writer.wished = -1;
    writer.secret = true;
    story.lines = 0;
    story.dirty = true;
    Object.assign(play.letters, { phase: 'run', round: 0, you: 0, it: 0, answer: '', yours: '', its: '', end: '', own: '', read: 0, time: 0 });
    school.teach('writer', writer.net, 0, 300, 1300);
    this.see();
    story.wake();
  }
  private see() {
    const { letters } = story.book!;
    play.letters.text = spell(letters.subarray(Math.max(this.duel.start, this.upto - 260), this.upto));
    story.writer.window.set(letters.subarray(this.upto - WINDOW, this.upto));
  }
  /** The visitor has chosen: 0 to 25 are the letters, 26 is the space. */
  guess(letter: number) {
    const l = play.letters;
    if (l.phase !== 'ask') return;
    const { writer, book } = story;
    const { duel } = this;
    read(writer.net, book!.letters, duel.at - WINDOW);
    const its = writer.net.says;
    const right = duel.answer;
    duel.say(letter, its);
    Object.assign(l, { phase: 'show', round: duel.round, you: duel.you, it: duel.it, answer: spell([right]), yours: spell([letter]), its: its < 0 ? '' : spell([its]) });
    writer.secret = false;
    writer.wished = right;
    this.left = letter === right && its === right ? 1 : 1.6;
    story.heard(letter === right ? 'right' : 'wrong');
    story.wake();
  }
  down() {
    return false;
  }
  move() {}
  up() {}
  shape() {
    return '';
  }
  /** It learns while the visitor thinks, not while they are away. */
  pause() {
    story.school.stop();
  }
  step(dt: number) {
    const l = play.letters;
    const { writer, school } = story;
    if (!school.open && l.phase !== 'over') school.teach('writer', writer.net, ui.seen[AT.writer], 1300, 1300);
    l.read = ui.seen[AT.writer];
    if (l.phase !== 'over') l.time += dt;
    if (l.phase === 'run') {
      const end = this.duel.at;
      this.due += dt * 26;
      for (; this.due >= 1 && this.upto < end; this.due--) {
        this.upto++;
        story.heard('letter', story.book!.letters[this.upto - 1] === 26 ? 1 : 0);
      }
      this.due = Math.min(this.due, 1);
      this.see();
      if (this.upto >= end) l.phase = 'ask';
    } else if (l.phase === 'show' && (this.left -= dt) <= 0) {
      writer.wished = -1;
      writer.secret = true;
      if (this.duel.over) {
        l.phase = 'over';
        school.stop();
        writer.secret = false;
        writer.window.set(story.book!.letters.subarray(this.upto - WINDOW + 1, this.upto + 1));
        writer.text = '';
        l.end = spell(story.book!.letters.subarray(this.upto - 11, this.upto + 1)).replace(/^\S*\s/, '');
        this.due = -26; // a breath, so that one can read who has won
        const [you, it] = play.best.letters;
        if (l.you - l.it > you - it || !you) {
          play.best.letters = [l.you, l.it];
          keep();
        }
        if (l.you > l.it) story.heard('match');
      } else {
        l.phase = 'run';
        this.due = 0;
      }
    }
    if (l.phase !== 'over') return true;
    // it takes its own guess for the next letter, and goes on from there
    if (l.own.length >= 110 && l.own.endsWith(' ')) return false;
    if (this.due < 0) this.due = Math.min(0, this.due + dt * 26);
    else if (writer.write(dt, 15)) {
      l.own = writer.text;
      story.heard('letter', l.own.endsWith(' ') ? 1 : 0);
    }
    return true;
  }
  wish() {
    return 0;
  }
  dress() {}
  view(w: number, h: number, part: Part): Aim {
    const [, , desk, last] = grids(w < h);
    const see: V3[] = [];
    for (let j = 0; j < last.n; j += w < h ? 1 : 13) {
      const [x, z] = placeOf(last, j);
      const { y, z: b, r } = last.lamp;
      see.push([x - r * 1.2, y, z + b], [x + r * 1.2, y, z + b], [x, y + r * 1.2, z + b]);
    }
    // the lamps are what counts here; of the desk behind which they stand, as much as there is room for
    see.push([desk.x + 7.5 * 32, 0, placeOf(desk, desk.row * (w < h ? 17 : 15))[1]]);
    return fitAll(see, part, { el: w < h ? 50 : 34, az: 0, fov: 34 }, w, h);
  }
  leave() {
    const { writer, school } = story;
    school.drop();
    Object.assign(writer, this.own);
    writer.wished = -1;
    writer.secret = false;
    story.lines = 90;
    back(AT.writer, this.was);
    play.on = null;
  }
}

/* ---------- which one is on ---------- */
class Games {
  dots: TwoDots | null = null;
  pull: PullTheLamps | null = null;
  letters: NextLetter | null = null;

  start(name: Name) {
    if (ui.at !== STOP[name] || ui.moving || !ui.ready || !ui.book || !ui.taught) return;
    story.stop();
    play.on = name;
    this.dots = name === 'dots' ? new TwoDots() : null;
    this.pull = name === 'pull' ? new PullTheLamps() : null;
    this.letters = name === 'letters' ? new NextLetter() : null;
    story.play((this.dots ?? this.pull ?? this.letters)!);
  }
  stop() {
    story.stop();
  }
}
export const games = new Games();

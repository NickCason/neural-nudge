/** Pull the lamps, on the table. The rules are in pull.ts. */
import { LEARN, TEST } from '../data/sheet';
import { picture } from '../net/lesson';
import { Net } from '../net/net';
import { type Part, SIGNED, smooth } from '../story/poses';
import { type Game, story, ui } from '../story/story.svelte';
import { AT, FRONT, grids, HOME, MID, placeOf } from '../story/table';
import { type Aim, fitAll, type V3 } from '../view/camera';
import { LAMP, PLATE } from '../view/scene';
import { LEAST, Pulled } from './pull';
import { back, calm, keep, mark, near, play } from './state.svelte';

export class PullTheLamps implements Game {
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
  private from: [number, number] = [0, 0];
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

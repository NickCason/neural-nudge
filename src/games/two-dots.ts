/** Two dots, on the table. The rules are in dots.ts. */
import { picture } from '../net/lesson';
import { lightsOf } from '../net/pictures';
import { SIGNED } from '../story/poses';
import { type Game, story, ui } from '../story/story.svelte';
import { AT } from '../story/table';
import { LAMP, PLATE } from '../view/scene';
import { Dots, ENOUGH, MOST, ORDER, says, shortest, type Spot } from './dots';
import { keep, play } from './state.svelte';

export class TwoDots implements Game {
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

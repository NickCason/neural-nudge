/** Your own sign, on the table. The rules are in sign.ts. */
import { FIRST } from '../net/lesson';
import { type Part, SIGNED } from '../story/poses';
import { type Game, story, ui } from '../story/story.svelte';
import { AT } from '../story/table';
import { type Aim, fitAll } from '../view/camera';
import { LAMP, OWN } from '../view/scene';
import { FEW, FIVE, Sign, YES } from './sign';
import { back, keep, mark, play } from './state.svelte';

/** Whose turn it is: the visitor's own drawings, or what others have written. */
export type Whose = 'yours' | 'others';
/** After so many seconds without the pen a drawing is finished. */
const REST = 1.15;
const INK = 140;
/** The pen is thicker here than in the walk, about as thick as what others have written. */
const PEN = 10.5;
/** The first nudges of each hold are slow enough to follow: how long they take, by what factor they get shorter, and down to what (milliseconds). */
const PACE = { yours: [640, 0.82, 170], others: [540, 0.8, 45] } as const;

/** A drawing as a small picture: in the middle, as large as it goes, white on black. */
function picture(pen: Float32Array): HTMLCanvasElement {
  let [x0, x1, y0, y1] = [INK, -1, INK, -1];
  for (let i = 0; i < pen.length; i++) {
    if (pen[i] < 0.12) continue;
    const [x, y] = [i % INK, Math.floor(i / INK)];
    [x0, x1, y0, y1] = [Math.min(x0, x), Math.max(x1, x), Math.min(y0, y), Math.max(y1, y)];
  }
  const from = document.createElement('canvas');
  from.width = from.height = INK;
  const f = from.getContext('2d')!;
  const d = f.createImageData(INK, INK);
  for (let i = 0; i < pen.length; i++) d.data.set([255, 255, 255, 255 * Math.min(1, pen[i])], i * 4);
  f.putImageData(d, 0, 0);
  const on = document.createElement('canvas');
  on.width = on.height = 128;
  const c = on.getContext('2d', { willReadFrequently: true })!;
  c.fillStyle = '#000';
  c.fillRect(0, 0, 128, 128);
  const size = Math.max(x1 - x0, y1 - y0, 8) + 2;
  const k = 104 / size;
  c.imageSmoothingQuality = 'high';
  c.drawImage(from, 64 - ((x0 + x1) / 2) * k, 64 - ((y0 + y1) / 2) * k, INK * k, INK * k);
  return on;
}

export class OwnSign implements Game {
  readonly may = false;
  readonly quick = 20;
  // about a hundred dials share the work here, so each of them turns by a hundredth or two
  readonly gain = 44;
  private own = { net: story.reader.plate, painted: ui.painted };
  private was = mark(AT.plate);
  private sign = new Sign();
  /** Something is on the pad that has not been looked at yet, and since when the pen has been away: by the clock, for a slow device draws few pictures in a second. */
  private fresh = false;
  private lifted = 0;
  private down_ = false;
  private last: [number, number] = [0, 0];
  private beat: { t: number; len: number; told: boolean } | null = null;
  private beats = 0;
  private showAt = -1e9;
  private spark = 0;

  begin() {
    this.again();
  }
  /** A new plate that knows nothing, and no drawings. */
  again() {
    this.release();
    this.sign = new Sign();
    story.reader.plate = this.sign.net;
    Object.assign(play.sign, { phase: 'draw', marks: [], taken: 0, hold: '', last: '', turns: 0, wait: 0, light: 0, verdict: '', tries: 0, inAt: 0 });
    this.wipe();
    story.dirty = true;
    story.lookAgain();
  }
  /** Upright, the pad is small among all the rest: while the five are drawn, it has the screen to itself. Then one steps back and sees the lamp. */
  view(w: number, h: number, part: Part): Aim | null {
    if (w >= h || play.sign.phase !== 'draw') return null;
    const [x, z, half] = story.padOf(AT.plate);
    const r = half * 1.04;
    return fitAll([[x - r, 0, z - r], [x + r, 0, z - r], [x - r, 0, z + r], [x + r, 0, z + r]], part, { el: 68, az: 0, fov: 34 }, w, h);
  }
  /** The pad is empty again. */
  private wipe() {
    story.pen.fill(0);
    story.reader.want.fill(0);
    ui.mine = true;
    story.foreign = false;
    this.fresh = false;
    play.sign.wait = 0;
    play.sign.verdict = '';
    story.wake();
  }
  /** What the lamp makes of the five and of the 100 others. */
  private look() {
    const light = this.sign.known();
    play.sign.marks = play.sign.marks.map((m, i) => ({ ...m, light: light[i] }));
    play.sign.taken = this.sign.taken(story.pictures!);
    const knows = light.length === FIVE && light.every((v) => v > YES) && play.sign.taken <= FEW;
    if (knows && !play.sign.knows && play.sign.turns > 1 && !play.best.sign) {
      this.spark = 1;
      story.heard('match');
      play.best.sign = 1;
      keep();
    }
    play.sign.knows = knows;
  }
  /** A finished drawing: one of the five, or a question to the lamp. */
  private done() {
    const s = play.sign;
    this.fresh = false;
    s.wait = 0;
    if (s.phase === 'draw') {
      const image = picture(story.pen);
      this.sign.add(story.reader.want);
      s.marks = [...s.marks, { src: image.toDataURL('image/png'), light: 0 }];
      story.wear(image);
      story.heard('right');
      this.wipe();
      if (s.marks.length === FIVE) {
        s.phase = 'teach';
        story.lookAgain();
      }
      return;
    }
    const yes = s.light > YES;
    s.verdict = yes ? 'yes' : 'no';
    if (s.phase === 'guest') {
      s.tries++;
      if (yes && !s.inAt) s.inAt = s.tries;
    }
    if (yes) this.spark = 1;
    story.heard(yes ? 'right' : 'wrong');
  }
  /** Lays one of the five under the plate again; while they are still being drawn, it is taken away instead. */
  tap(i: number) {
    const s = play.sign;
    if (s.phase === 'draw') {
      this.sign.drawings.splice(i, 1);
      s.marks = s.marks.filter((_, k) => k !== i);
      story.wake();
      return;
    }
    if (s.phase === 'guest' || s.hold) return;
    this.wipe();
    story.reader.want.set(this.sign.drawings[i].points);
    ui.mine = false;
  }
  /** For those who cannot draw on the pad: five people's drawings of one letter. */
  borrow(letter: number) {
    if (play.sign.phase !== 'draw' || !story.pictures) return;
    for (let k = play.sign.marks.length; k < FIVE; k++) {
      const points = story.pictures.points(10_000 + k * 26 + letter);
      for (let i = 0; i < INK * INK; i++) story.pen[i] = points[Math.floor(i / (INK * 5)) * 28 + Math.floor((i % INK) / 5)];
      story.reader.want.set(points);
      this.done();
    }
  }
  /** Somebody else has the table now: they see the dials, but not the five drawings, nor the sign on the lamp. */
  hand(on: boolean) {
    Object.assign(play.sign, { phase: on ? 'guest' : 'teach', tries: 0, inAt: 0 });
    this.wipe();
  }

  /* ---------- the two levers ---------- */
  hold(whose: Whose) {
    const s = play.sign;
    if (s.phase !== 'teach' || s.hold) return;
    this.wipe();
    ui.mine = false;
    s.hold = whose;
    if (s.last !== whose) s.turns++;
    s.last = whose;
    this.beats = 0;
    this.beat = null;
    story.wake();
  }
  /** Lets go of a lever: of the one that is meant, because one button may lose the focus just when the other is pressed. */
  release(whose: Whose | '' = play.sign.hold) {
    if (whose !== play.sign.hold) return;
    if (whose) story.heard('rain', 0, 0);
    play.sign.hold = '';
    story.wake();
  }
  /** What lies under the plate for the next nudge. When they come too fast to follow, not every one of them is shown. */
  private lay(len: number, now: number) {
    if (len < 300 && now - this.showAt < 420) return;
    this.showAt = now;
    const { sign } = this;
    if (play.sign.last === 'yours') story.reader.want.set(sign.drawings[sign.next].points);
    else story.pictures!.points(sign.stranger, story.reader.want);
    ui.mine = false;
  }
  /** Nudge after nudge while a lever is held. It goes by the clock, so that a slow device learns as fast as a quick one. */
  private teach(dt: number, now: number): boolean {
    const s = play.sign;
    const { board } = story.reader;
    let left = dt * 1000;
    while (left > 0) {
      if (!this.beat) {
        if (!s.hold) break;
        const [first, by, least] = PACE[s.hold];
        const len = Math.max(least, first * by ** this.beats++);
        this.lay(len, now);
        this.beat = { t: 0, len, told: false };
      }
      const q = this.beat;
      const takes = Math.min(left, (1 - q.t) * q.len);
      q.t += takes / q.len + 1e-6;
      left -= Math.max(takes, 0.5);
      // the light arrives, the lamp is compared with its ring, the wish runs back, the dials turn
      const run = Math.max(0, Math.min(1, (q.t - 0.34) / 0.42));
      board.back = [run, run > 0 && run < 1 ? Math.max(0, Math.min(1, (q.len - 90) / 260)) : 0];
      story.gaps();
      if (q.t >= 0.72 && !q.told) {
        q.told = true;
        if (s.last === 'yours') this.sign.yours();
        else this.sign.others(story.pictures!);
        const far = Math.abs(board.gap[FIRST]);
        if (far > 0.02 && q.len > 80) story.heard('turned', 30, far);
        story.dirty = true;
        this.look();
      }
      if (q.t >= 1) {
        this.beat = null;
        board.back = [0, 0];
        if (s.hold && q.len <= 80) story.heard('rain', 0.5, Math.min(1, s.taken / 60 + 0.2));
        if (!s.hold) this.wipe();
      }
    }
    return !!this.beat || !!s.hold;
  }

  /* ---------- the pad ---------- */
  private on(x: number, z: number, more = 1) {
    const [px, pz, half] = story.pad;
    return Math.abs(x - px) < half * more && Math.abs(z - pz) < half * more;
  }
  down(x: number, z: number) {
    if (!this.on(x, z, 1.12) || play.sign.hold || this.beat) return false;
    if (!this.fresh) this.wipe();
    this.fresh = this.down_ = true;
    this.last = [x, z];
    story.dab(x, z, x, z, PEN);
    return true;
  }
  move(x: number, z: number) {
    story.heard('pen', Math.hypot(x - this.last[0], z - this.last[1]) / story.pad[2] / 0.12);
    story.dab(this.last[0], this.last[1], x, z, PEN);
    this.last = [x, z];
  }
  up() {
    this.down_ = false;
    this.lifted = performance.now();
    story.heard('pen');
  }
  shape(x: number, z: number) {
    return this.on(x, z) ? 'crosshair' : '';
  }

  /* ---------- time ---------- */
  step(dt: number, now: number) {
    const s = play.sign;
    const busy = this.teach(dt, now);
    s.light = story.reader.glow[SIGNED + FIRST];
    if (this.fresh && !this.down_) {
      s.wait = Math.max(0, Math.min(1, (performance.now() - this.lifted) / 1000 / REST));
      if (s.wait >= 1) this.done();
    } else s.wait = 0;
    this.spark = Math.max(0, this.spark - dt * 1.2);
    return busy || this.fresh || this.spark > 0;
  }
  get rings() {
    return !!this.beat || !!play.sign.hold;
  }
  wish(d: number) {
    return d === FIRST && play.sign.last === 'yours' ? 1 : 0;
  }
  dress() {
    const { lamps } = story.reader.board;
    const o = (SIGNED + FIRST) * LAMP;
    // the lamp bears the visitor's sign; whoever is to find it out does not get to see it
    lamps[o + 5] = play.sign.marks.length && play.sign.phase !== 'guest' ? OWN : -1;
    if (this.spark > 0) lamps[o + 4] = Math.min(1, lamps[o + 4] + this.spark * 0.35);
  }
  leave() {
    const { reader } = story;
    this.release();
    reader.board.back = [0, 0];
    reader.plate = this.own.net;
    ui.painted = this.own.painted;
    back(AT.plate, this.was);
    story.pen.fill(0);
    story.lay(3);
    play.on = null;
  }
}

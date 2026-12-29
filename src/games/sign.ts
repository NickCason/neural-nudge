/**
 * Your own sign: one plate and one lamp that know nothing. The visitor draws a sign five times and then decides what the
 * plate is shown: those five, or what other people have written. With nothing but the five the lamp soon says yes to
 * nearly everything; with nothing but the others it forgets the sign. In turns it learns both.
 */
import { LEARN, LETTERS, TEST } from '../data/sheet';
import { STEP } from '../net/lesson';
import { Net } from '../net/net';
import { lightsOf, type Pictures } from '../net/pictures';

export const FIVE = 5;
/** From here on the lamp says yes. */
export const YES = 0.5;
/** So few of 100 others may light the lamp when it is said to know the sign. */
export const FEW = 3;

interface Lights {
  which: ArrayLike<number>;
  bright: ArrayLike<number>;
}
/** What other people have written: three digits, then a letter. Half of the letters are kept back for the 100 it is tried on. */
export const other = (n: number) => (n % 4 === 3 ? LEARN + TEST + ((n * 37) % (LETTERS / 2)) : (n * 7919) % LEARN);
/** The 100 it is tried on: 70 digits and 30 letters, and it is never nudged with any of them. */
export const tried = (k: number) => (k < 70 ? LEARN + ((k * 7) % (TEST / 10)) * 10 + (k % 10) : LEARN + TEST + LETTERS / 2 + ((k * 31) % (LETTERS / 2)));

export class Sign {
  net = new Net([784, 1]);
  readonly drawings: (Lights & { points: Float32Array })[] = [];
  private mine = 0;
  private theirs = 0;

  /** One more drawing of the sign, if there is room for it. */
  add(points: Float32Array) {
    if (this.drawings.length < FIVE) this.drawings.push({ ...lightsOf(points), points: points.slice() });
  }
  light(l: Lights): number {
    return this.net.look(l.which, l.bright)[0];
  }
  /** Which of the drawings comes next, and which of the others. */
  get next() {
    return this.mine % Math.max(1, this.drawings.length);
  }
  get stranger() {
    return other(this.theirs);
  }
  /** One nudge with the next drawing: the lamp should be full. */
  yours() {
    this.light(this.drawings[this.next]);
    this.net.nudge([1], STEP.plate);
    this.mine++;
  }
  /** One nudge with what somebody else has written: the lamp should stay dark. */
  others(from: Pictures) {
    this.light(from.lights(this.stranger));
    this.net.nudge([0], STEP.plate);
    this.theirs++;
  }
  /** How bright the lamp is for every drawing, and how many of 100 others it says yes to. */
  known(): number[] {
    return this.drawings.map((d) => this.light(d));
  }
  taken(from: Pictures): number {
    let n = 0;
    for (let k = 0; k < 100; k++) if (this.light(from.lights(tried(k))) > YES) n++;
    return n;
  }
}

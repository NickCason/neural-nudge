/** The network that writes. It sees eight letters and guesses the ninth. Then it takes its own guess for the next letter, and so on. */
import { type Book, read, SIGNS, WINDOW } from '../net/lesson';
import { Net } from '../net/net';
import { LAMP, PLATE } from '../view/scene';
import { newWriter, shareOfWriter, smooth } from './poses';
import { Turning } from './reader';
import { DESK } from './table';

const ABC = 'abcdefghijklmnopqrstuvwxyz ';
export const spell = (letters: ArrayLike<number>) => Array.from(letters, (i) => ABC[i]).join('');
export const newNet = (seed = 5) => new Net([WINDOW * SIGNS, DESK, SIGNS], seed, WINDOW);

export class Writer {
  board = newWriter(false);
  net = newNet();
  book: Book | null = null;
  /** The letters it has before its eyes. */
  window = Uint8Array.from('alice was'.slice(-WINDOW), (c) => ABC.indexOf(c));
  /** What it should guess, when it is learning from the book; otherwise -1. */
  wished = -1;
  text = '';
  /** Nobody may see yet what it is going to say. */
  secret = false;
  turning = new Turning();
  private due = 0;
  private lit = new Float32Array(WINDOW * SIGNS);

  constructor() {
    this.board.gain = 3;
    this.board.threads = 0.5;
  }
  /** Puts eight letters of the book before its eyes. */
  open(at: number) {
    const { letters } = this.book!;
    this.window.set(letters.subarray(at, at + WINDOW));
    this.wished = letters[at + WINDOW];
    this.text = spell(letters.subarray(Math.max(0, at - 26), at + WINDOW));
  }
  /** Goes on with what it has written itself. */
  own() {
    if (this.wished < 0) return;
    this.wished = -1;
    this.text = spell(this.window);
  }
  /** Writes as many letters as fit into the time. The brighter a lamp, the likelier it is taken. */
  write(dt: number, speed: number): number {
    this.due = Math.min(this.due + dt * speed, 3);
    let n = 0;
    for (; this.due >= 1; this.due--, n++) {
      const glow = read(this.net, this.window, 0);
      let all = 0;
      for (const g of glow) all += g ** 1.6;
      let u = Math.random() * all;
      let j = all > 0 ? 0 : Math.floor(Math.random() * SIGNS);
      if (all > 0) while (j < SIGNS - 1 && (u -= glow[j] ** 1.6) > 0) j++;
      this.text = (this.text + ABC[j]).slice(-400);
      this.window.copyWithin(0, 1);
      this.window[WINDOW - 1] = j;
    }
    return n;
  }
  get glow() {
    return this.net.glow[1];
  }

  lamps(s: number, dials: number, k: number, ring: number) {
    const { board: b, net, lit, window } = this;
    read(net, window, 0);
    lit.fill(0);
    for (let i = 0; i < WINDOW; i++) lit[i * SIGNS + window[i]] = 1;
    let moved = 0;
    for (let i = 0; i < lit.length; i++) {
      const d = lit[i] - b.lights[i];
      b.lights[i] += d * k;
      moved += Math.abs(d);
    }
    b.lights[WINDOW * SIGNS] = 1;
    const { x: at } = { x: b.size.lights };
    for (let j = 0; j < DESK; j++) {
      b.lamps[j * LAMP + 4] += (net.glow[0][j] - b.lamps[j * LAMP + 4]) * k;
      b.lights[at + j] = b.lamps[j * LAMP + 4];
    }
    b.lights[at + DESK] = 1;
    for (let j = 0; j < SIGNS; j++) {
      const o = (DESK + j) * LAMP;
      const d = (this.secret ? 0 : net.glow[1][j]) - b.lamps[o + 4];
      b.lamps[o + 4] += d * k;
      moved += Math.abs(d);
      b.lamps[o + 6] += ((this.wished >= 0 ? ring : 0) - b.lamps[o + 6]) * 0.25;
      b.lamps[o + 7] = j === this.wished ? 1 : 0;
    }
    for (let j = 0; j < b.n; j++) {
      const n = shareOfWriter(j, dials);
      b.plates[j * PLATE + 11] = n;
      b.lamps[j * LAMP + 3] = this.size[j < DESK ? 0 : 1] * smooth(n / (j < DESK ? 200 : 480)) + 1e-6;
    }
    b.changed.lights = true;
    return moved > 0.05;
  }
  size = [1, 1];

  /** The dials onto the sheet. */
  put(dials: number, k: number, quiet = false) {
    const { board: b, net, turning } = this;
    const show = quiet ? 0 : b.gain * 9;
    turning.begin();
    let j = 0;
    for (const [l, g] of b.groups.entries()) {
      const { dials: d, lights } = net.layers[l];
      for (let p = 0; p < g.count; p++, j++) {
        const n = shareOfWriter(j, dials);
        let at = (b.plates[j * PLATE + 7] * b.size.w + b.plates[j * PLATE + 6]) * 2;
        const row = p * (lights + 1);
        for (let i = 0, col = 0; i < n; i++) {
          turning.put(b.sheet, at, d[row + i], k, show);
          at += 2;
          if (++col === g.across) {
            col = 0;
            at += (b.size.w - g.across) * 2;
          }
        }
      }
    }
    b.changed.sheet = true;
  }
}

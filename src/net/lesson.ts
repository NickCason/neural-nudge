/** What the networks learn from, and in which order: the same for the page and for the worker that does most of it. */
import { LEARN } from '../data/sheet';
import type { Net } from './net';
import type { Pictures } from './pictures';

export type Kind = 'plate' | 'ten' | 'deep' | 'writer';
/** The digit that the single plate is after, and all the others. */
export const FIRST = 3;
export const OTHERS = [0, 1, 2, 4, 5, 6, 7, 8, 9];
/** How far one nudge turns a dial that had full light and a lamp that was completely wrong. */
export const STEP: Record<Kind, number> = { plate: 0.005, ten: 0.005, deep: 0.02, writer: 0.02 };

/** The n-th picture. The primes only see to it that all of them come up, in no order one would notice. */
export function picture(kind: Kind, n: number): number {
  if (kind !== 'plate') return (n * 7919) % LEARN;
  const k = (n * 7919) % (LEARN / 10);
  return k * 10 + (n % 2 ? OTHERS[(n >> 1) % 9] : FIRST);
}

/** A text of 27 signs, and how the writer sees it: a window of eight letters, one light on for each. */
export const WINDOW = 8;
export const SIGNS = 27;
export class Book {
  readonly length: number;
  constructor(readonly letters: Uint8Array) {
    this.length = letters.length;
  }
  static of(text: string) {
    return new Book(Uint8Array.from(text, (c) => (c === ' ' ? 26 : c.charCodeAt(0) - 97)));
  }
  /** The last part is never learned from: it is there to see how well it guesses. */
  get learned() {
    return Math.floor(this.length * 0.97) - WINDOW - 1;
  }
  /** Where the n-th lesson begins; the letter to guess comes right after the window. */
  place(n: number): number {
    return (n * 104729) % this.learned;
  }
}
const which = new Uint16Array(WINDOW);
const FULL = new Float32Array(WINDOW).fill(1);
/** Shows the writer eight letters. */
export function read(net: Net, letters: ArrayLike<number>, at: number): Float32Array {
  for (let k = 0; k < WINDOW; k++) which[k] = k * SIGNS + letters[at + k];
  return net.look(which, FULL);
}

/** One lesson: look, compare, nudge. */
export function lesson(kind: Kind, net: Net, n: number, from: { pictures: Pictures | null; book: Book | null }): void {
  if (kind === 'writer') {
    const b = from.book!;
    const at = b.place(n);
    read(net, b.letters, at);
    net.nudge(b.letters[at + WINDOW], STEP.writer);
    return;
  }
  const i = picture(kind, n);
  const { which, bright } = from.pictures!.lights(i);
  net.look(which, bright);
  net.nudge(kind === 'plate' ? [i % 10 === FIRST ? 1 : 0] : i % 10, STEP[kind]);
}

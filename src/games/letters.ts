/**
 * Next letter: the visitor and a writer that knows nothing yet guess the same letters of the same page. The page is from
 * the end of the book, which no writer here is ever nudged with. The writer sees eight letters, the visitor all of them.
 */
import { type Book, WINDOW } from '../net/lesson';

export const ROUNDS = 20;
/** So many letters stand there before the first question. */
const LEAD = 46;
const SPACE = 26;

export class Duel {
  /** Where the page begins, and which letters of the book are asked for. */
  readonly start: number;
  readonly places: number[] = [];
  round = 0;
  you = 0;
  it = 0;

  constructor(private book: Book, r: () => number = Math.random) {
    const first = book.learned + WINDOW + 2;
    // five to thirteen letters between two questions
    const steps = Array.from({ length: ROUNDS - 1 }, () => 5 + Math.floor(r() * 9));
    const long = LEAD + steps.reduce((a, b) => a + b, 0) + 2;
    let at = first + Math.floor(r() * (book.length - first - long - 24));
    while (book.letters[at - 1] !== SPACE) at++; // a page begins with a whole word
    this.start = at;
    let p = at + LEAD;
    this.places.push(p);
    for (const s of steps) this.places.push((p += s));
  }
  get over() {
    return this.round >= ROUNDS;
  }
  /** The place of the letter in question. */
  get at() {
    return this.places[Math.min(this.round, ROUNDS - 1)];
  }
  get answer() {
    return this.book.letters[this.at];
  }
  /** Both have guessed. */
  say(yours: number, its: number) {
    if (yours === this.answer) this.you++;
    if (its === this.answer) this.it++;
    this.round++;
  }
}

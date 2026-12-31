import text from '../../public/data/alice.txt?raw';
import { describe, expect, it } from 'vitest';
import { Book, lesson, WINDOW } from '../net/lesson';
import { dice, Net } from '../net/net';
import { Dots, ENOUGH, INK, R, says, shortest, type Spot } from './dots';
import { Duel, ROUNDS } from './letters';
import { Pulled, WITH } from './pull';
import { FEW, FIVE, other, Sign, tried, YES } from './sign';
import { fit, Pictures } from '../net/pictures';
import { LEARN, LETTERS, TEST } from '../data/sheet';

const near = (a: number, b: number, by = 1e-4) => expect(Math.abs(a - b)).toBeLessThan(by);
const lookAt = (net: Net, light: Float32Array) => {
  const which = [...light.keys()].filter((i) => light[i] > 0);
  net.look(which, which.map((i) => light[i]));
  return net.sums[net.sums.length - 1];
};
/** Ten plates with soft hills and valleys in them, as learning makes them. */
const hilly = (seed: number, high: number) => {
  const r = dice(seed);
  const net = new Net([784, 10]);
  for (let j = 0; j < 10; j++)
    for (let n = 0; n < 9; n++) {
      const [x, y, s, w] = [r() * 28, r() * 28, 2 + r() * 3, (r() - 0.5) * high];
      for (let i = 0; i < 784; i++) net.layers[0].dials[j * 785 + i] += w * Math.exp(-((((i % 28) - x) ** 2 + (Math.floor(i / 28) - y) ** 2) / (2 * s * s)));
    }
  return net;
};

describe('two dots', () => {
  it('a dot is a round spot of light, whole on the pad and cut off at its edge', () => {
    const d = new Dots();
    const pen = new Float32Array(INK * INK);
    d.at = [[14, 14]];
    d.draw(pen);
    const all = d.light.reduce((a, v) => a + v, 0);
    near(all, Math.PI * R * R, 0.6);
    expect(Math.max(...d.light)).toBeLessThanOrEqual(1.0001);
    d.at = [[0, 14]];
    d.draw(pen);
    near(d.light.reduce((a, v) => a + v, 0), all / 2, 0.4);
  });
  it('says for every dot what it gave, also where two overlap: together it is the sum of the lamp', () => {
    const net = hilly(3, 0.4);
    for (let j = 0; j < 10; j++) net.layers[0].dials[j * 785 + 784] = 0.03 * j;
    const d = new Dots();
    d.at = [[8, 9], [11, 10], [20, 21]];
    d.draw(new Float32Array(INK * INK));
    const sums = lookAt(net, d.light);
    for (const t of [0, 4, 9]) {
      const { dots, own } = d.parts(net, t);
      near(dots.reduce((a, b) => a + b, own), sums[t]);
    }
  });
  it('finds the dot under a finger', () => {
    const d = new Dots();
    d.at = [[5, 5], [12, 5]];
    expect([d.under(6, 6), d.under(11, 4), d.under(20, 20)]).toEqual([0, 1, -1]);
  });
  it('what the search finds is right, and it finds nothing shorter where there is nothing', () => {
    let some = 0;
    for (const seed of [1, 2, 3, 4]) {
      const net = hilly(seed, 0.22);
      for (const t of [0, 5, 8]) {
        const way = shortest(net, t);
        if (!way) continue;
        some++;
        const d = new Dots();
        d.at = way;
        d.draw(new Float32Array(INK * INK));
        expect(says(lookAt(net, d.light), t)).toBe(true);
        if (way.length < 2) continue;
        // a thousand tries with one dot less
        const r = dice(seed + t);
        for (let n = 0; n < 1000; n++) {
          d.at = Array.from({ length: Math.min(2, way.length - 1) }, () => [2.5 + r() * 23, 2.5 + r() * 23] as Spot);
          if (d.at.length === 2 && Math.hypot(d.at[0][0] - d.at[1][0], d.at[0][1] - d.at[1][1]) < 2 * R) continue;
          d.draw(new Float32Array(INK * INK));
          const s = lookAt(net, d.light);
          // the search looks from cell to cell: between two cells there may be a hair more
          if (says(s, t)) expect(s[t]).toBeLessThan(ENOUGH + 0.05);
        }
      }
    }
    expect(some).toBeGreaterThan(5);
  });
});

describe('pull the lamps', () => {
  it('what is gone stays dark, whatever is nudged, and takes its dials along', () => {
    const r = dice(8);
    const net = new Net([784, 128, 10], 3);
    const p = new Pulled();
    for (const j of [0, 5, 77, 127]) expect(p.take(net, j)).toBe(true);
    expect(p.take(net, 77)).toBe(false);
    expect(p.left).toBe(124);
    expect(p.dials).toBe(101770 - 4 * WITH);
    expect(p.dials).toBe(124 * 785 + 10 * 125);
    const before = net.layers[0].dials.slice();
    for (let n = 0; n < 50; n++) {
      const which = Array.from({ length: 90 }, () => Math.floor(r() * 784));
      net.look(which, which.map(() => r()));
      for (const j of [0, 5, 77, 127]) expect(net.glow[0][j]).toBe(0);
      net.nudge(n % 10, 0.02);
    }
    for (const j of [0, 5, 77, 127]) {
      expect(net.layers[0].dials.subarray(j * 785, (j + 1) * 785).every((v) => v === 0)).toBe(true);
      for (let d = 0; d < 10; d++) expect(net.layers[1].dials[d * 129 + j]).toBe(0);
    }
    expect(net.layers[0].dials.some((v, i) => v !== before[i])).toBe(true);
  });
  it('any lamp is one that is still in, until none is left', () => {
    const net = new Net([784, 128, 10], 3);
    const p = new Pulled();
    for (let n = 0; n < 128; n++) expect(p.take(net, p.any(dice(n)))).toBe(true);
    expect([p.left, p.any()]).toEqual([0, -1]);
  });
});

describe('next letter', () => {
  const book = Book.of(text);
  it('asks twenty times, only for letters that no lesson ever showed', () => {
    let seen = 0;
    for (let n = 0; n < 200000; n += 7) seen = Math.max(seen, book.place(n) + WINDOW);
    for (let seed = 0; seed < 60; seed++) {
      const d = new Duel(book, dice(seed));
      expect(d.places.length).toBe(ROUNDS);
      expect(d.start).toBeGreaterThan(seen);
      expect(d.places.every((p, i) => !i || p - d.places[i - 1] >= 5)).toBe(true);
      expect(d.places[ROUNDS - 1]).toBeLessThan(book.length - 1);
      expect(book.letters[d.start]).not.toBe(26);
      expect(book.letters[d.start - 1]).toBe(26);
    }
  });
  it('counts both', () => {
    const d = new Duel(book, dice(1));
    while (!d.over) d.say(d.round % 2 ? d.answer : 99, d.round < 5 ? d.answer : 99);
    expect([d.you, d.it, d.round]).toEqual([10, 5, 20]);
  });
  it('a writer that is taught while one plays gets better from round to round', () => {
    const net = new Net([WINDOW * 27, 128, 27], 5, WINDOW);
    const right = () => {
      let n = 0;
      for (let k = 0; k < 400; k++) {
        const at = book.learned + WINDOW + 2 + k * 9;
        net.look(Array.from({ length: WINDOW }, (_, i) => i * 27 + book.letters[at + i]), Array(WINDOW).fill(1));
        if (net.says === book.letters[at + WINDOW]) n++;
      }
      return n / 4;
    };
    const first = right();
    for (let n = 0; n < 6000; n++) lesson('writer', net, n, { pictures: null, book });
    expect(first).toBeLessThan(15);
    expect(right()).toBeGreaterThan(24);
  });
});

describe('your own sign', () => {
  /** A drawing from strokes, by a hand that is never twice the same. */
  const drawing = (strokes: Spot[][], r: () => number, loose = 1) => {
    const pen = new Float32Array(INK * INK);
    const g = () => (r() + r() + r() - 1.5) * loose;
    const [turn, wide, high] = [g() * 0.12, 1 + g() * 0.12, 1 + g() * 0.12];
    for (const s of strokes) {
      const q = s.map(([x, y]) => [(x + g() * 0.05) * wide, (y + g() * 0.05) * high]).map(([x, y]) => [70 + 50 * (x * Math.cos(turn) - y * Math.sin(turn)), 70 + 50 * (x * Math.sin(turn) + y * Math.cos(turn))]);
      for (let k = 0; k + 1 < q.length; k++)
        for (let t = 0; t <= 40; t++) {
          const [x, y] = [0, 1].map((i) => q[k][i] + ((q[k + 1][i] - q[k][i]) * t) / 40);
          for (let j = Math.max(0, Math.floor(y - 8)); j < Math.min(INK, y + 8); j++) for (let i = Math.max(0, Math.floor(x - 8)); i < Math.min(INK, x + 8); i++) pen[j * INK + i] = Math.max(pen[j * INK + i], Math.min(1, Math.max(0, (7.6 - Math.hypot(i - x, j - y)) / 2.6)));
        }
    }
    return fit(pen, INK, INK);
  };
  const HEART: Spot[][] = [[[0, 0.75], [-0.6, 0.1], [-0.7, -0.4], [-0.35, -0.65], [0, -0.25], [0.35, -0.65], [0.7, -0.4], [0.6, 0.1], [0, 0.75]]];
  const STAR: Spot[][] = [[[-0.45, 0.75], [0, -0.8], [0.45, 0.75], [-0.75, -0.2], [0.75, -0.2], [-0.45, 0.75]]];
  /** Instead of the handwriting: strokes at random. */
  const crowd = (() => {
    const r = dice(5);
    const some = Array.from({ length: 400 }, () => drawing([Array.from({ length: 3 + Math.floor(r() * 4) }, () => [r() * 1.6 - 0.8, r() * 1.6 - 0.8] as Spot)], r));
    // side by side on a sheet of one row, as the handwriting lies
    const sheet = new Uint8Array(400 * 28 * 28 * 4);
    some.forEach((p, i) => p.forEach((v, k) => (sheet[(Math.floor(k / 28) * 400 * 28 + i * 28 + (k % 28)) * 4] = Math.round(v * 255))));
    const all = Pictures.cut(() => sheet, 400 * 28, 400, 400);
    return { lights: (i: number) => all.lights(i % 400) } as Pictures;
  })();
  const five = (shape: Spot[][], seed: number) => {
    const s = new Sign();
    const r = dice(seed);
    for (let k = 0; k < 7; k++) s.add(drawing(shape, r));
    return { s, r };
  };

  it('is tried on 100 pictures that it is never nudged with', () => {
    const nudged = new Set(Array.from({ length: 60000 }, (_, n) => other(n)));
    const asked = Array.from({ length: 100 }, (_, k) => tried(k));
    expect(new Set(asked).size).toBeGreaterThan(95);
    expect(asked.some((i) => nudged.has(i))).toBe(false);
    expect(Math.max(...nudged, ...asked)).toBeLessThan(LEARN + TEST + LETTERS);
  });
  it('takes five drawings, no more', () => expect(five(HEART, 1).s.drawings.length).toBe(FIVE));
  it('knows them after a few nudges, and then sees them in much that is something else', () => {
    for (const [shape, seed] of [[HEART, 2], [STAR, 3]] as const) {
      const { s, r } = five(shape, seed);
      expect(s.known()).toEqual([0, 0, 0, 0, 0]);
      for (let n = 0; n < 6; n++) s.yours();
      expect(s.known().every((v) => v > YES)).toBe(true);
      expect(s.light(s.drawings[0])).toBeGreaterThan(YES);
      const sixth = new Sign();
      sixth.add(drawing(shape, r));
      expect(s.light(sixth.drawings[0])).toBeGreaterThan(YES);
      expect(s.taken(crowd)).toBeGreaterThan(12);
    }
  });
  it('forgets them when it sees nothing but others, and learns both in turns', () => {
    for (const [shape, seed] of [[HEART, 4], [STAR, 5]] as const) {
      const { s } = five(shape, seed);
      for (let n = 0; n < 6; n++) s.yours();
      for (let n = 0; n < 80; n++) s.others(crowd);
      expect(s.known().filter((v) => v > YES).length).toBeLessThan(2);
      for (let t = 0; t < 8; t++) {
        for (let n = 0; n < 15; n++) s.others(crowd);
        for (let n = 0; n < 5; n++) s.yours();
      }
      expect(s.known().every((v) => v > 0.8)).toBe(true);
      expect(s.taken(crowd)).toBeLessThanOrEqual(FEW + 7); // random strokes are harder to tell from a sign than handwriting
    }
  });
});

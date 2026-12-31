import { describe, expect, it } from 'vitest';
import { dice, lamp, Net } from './net';
import { fit, lightsOf, Pictures } from './pictures';

const near = (a: number, b: number, by = 1e-5) => expect(Math.abs(a - b)).toBeLessThan(by);

describe('multiply, add', () => {
  it('one dial: light times dial', () => {
    const n = new Net([1, 1]);
    n.layers[0].dials.set([0.6, 0]);
    near(n.look([0], [0.8])[0], 0.48);
  });
  it('a lamp gathers what comes through its dials, and stays between dark and full', () => {
    const n = new Net([3, 1]);
    n.layers[0].dials.set([0.5, 0.25, -0.5, 0]);
    near(n.look([0, 1], [1, 1])[0], 0.75);
    near(n.look([0, 1, 2], [1, 1, 1])[0], 0.25);
    expect(n.look([2], [1])[0]).toBe(0);
    n.layers[0].dials.set([2, 0, 0, 0]);
    expect(n.look([0], [1])[0]).toBe(1);
    expect(n.sums[0][0]).toBe(2);
    expect([lamp(-3), lamp(0.3), lamp(7)]).toEqual([0, 0.3, 1]);
  });
  it('has as many dials as it says', () => {
    expect(new Net([784, 1]).count).toBe(785);
    expect(new Net([784, 10]).count).toBe(7850);
    expect(new Net([784, 128, 10]).count).toBe(101770);
  });
});

describe('nudge', () => {
  it('turns a dial by step x what was missing x its light, and leaves dials in the dark alone', () => {
    const n = new Net([3, 1]);
    n.layers[0].dials.set([0.2, 0.1, 0.7, 0]);
    n.look([0, 1], [1, 0.5]); // 0.25, should be 1: 0.75 short
    n.nudge([1], 0.1);
    const d = n.layers[0].dials;
    near(d[0], 0.2 + 0.1 * 0.75 * 1);
    near(d[1], 0.1 + 0.1 * 0.75 * 0.5);
    near(d[2], 0.7);
  });
  it('goes the way that makes it better, through two layers (compared with trying it out)', () => {
    const r = dice(5);
    const n = new Net([12, 7, 4], 9);
    for (const l of n.layers) for (let i = 0; i < l.dials.length; i++) l.dials[i] = l.dials[i] * 0.5 + 0.03 * r();
    const which = [0, 2, 3, 7, 11];
    const bright = which.map(() => 0.3 + r() * 0.7);
    const wish = [0.1, 0.9, 0.4, 0.6];
    const wrong = () => {
      n.look(which, bright);
      let e = 0;
      for (let j = 0; j < 4; j++) if (n.sums[1][j] > 0) e += (wish[j] - n.sums[1][j]) ** 2 / 2;
      return e;
    };
    // Only lamps strictly between dark and full: there the nudge has to be the exact slope.
    n.layers[1].dials[1 * 8 - 1] = 0.4;
    n.layers[1].dials[2 * 8 - 1] = 0.4;
    n.layers[1].dials[3 * 8 - 1] = 0.4;
    n.layers[1].dials[4 * 8 - 1] = 0.4;
    for (let j = 0; j < 7; j++) n.layers[0].dials[j * 13 + 12] = 0.3;
    wrong();
    expect([...n.sums[0], ...n.sums[1]].every((v) => v > 0.02 && v < 0.98)).toBe(true);
    const before = n.layers.map((l) => l.dials.slice());
    n.nudge(wish, 1);
    const turned = n.layers.map((l, k) => l.dials.map((v, i) => v - before[k][i]));
    n.layers.forEach((l, k) => l.dials.set(before[k]));
    let seen = 0;
    n.layers.forEach((l, k) => {
      for (let i = 0; i < l.dials.length; i++) {
        const v = l.dials[i];
        l.dials[i] = v + 2e-3;
        const up = wrong();
        l.dials[i] = v - 2e-3;
        const down = wrong();
        l.dials[i] = v;
        near(turned[k][i], (down - up) / (Math.fround(v + 2e-3) - Math.fround(v - 2e-3)), 2e-3);
        if (Math.abs(turned[k][i]) > 1e-3) seen++;
      }
    });
    expect(seen).toBeGreaterThan(30);
  });
  it('three dials and two pictures come out right by nudging alone', () => {
    const n = new Net([3, 1]);
    n.layers[0].dials.set([0.6, 0, 0, 0]);
    const own = () => (n.layers[0].dials[3] = 0); // three dials, no fourth
    let rounds = 0;
    for (; rounds < 100; rounds++) {
      const a = n.look([0, 1], [1, 1])[0];
      n.nudge([1], 0.15);
      own();
      const b = n.look([0, 1, 2], [1, 1, 1])[0];
      n.nudge([0], 0.15);
      own();
      if (a > 0.97 && b < 0.03) break;
    }
    expect(rounds).toBeLessThan(60);
    expect(n.layers[0].dials[2]).toBeLessThan(-0.8);
  });
});

describe('a drawing', () => {
  it('is put in the middle and made as large as the others', () => {
    const src = new Float32Array(140 * 140);
    for (let y = 10; y < 58; y++) for (let x = 100; x < 124; x++) src[y * 140 + x] = 1;
    const p = fit(src, 140, 140);
    const { which } = lightsOf(p);
    const ys = which.map((i) => Math.floor(i / 28));
    const xs = which.map((i) => i % 28);
    expect([Math.min(...ys), Math.max(...ys)]).toEqual([2, 25]);
    expect([Math.min(...xs), Math.max(...xs)]).toEqual([8, 19]);
  });
  it('of nothing is dark', () => expect(lightsOf(fit(new Float32Array(100), 10, 10)).which).toEqual([]));
});

describe('the handwriting', () => {
  // two rows of three pictures and one more, as they lie on the sheet: every point any shade there is, half of them dark
  const [across, count, width] = [3, 7, 3 * 28];
  const r = dice(11);
  const sheet = Uint8Array.from({ length: width * 3 * 28 * 4 }, () => (r() < 0.5 ? 0 : Math.floor(r() * 256)));
  const kept = Pictures.cut((y, high) => sheet.subarray(y * width * 4, (y + high) * width * 4), width, count, across);
  const shade = (i: number, k: number) => sheet[((Math.floor(i / across) * 28 + Math.floor(k / 28)) * width + (i % across) * 28 + (k % 28)) * 4];

  it('comes back light for light, as bright as it was', () => {
    let seen = 0;
    for (let i = 0; i < count; i++) {
      const on = Array.from({ length: 784 }, (_, k) => k).filter((k) => shade(i, k) >= 12);
      const { which, bright } = kept.lights(i);
      expect([...which]).toEqual(on);
      expect([...bright]).toEqual(on.map((k) => Math.fround(shade(i, k) / 255)));
      seen += on.length;
    }
    expect(seen).toBeGreaterThan(2000); // or nothing has been compared
    expect(kept.light.length).toBe(seen);
    expect(kept.count).toBe(count);
  });
  it('comes back as a whole picture too', () => {
    const p = kept.points(5);
    for (let k = 0; k < 784; k++) expect(p[k]).toBe(shade(5, k) >= 12 ? Math.fround(shade(5, k) / 255) : 0);
  });
});

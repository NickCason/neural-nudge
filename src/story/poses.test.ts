import { describe, expect, it } from 'vitest';
import { FIRST } from '../net/lesson';
import { Net } from '../net/net';
import { camera, project } from '../view/camera';
import { PLATE } from '../view/scene';
import { aimAt, dialsAt, newReader, newWriter, onSheet, PLATES, pose, share, shareOfWriter, stand, type Part } from './poses';
import { AT, CHAPTERS, DESK, DIALS, grids, PER_TILE, placeOf, plain, SHEETS, texelOf, tile } from './table';

describe('the number on the screen is the number of dials on the table', () => {
  it('in every chapter and on the way', () => {
    for (const n of [1, 3, 4, 700, 785, 786, 7850, 7851, 50000, 101770, 101771, 180000, 226725]) {
      let all = 0;
      for (let j = 0; j < PLATES; j++) all += share(j, n);
      for (let j = 0; j < DESK + 27; j++) all += shareOfWriter(j, n);
      expect(all).toBe(n);
    }
    for (let j = 0; j < 10; j++) expect(share(j, DIALS[AT.ten])).toBe(785);
    expect(share(10, DIALS[AT.ten])).toBe(0);
    DIALS.forEach((d, c) => expect(dialsAt(c)).toBe(d));
  });
  it('and the networks have exactly those', () => {
    expect(new Net([784, 1]).count).toBe(DIALS[AT.plate]);
    expect(new Net([784, 10]).count).toBe(DIALS[AT.ten]);
    expect(new Net([784, 128, 10]).count).toBe(DIALS[AT.deep]);
    expect(new Net([784, 128, 10]).count + new Net([216, DESK, 27]).count).toBe(DIALS[AT.writer]);
  });
  it('up to 175 billion, to the last dial', () => {
    for (const tall of [false, true]) {
      const { across, deep, extra } = plain(tall);
      expect((across * (deep + extra.rows) + extra.tiles) * PER_TILE + extra.dials).toBe(175_000_000_000);
      expect(extra.tiles).toBeLessThan(across);
      expect(extra.dials).toBeLessThan(PER_TILE);
      expect(across % 2).toBe(1);
      expect(deep % 2).toBe(1);
    }
  });
  it('every dial has a place of its own on the sheet, and the shader reads it there', () => {
    const b = newReader(false);
    const seen = new Set<number>();
    for (let j = 0; j < PLATES; j++) for (let i = 0; i < share(j, 101770); i++) seen.add(onSheet(j, i));
    expect(seen.size).toBe(101770);
    expect(Math.max(...seen)).toBeLessThan(b.size.w * b.size.h);
    for (const tall of [false, true])
      for (const [n, b] of [newReader(tall), newWriter(tall)].entries()) {
        const g = grids(tall).slice(n * 2, n * 2 + 2);
        const taken = new Set<number>();
        for (const [k, first] of [[0, 0], [1, g[0].n]])
          for (let j = 0; j < g[k].n; j++) {
            const p = b.plates.subarray((first + j) * PLATE, (first + j + 1) * PLATE);
            for (const i of [0, 100, g[k].dials - 1]) {
              const [u, v] = texelOf(g[k], j, i);
              expect([p[6] + (i % p[4]), p[7] + Math.floor(i / p[4])]).toEqual([u, v]);
              if (n === 0) expect(v * 448 + u).toBe(onSheet(first + j, i));
            }
            for (let i = 0; i < g[k].dials; i++) {
              const [u, v] = texelOf(g[k], j, i);
              expect(u < SHEETS[n].w && v < SHEETS[n].h).toBe(true);
              taken.add(v * SHEETS[n].w + u);
            }
          }
        expect(taken.size).toBe(DIALS[n ? AT.writer : AT.deep] - (n ? DIALS[AT.deep] : 0));
      }
  });
  it('nothing sticks out of its tile, and nothing lies on anything else', () => {
    for (const tall of [false, true]) {
      const t = tile(tall);
      const boxes: number[][] = [];
      for (const g of grids(tall))
        for (let j = 0; j < g.n; j++) {
          const [x, z] = placeOf(g, j);
          const [a, b] = [(g.across / 2 + 1.2) * g.unit, (g.down / 2 + 1.2) * g.unit];
          expect(x - a > t.x && x + a < t.x + t.w && z - b > t.z && z + b < t.z + t.d, `${tall} ${g.n} ${j}`).toBe(true);
          expect(z + g.lamp.z - g.lamp.r > t.z).toBe(true);
          boxes.push([x - a, x + a, z - b, z + b]);
        }
      for (let i = 0; i < boxes.length; i++)
        for (let j = 0; j < i; j++) {
          const [p, q] = [boxes[i], boxes[j]];
          if (p[0] < q[1] - 1e-6 && q[0] < p[1] - 1e-6 && p[2] < q[3] - 1e-6 && q[2] < p[3] - 1e-6) throw new Error(`${tall}: plates ${i} and ${j} overlap`);
        }
    }
  });
});

describe('every chapter fits every screen', () => {
  const screens: [string, number, number, Part][] = [['wide', 2560, 1080, [0.25, 0.04, 0.98, 0.92]], ['tablet', 1133, 744, [0.3, 0.04, 0.98, 0.9]], ['phone', 430, 740, [0.04, 0.24, 0.96, 0.84]]];
  for (const [name, w, h, part] of screens)
    it(name, () => {
      const all = DIALS.map((_, c) => pose(c, w, h, part));
      for (let c = 0; c < AT.writer; c++) {
        const [u, v] = project(camera(all[c].aim, w, h), [0, 0, 0]);
        expect(u > part[0] - 0.01 && u < part[2] + 0.01 && v > part[1] && v < part[3], `the first dial in chapter ${c}: ${u.toFixed(2)}, ${v.toFixed(2)}`).toBe(true);
      }
      // on the way through the first five it never leaves the picture
      const b = newReader(w < h);
      for (let s = 0; s <= AT.deep; s += 0.05) {
        stand(b, all, s, 101770);
        const [u, v] = project(camera(aimAt(all, s), w, h), [b.plates[FIRST * PLATE] - 13.5, 0, b.plates[FIRST * PLATE + 2] - 14]);
        expect(u > -0.02 && u < 1.02 && v > 0.02 && v < 1, `${s.toFixed(2)}: ${u.toFixed(2)}, ${v.toFixed(2)}`).toBe(true);
      }
      expect(all.length).toBe(CHAPTERS);
      expect(all[AT.plain].aim.dist).toBeGreaterThan(5e5);
    });
});

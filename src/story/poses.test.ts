import { describe, expect, it } from 'vitest';
import { camera, project } from '../view/camera';
import { PLATE } from '../view/scene';
import { CHAPTERS, DIALS, newBoard, onSheet, PLATES, pose, share, stand } from './poses';

describe('the number on the screen is the number of dials on the table', () => {
  it('in every chapter and on the way', () => {
    for (const n of [1, 3, 4, 700, 785, 786, 7850, 7851, 50000, 101770]) {
      let all = 0;
      for (let j = 0; j < PLATES; j++) all += share(j, n);
      expect(all).toBe(n);
    }
    for (let j = 0; j < 10; j++) expect(share(j, DIALS[3])).toBe(785);
    expect(share(10, DIALS[3])).toBe(0);
  });
  it('every dial has a place of its own on the sheet', () => {
    const seen = new Set<number>();
    const b = newBoard();
    for (let j = 0; j < PLATES; j++) for (let i = 0; i < share(j, 101770); i++) seen.add(onSheet(j, i));
    expect(seen.size).toBe(101770);
    expect(Math.max(...seen)).toBeLessThan(b.size.w * b.size.h);
    // and the shader reads it at the same place
    for (const j of [0, 3, 17, 127, 128, 137]) {
      const p = b.plates.subarray(j * PLATE, j * PLATE + PLATE);
      const i = 100;
      expect((p[7] + Math.floor(i / p[4])) * b.size.w + p[6] + (i % p[4])).toBe(onSheet(j, i));
    }
  });
});

describe('every chapter fits every screen', () => {
  for (const [name, w, h, part] of [['wide', 2560, 1080, [0.25, 0.04, 0.98, 0.92]], ['tablet', 1133, 744, [0.3, 0.04, 0.98, 0.9]], ['phone', 430, 740, [0.04, 0.24, 0.96, 0.84]]] as const)
    it(name, () => {
      for (let c = 0; c < CHAPTERS; c++) {
        const p = pose(c, w, h, [...part]);
        const cam = camera(p.aim, w, h);
        const [u, v] = project(cam, [0, 0, 0]);
        expect(p.aim.dist, `chapter ${c}`).toBeGreaterThan(1);
        expect(u > part[0] - 0.01 && u < part[2] + 0.01 && v > part[1] && v < part[3], `the first dial in chapter ${c}: ${u.toFixed(2)}, ${v.toFixed(2)}`).toBe(true);
      }
    });
  it('and on the way the first dial never leaves it', () => {
    const b = newBoard();
    const all = Array.from({ length: CHAPTERS }, (_, c) => pose(c, 430, 740, [0.04, 0.24, 0.96, 0.84]));
    for (let c = 0; c + 1 < CHAPTERS; c++)
      for (let t = 0; t <= 1; t += 0.05) {
        const { aim } = stand(b, all[c], all[c + 1], t, 101770);
        const [u, v] = project(camera(aim, 430, 740), [b.plates[3 * PLATE] - 13.5, 0, b.plates[3 * PLATE + 2] - 14]);
        expect(u > -0.02 && u < 1.02 && v > 0.1 && v < 1, `between ${c} and ${c + 1} at ${t.toFixed(2)}: ${u.toFixed(2)}, ${v.toFixed(2)}`).toBe(true);
      }
  });
});

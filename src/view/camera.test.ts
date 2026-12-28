import { describe, expect, it } from 'vitest';
import { between, camera, fitAll, onTable, project, type V3 } from './camera';

describe('the camera', () => {
  const box: V3[] = [[-1, 0, -1], [3, 0, -1], [3, 0, 2], [-1, 0, 2], [1, 2, -2]];
  it('steps back until everything fits, on any screen', () => {
    for (const [w, h] of [[2560, 1080], [1133, 744], [430, 775], [320, 568], [844, 390]])
      for (const part of [[0.3, 0.05, 0.98, 0.9], [0.05, 0.25, 0.95, 0.85]] as [number, number, number, number][]) {
        const c = camera(fitAll(box, part, { el: 42, az: 0, fov: 34 }, w, h), w, h);
        const at = box.map((p) => project(c, p));
        const [x0, x1] = [Math.min(...at.map((p) => p[0])), Math.max(...at.map((p) => p[0]))];
        const [y0, y1] = [Math.min(...at.map((p) => p[1])), Math.max(...at.map((p) => p[1]))];
        expect(x0).toBeGreaterThan(part[0] - 0.003);
        expect(x1).toBeLessThan(part[2] + 0.003);
        expect(y0).toBeGreaterThan(part[1] - 0.003);
        expect(y1).toBeLessThan(part[3] + 0.003);
        expect(Math.max((x1 - x0) / (part[2] - part[0]), (y1 - y0) / (part[3] - part[1]))).toBeGreaterThan(0.99);
      }
  });
  it('knows where on the table one points', () => {
    const c = camera({ at: [2, 0, 1], dist: 9, el: 50, az: 12, fov: 30, shift: [0.3, -0.2] }, 800, 600);
    for (const p of [[2, 0, 1], [3.5, 0, 0], [0, 0, 2.2]] as V3[]) {
      const [u, v] = project(c, p);
      const q = onTable(c, u, v)!;
      expect(Math.hypot(q[0] - p[0], q[1] - p[2])).toBeLessThan(1e-6);
    }
  });
  it('pulls back evenly', () => {
    const a = { at: [0, 0, 0] as V3, dist: 1, el: 40, az: 0, fov: 34, shift: [0, 0] as [number, number] };
    const b = { at: [100, 0, 50] as V3, dist: 10000, el: 40, az: 0, fov: 34, shift: [0, 0] as [number, number] };
    const m = between(a, b, 0.5);
    expect(m.dist).toBeCloseTo(100, 6);
    expect(m.at[0]).toBeCloseTo(100 * (99 / 9999), 6);
    expect(between(a, b, 0)).toEqual(a);
    expect(between(a, b, 1).at[0]).toBeCloseTo(100, 6);
  });
});

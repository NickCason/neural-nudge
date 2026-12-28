import { describe, expect, it } from 'vitest';
import { between, camera, cameraOf, eyeOf, fitAll, onTable, project, type V3 } from './camera';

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
  it('sees the same with somebody else\'s matrices', () => {
    const aim = { at: [2, 0, 1] as V3, dist: 9, el: 50, az: 12, fov: 30, shift: [0, 0] as [number, number] };
    const c = camera(aim, 800, 600);
    // the same table in a room in metres: 2 mm a unit, 0.8 m up, turned by 90 degrees
    const s = 0.002;
    const model = [0, 0, -s, 0, 0, s, 0, 0, s, 0, 0, 0, 0.5, 0.8, -1, 1];
    const put = (p: V3): V3 => [s * p[2] + 0.5, s * p[1] + 0.8, -s * p[0] - 1];
    const eye = put(eyeOf(aim));
    const dir = (v: V3): V3 => [v[2], v[1], -v[0]];
    const [x, y, z] = [dir(c.right), dir(c.up), dir([-c.forward[0], -c.forward[1], -c.forward[2]])];
    const e = [x, y, z].map((a) => -(a[0] * eye[0] + a[1] * eye[1] + a[2] * eye[2]));
    const view = [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, e[0], e[1], e[2], 1];
    const f = 1 / c.half;
    const g = cameraOf([f / c.wide, 0, 0, 0, 0, f, 0, 0, 0, 0, -1.001, -1, 0, 0, -0.02, 0], view, model);
    for (const p of [[2, 0, 1], [3.5, 0, 0], [0, 2, 2.2]] as V3[]) {
      const [a, b] = [project(c, p), project(g, p)];
      for (let i = 0; i < 3; i++) expect(b[i]).toBeCloseTo(a[i], 4);
      const w = g.cam[3] * p[0] + g.cam[7] * p[1] + g.cam[11] * p[2] + g.cam[15];
      expect(((g.cam[0] * p[0] + g.cam[4] * p[1] + g.cam[8] * p[2] + g.cam[12]) / w + 1) / 2).toBeCloseTo(a[0], 4);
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

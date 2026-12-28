/** Where one stands, and what one sees from there. x to the right, y up, z towards the visitor. */
export type V3 = [number, number, number];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a: V3): V3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** Looking at a point from a distance, from so high up, and turned so far. Angles in degrees; fov from top to bottom. */
export interface Aim {
  at: V3;
  dist: number;
  el: number;
  az: number;
  fov: number;
  /** The lens is moved, not the camera, when the subject belongs beside the middle: nothing gets skewed. -1 to 1, right and up. */
  shift: [number, number];
}
const rad = Math.PI / 180;
export const eyeOf = (a: Aim): V3 => {
  const [ce, se] = [Math.cos(a.el * rad), Math.sin(a.el * rad)];
  return [a.at[0] + a.dist * ce * Math.sin(a.az * rad), a.at[1] + a.dist * se, a.at[2] + a.dist * ce * Math.cos(a.az * rad)];
};
export interface Camera {
  cam: Float32Array;
  eye: V3;
  right: V3;
  up: V3;
  forward: V3;
  /** Half the height of the picture at a distance of 1, and its width over its height. */
  half: number;
  wide: number;
  shift: [number, number];
  /** How long one unit of the table is in the numbers of `cam`: 1, or less when it stands in somebody's room. */
  unit: number;
}
export function camera(a: Aim, w: number, h: number): Camera {
  const eye = eyeOf(a);
  const z = unit(sub(eye, a.at));
  const x = unit(cross([0, 1, 0], z));
  const y = cross(z, x);
  const half = Math.tan((a.fov * rad) / 2);
  const f = 1 / half;
  const n = a.dist * 0.02;
  const far = a.dist * 400;
  const A = (far + n) / (n - far);
  const B = (2 * far * n) / (n - far);
  const e: V3 = [-dot(x, eye), -dot(y, eye), -dot(z, eye)];
  const k = (f * h) / w;
  const [sx, sy] = a.shift;
  const col = (i: 0 | 1 | 2) => [x[i] * k - z[i] * sx, y[i] * f - z[i] * sy, z[i] * A, -z[i]];
  const cam = new Float32Array([...col(0), ...col(1), ...col(2), e[0] * k - e[2] * sx, e[1] * f - e[2] * sy, e[2] * A + B, -e[2]]);
  return { cam, eye, right: x, up: y, forward: [-z[0], -z[1], -z[2]], half, wide: w / h, shift: [sx, sy], unit: 1 };
}
/** Somebody else's camera, given by their matrices (column after column, as WebGL and three.js have them): `model` puts the table into their room. */
export function cameraOf(projection: ArrayLike<number>, view: ArrayLike<number>, model: ArrayLike<number>): Camera {
  const times = (a: ArrayLike<number>, b: ArrayLike<number>) => {
    const m = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) m[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
    return m;
  };
  const m = times(view, model);
  const row = (r: number): V3 => [m[r], m[4 + r], m[8 + r]];
  const [x, y, z] = [row(0), row(1), row(2)];
  const s2 = dot(x, x);
  const eye = [0, 1, 2].map((i) => -(x[i] * m[12] + y[i] * m[13] + z[i] * m[14]) / s2) as V3;
  const back = unit(z);
  return { cam: times(projection, m), eye, right: unit(x), up: unit(y), forward: [-back[0], -back[1], -back[2]], half: 1 / projection[5], wide: projection[5] / projection[0], shift: [-projection[8], -projection[9]], unit: Math.sqrt(s2) };
}
/** Where a point is in the picture: 0 to 1 from the left and from the top, and how far away it is. */
export function project(c: Camera, p: V3): [number, number, number] {
  const d = sub(p, c.eye);
  const far = dot(d, c.forward);
  return [0.5 + (dot(d, c.right) / (far * c.half * c.wide) + c.shift[0]) / 2, 0.5 - (dot(d, c.up) / (far * c.half) + c.shift[1]) / 2, far];
}
/** Where a place in the picture (0 to 1) lies on the table, or on a level above it. */
export function onTable(c: Camera, u: number, v: number, y = 0): [number, number] | null {
  const a = (u * 2 - 1 - c.shift[0]) * c.half * c.wide;
  const b = (1 - v * 2 - c.shift[1]) * c.half;
  const d: V3 = [c.forward[0] + c.right[0] * a + c.up[0] * b, c.forward[1] + c.right[1] * a + c.up[1] * b, c.forward[2] + c.right[2] * a + c.up[2] * b];
  const t = (y - c.eye[1]) / d[1];
  return t > 0 ? [c.eye[0] + d[0] * t, c.eye[2] + d[2] * t] : null;
}

/** Steps back, and to the side, until all the points fill the given part of the picture: left, top, right, bottom, 0 to 1. */
export function fitAll(points: V3[], part: [number, number, number, number], how: { el: number; az: number; fov: number }, w: number, h: number): Aim {
  const lo: V3 = [Infinity, Infinity, Infinity];
  const hi: V3 = [-Infinity, -Infinity, -Infinity];
  for (const p of points) for (let i = 0; i < 3; i++) [lo[i], hi[i]] = [Math.min(lo[i], p[i]), Math.max(hi[i], p[i])];
  const aim: Aim = { ...how, shift: [part[0] + part[2] - 1, 1 - part[1] - part[3]], at: [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2], dist: Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) * 2 + 1e-3 };
  for (let n = 0; n < 40; n++) {
    const c = camera(aim, w, h);
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const p of points) {
      const [x, y] = project(c, p);
      [x0, x1, y0, y1] = [Math.min(x0, x), Math.max(x1, x), Math.min(y0, y), Math.max(y1, y)];
    }
    const by = Math.max((x1 - x0) / (part[2] - part[0]), (y1 - y0) / (part[3] - part[1]));
    const dx = ((x0 + x1) / 2 - (part[0] + part[2]) / 2) * 2 * c.half * c.wide * aim.dist;
    const dy = -((y0 + y1) / 2 - (part[1] + part[3]) / 2) * 2 * c.half * aim.dist;
    aim.at = [aim.at[0] + c.right[0] * dx + c.up[0] * dy, aim.at[1] + c.right[1] * dx + c.up[1] * dy, aim.at[2] + c.right[2] * dx + c.up[2] * dy];
    aim.dist *= by ** 0.9;
    if (Math.abs(by - 1) < 1e-4 && Math.hypot(dx, dy) < aim.dist * 1e-4) break;
  }
  return aim;
}
/**
 * Halfway between two standpoints as the eye would have it: the distance changes by the same factor in every moment, and
 * whatever both pictures share grows or shrinks around one resting point.
 */
export function between(a: Aim, b: Aim, t: number): Aim {
  const dist = a.dist * (b.dist / a.dist) ** t;
  const k = Math.abs(b.dist / a.dist - 1) < 0.02 ? t : (dist - a.dist) / (b.dist - a.dist);
  const mix = (x: number, y: number, s: number) => x + (y - x) * s;
  return { at: [mix(a.at[0], b.at[0], k), mix(a.at[1], b.at[1], k), mix(a.at[2], b.at[2], k)], dist, el: mix(a.el, b.el, t), az: mix(a.az, b.az, t), fov: mix(a.fov, b.fov, t), shift: [mix(a.shift[0], b.shift[0], t), mix(a.shift[1], b.shift[1], t)] };
}

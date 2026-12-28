/** The plain on the card: what it needs to know, and one picture of it. The working out is in PLAIN_FS. */
import type { Grid } from '../story/table';
import type { Camera } from './camera';
import { drop, forget, FULL, program, texture, type Program, type Tex } from './gl';
import * as S from './shaders';

/** So many different pictures lie under the copies. */
export const VARIANTS = 12;
/** Rows of the show: the reader's picture, its 128 lamps, its ten; the writer's window, its 512 lamps, its 27. */
export const KINDS_OF_LIGHT = 6;

export interface PlainLook {
  /** Which copy the numbers of the camera are counted from: the one under the visitor. */
  origin: [number, number];
  /** How many copies there are to the left, right, front and back of the first one. */
  reach: [number, number];
  /** What is left over: full rows, copies in the last row, dials in the last copy; and whether it is there yet. */
  extra: [number, number, number, number];
  /** A copy whose picture stays, and which one that is. */
  pin: [number, number, number];
  time: number;
  /** Left edge, rear edge and size of the first copy. */
  tile: { x: number; z: number; w: number; d: number };
  /** 0 close by, 1 when it is seen as a whole: light falls on it in waves, and the lamps are drawn as bright as the eye would see them at night. */
  city: number;
}
/** The same shuffling as in the shader, so that both know which picture lies under which copy. */
export const stir = (a: number) => {
  a = Math.imul(a ^ (a >>> 16), 0x45d9f3b) >>> 0;
  a = Math.imul(a ^ (a >>> 16), 0x45d9f3b) >>> 0;
  return (a ^ (a >>> 16)) >>> 0;
};
/** Given once for every state of the networks. */
export interface PlainFacts {
  grids: Grid[];
  tile: { x: number; z: number; w: number; d: number };
  gains: [number, number];
  /** 785 x (VARIANTS x 6), 0 to 255. */
  show: Uint8Array;
}

/** The programs, in the order in which they are needed. */
const PARTS = ['ground', 'lights', 'bake', 'close'] as const;
type Part = (typeof PARTS)[number];

export class Plain {
  private p: Partial<Record<Part, Program>> = {};
  private show: Tex;
  private far: Tex | null = null;
  private facts: PlainFacts | null = null;
  private lists = { a: new Float32Array(16), b: new Float32Array(16), c: new Float32Array(16), d: new Float32Array(16), win: new Float32Array(VARIANTS * 8) };
  private mean = [0, 0, 0, 0];

  constructor(private gl: WebGL2RenderingContext) {
    this.show = texture(gl, 785, VARIANTS * KINDS_OF_LIGHT, { format: gl.R8, linear: false, target: false });
  }
  private need(part: Part): Program {
    return (this.p[part] ??= program(this.gl, FULL, { bake: S.BAKE_FS, ground: S.groundFs(false), lights: S.LIGHTS_FS, close: S.groundFs(true) }[part], `plain, ${part}`));
  }
  /** Has the card build the next program that is still missing. Says whether there was one. */
  prepare(): boolean {
    const next = PARTS.find((q) => !this.p[q]);
    if (next) this.need(next);
    return !!next;
  }
  private common(p: Program, dials: Tex, dialsB: Tex) {
    const { gl, lists } = this;
    const f = this.facts!;
    p.set({ uDials: dials, uDialsB: dialsB, uGains: f.gains, uTile: [f.tile.x, f.tile.z, f.tile.w, f.tile.d] });
    gl.uniform4fv(p.at('uA[0]'), lists.a);
    gl.uniform4fv(p.at('uB[0]'), lists.b);
    gl.uniform4fv(p.at('uC[0]'), lists.c);
    gl.uniform4fv(p.at('uD[0]'), lists.d);
    gl.uniform3f(p.at('uSplit'), this.split[0], this.split[1], this.split[2]);
  }
  private split = [0, 0, 0];
  /** Light falls like rain on a pond: seven rings run outward at any time, each from another place. The very first one starts at the first copy. */
  private rings = new Float32Array(28);
  private rain(time: number) {
    for (let i = 0; i < 7; i++) {
      const n = time * 0.075 + i / 7;
      const f = n % 1;
      const id = stir((Math.imul(i, 7919) + Math.imul(Math.floor(n), 104729)) >>> 0);
      const first = i === 0 && n < 8;
      this.rings.set([first ? 0 : ((id & 1023) / 1023) * 1.7 - 0.85, first ? 0 : (((id >>> 10) & 1023) / 1023) * 1.7 - 0.85, f * 1.25, (1 - f) ** 2], i * 4);
    }
  }
  /** Tells it what the copies are copies of, and makes the small picture of one tile. */
  learn(f: PlainFacts, dials: Tex, dialsB: Tex, none: WebGLVertexArrayObject) {
    const { gl, lists } = this;
    this.facts = f;
    f.grids.forEach((g, i) => {
      lists.a.set([g.x, g.z, g.dx, g.dz], i * 4);
      lists.b.set([g.row, g.n, g.across, g.down], i * 4);
      lists.c.set([g.unit, g.dials, g.sheet.row, g.sheet.y], i * 4);
      lists.d.set([g.lamp.y, g.lamp.z, g.lamp.r, i === 1 ? 0 : i === 3 ? 10 : -1], i * 4);
    });
    const [r0, r1, w0, w1] = f.grids;
    const between = (front: Grid, last: Grid) => {
      const rows = Math.ceil(front.n / front.row) - 1;
      const rear = front.z + rows * front.dz - (front.down / 2 + 1.2) * front.unit;
      const lines = Math.ceil(last.n / last.row) - 1;
      return (rear + last.z + lines * last.dz + (last.down / 2 + 1.2) * last.unit) / 2;
    };
    this.split = [(r0.x + (r0.row - 1) * r0.dx + w0.x) / 2, between(r0, r1), between(w0, w1)];
    const at = (kind: number, v: number, i: number) => f.show[(kind * VARIANTS + v) * 785 + i] / 255;
    let picture = 0;
    let light = 0;
    const warm = (g: number) => g * 0.42 + g * g * 0.34 + g ** 4 * 1.05;
    for (let v = 0; v < VARIANTS; v++) {
      for (let i = 0; i < 784; i++) picture += at(0, v, i) / 784 / VARIANTS;
      f.grids.forEach((g, k) => {
        const kind = [1, 2, 4, 5][k];
        let best = 0;
        for (let j = 0; j < g.n; j++) {
          light += (warm(at(kind, v, j)) * Math.PI * g.lamp.r ** 2) / VARIANTS;
          if (at(kind, v, j) > at(kind, v, best)) best = j;
        }
        if (k % 2) lists.win.set([g.x + (best % g.row) * g.dx, g.z + Math.floor(best / g.row) * g.dz + g.lamp.z, at(kind, v, best), 0], ((k >> 1) * VARIANTS + v) * 4);
      });
    }
    this.mean = [picture, light / (f.tile.w * f.tile.d), 0, 0];
    gl.bindTexture(gl.TEXTURE_2D, this.show.t);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 785, VARIANTS * KINDS_OF_LIGHT, gl.RED, gl.UNSIGNED_BYTE, f.show);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);

    if (!this.far || this.far.w !== f.tile.w || this.far.h !== f.tile.d) {
      if (this.far) gl.deleteTexture(this.far.t);
      this.far = texture(gl, f.tile.w, f.tile.d, { mips: true, wrap: gl.REPEAT });
      const sharp = gl.getExtension('EXT_texture_filter_anisotropic');
      if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    }
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.far.fbo!);
    gl.viewport(0, 0, this.far.w, this.far.h);
    const bake = this.need('bake');
    bake.use();
    this.common(bake, dials, dialsB);
    gl.bindVertexArray(none);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindTexture(gl.TEXTURE_2D, this.far.t);
    gl.generateMipmap(gl.TEXTURE_2D);
  }
  get ready() {
    return !!this.facts;
  }
  dispose() {
    drop(this.gl, this.show, this.far);
    forget(this.gl, Object.values(this.p));
    this.p = {};
    this.facts = null;
  }
  draw(v: PlainLook, c: Camera, size: [number, number], signs: Tex, dials: Tex, dialsB: Tex) {
    const { gl } = this;
    this.rain(v.time);
    const go = (p: Program) => {
      p.use();
      this.common(p, dials, dialsB);
      p.set({ uSize: size, uEye: c.eye, uRight: c.right, uUp: c.up, uFwd: c.forward, uLens: [c.half * c.wide, c.half, c.shift[0], c.shift[1]], uReach: v.reach, uTime: v.time, uPass: 1.2, uCity: v.city, uShow: this.show, uFar: this.far!, uSigns: signs, uMean: this.mean });
      gl.uniform2i(p.at('uOrigin'), v.origin[0], v.origin[1]);
      gl.uniform4i(p.at('uExtra'), ...v.extra);
      gl.uniform3i(p.at('uPin'), ...v.pin);
      gl.uniform4fv(p.at('uWin[0]'), this.lists.win);
      gl.uniform4fv(p.at('uRing[0]'), this.rings);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    // from higher up no dial is large enough to be looked into
    go(this.need((c.eye[1] * 2 * c.half) / size[1] < 0.075 ? 'close' : 'ground'));
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
    go(this.need('lights'));
    gl.disable(gl.BLEND);
  }
}

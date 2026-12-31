/**
 * Draws networks that lie on a table of black glass. Knows nothing about learning: it is told what every dial and every
 * lamp is, and where. One unit is one dial of the first network.
 */
import type { Camera } from './camera';
import { buildGently, builtAll, context, drop, forget, FULL, keep, KINDS, plain, program, texture, type Program, type Tex, type Tidy, type Turn } from './gl';
import { Plain, type PlainFacts, type PlainLook } from './plain';
import { Pulse } from './pulse';
import * as S from './shaders';

/** Numbers of a plate: middle x, y, z, size of a cell; cells across, down, where its dials begin on the sheet (x, y); how far it leans, how lit it is, which row of lights lies under it, how many of its dials are there. */
export const PLATE = 12;
/** Numbers of a lamp: middle x, y, z, radius; how bright, which sign it bears (-1 for none), how much of its ring is there, how bright it should be. */
export const LAMP = 8;
/** Ten digits, 26 letters and the space have a sign on the lamps; after them comes one that the visitor has drawn. */
export const OWN = 37;

/** One network on the table. Whoever owns it writes into the lists and says when the sheets have changed. */
export class Board {
  readonly plates: Float32Array;
  readonly lamps: Float32Array;
  /** Which lamp gathers the light of which plate. */
  readonly lampOf: Uint8Array | Uint16Array;
  /** How much brighter each of those lamps should have been: this travels back down the beams. */
  readonly gap: Float32Array;
  /** Two numbers for every dial: its value, and how much it has just been turned (0 to 1). */
  readonly sheet: Float32Array;
  /** Lights under the plates, row after row. */
  readonly lights: Float32Array;
  /** A dial of this value is fully turned. */
  gain = 1;
  pass = 1.2;
  threads = 0.5;
  /** The wish on its way back: how far it has come (0 to 1), and how strong it is. */
  back: [number, number] = [0, 0];
  /** Lamps feed lamps here: the last ones speak first, and those before them only when they have been told. */
  inTurn = false;
  /** How brightly all of it is seen, and how much of it is still there. */
  lit = 1;
  veil = 1;
  changed = { sheet: true, lights: true };

  constructor(
    readonly n: number,
    readonly m: number,
    /** Plates of the same size, one group after the other: how many, and their cells across and down. */
    readonly groups: { count: number; across: number; down: number }[],
    readonly size: { w: number; h: number; lights: number; rows: number },
  ) {
    this.plates = new Float32Array(n * PLATE);
    this.lamps = new Float32Array(m * LAMP);
    this.lampOf = new Uint16Array(n);
    this.gap = new Float32Array(n);
    this.sheet = new Float32Array(size.w * size.h * 2);
    this.lights = new Float32Array(size.lights * size.rows);
    let i = 0;
    for (const g of groups) for (let k = 0; k < g.count; k++, i++) this.plates.set([0, 0, 0, 1, g.across, g.down, 0, 0, 0, 1, 0, 0], i * PLATE);
    for (let j = 0; j < m; j++) this.lamps[j * LAMP + 5] = -1;
  }
}

export interface Look {
  /** In CSS pixels; and how many of the screen's own go into one. */
  w: number;
  h: number;
  dpr: number;
  camera: Camera;
  boards: Board[];
  /** The pad one writes on: middle x, z, half its size; and how visible it is. */
  pad: [number, number, number];
  padOn: number;
  /** Up to ten lamps that light the table: x, y, z, how bright. */
  shine: [number, number, number, number][];
  /** All the copies, once one stands far enough back. */
  plain?: PlainLook;
  /** How much of the lamps the bare table mirrors. */
  mirror: number;
  bloom: number;
  expose: number;
  /** As a guest: only this piece of the table is there (left, rear, right, front), and everything is so much brighter or darker. */
  slab?: [number, number, number, number];
}

const INK = 140;
interface Held {
  plateVao: WebGLVertexArrayObject;
  plateBuf: WebGLBuffer;
  lampVao: WebGLVertexArrayObject;
  lampBuf: WebGLBuffer;
  dials: Tex;
  lights: Tex;
  /** For every row of lights: the numbers of those that are on, and how many that are. */
  which: Tex;
  on: number[];
  list: Float32Array;
  plates: Tex;
  lampAt: Tex;
  at: Float32Array;
}

export class Scene {
  readonly gl: WebGL2RenderingContext;
  private p: Record<string, Program> = {};
  private none: WebGLVertexArrayObject;
  private held = new Map<Board, Held>();
  private pic: Tex | null = null;
  private inkTex: Tex;
  private signTex: Tex;
  private msaa: { fbo: WebGLFramebuffer; rb: WebGLRenderbuffer } | null = null;
  private size = '';
  private n = 0;
  private pulse: Pulse;

  /** On a canvas of its own (`first`: which kind of card to ask for first), or as a guest, with somebody else's context. */
  constructor(on: HTMLCanvasElement | WebGL2RenderingContext, first = 0, turn?: Turn, tidy?: Tidy) {
    const guest = 'canvas' in on;
    let gl: WebGL2RenderingContext | null = 'canvas' in on ? on : null;
    if (!('canvas' in on)) for (let i = 0; i < KINDS.length && !gl; i++) gl = context(on, KINDS[(first + i) % KINDS.length]);
    if (!gl) throw new Error('no WebGL2');
    this.gl = gl;
    if (guest) gl.getExtension('EXT_color_buffer_float') ?? gl.getExtension('EXT_color_buffer_half_float');
    // (a host who tidies up has the making of this scene in his own hands: embed/table.ts, set)
    const back = guest && !tidy ? keep(gl) : () => {};
    if (guest) plain(gl);
    const todo: (() => Program)[] = [];
    const make = (n: string, v: string, f: string) => {
      const go = () => (this.p[n] = program(gl, v, f, n));
      if (guest) todo.push(go);
      else go();
    };
    make('table', S.TABLE_VS, S.TABLE_FS);
    make('plate', S.PLATE_VS, S.PLATE_FS);
    make('thread', S.THREAD_VS, S.THREAD_FS);
    make('stem', S.STEM_VS, S.STEM_FS);
    make('lamp', S.LAMP_VS, S.LAMP_FS);
    if (!guest) make('film', FULL, S.FILM); // a guest leaves the photograph to the host
    this.none = gl.createVertexArray()!;
    this.inkTex = texture(gl, INK, INK, { format: gl.R8, target: false });
    this.signTex = this.signs();
    this.pulse = new Pulse(gl);
    back();
    this.build = () => (guest ? buildGently(gl, todo, turn, tidy) : builtAll(Object.values(this.p)));
  }
  private build: () => Promise<void>;
  private building: Promise<void> | null = null;
  /** What stands on the lamps: ten digits, then the letters, then a sign for the space between words. */
  private signs(): Tex {
    const { gl } = this;
    const [W, H] = [1280, 512];
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const x = c.getContext('2d', { willReadFrequently: true })!;
    x.fillStyle = '#fff';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.font = '600 112px "Recursive Variable", "Recursive", system-ui, sans-serif';
    for (let i = 0; i < 36; i++) x.fillText('0123456789abcdefghijklmnopqrstuvwxyz'[i], (i % 10) * 128 + 64, Math.floor(i / 10) * 128 + (i < 10 ? 70 : 62));
    x.fillRect(6 * 128 + 30, 3 * 128 + 84, 68, 9);
    x.fillRect(6 * 128 + 30, 3 * 128 + 66, 9, 24);
    x.fillRect(6 * 128 + 89, 3 * 128 + 66, 9, 24);
    const t = texture(gl, W, H, { format: gl.RGBA8, mips: true, target: false });
    gl.bindTexture(gl.TEXTURE_2D, t.t);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(x.getImageData(0, 0, W, H).data.buffer));
    gl.generateMipmap(gl.TEXTURE_2D);
    return t;
  }
  /** A sign of the visitor's own, 128 x 128, white on black. */
  badge(sign: HTMLCanvasElement) {
    const { gl } = this;
    const { data } = sign.getContext('2d')!.getImageData(0, 0, 128, 128);
    gl.bindTexture(gl.TEXTURE_2D, this.signTex.t);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, (OWN % 10) * 128, Math.floor(OWN / 10) * 128, 128, 128, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(data.buffer));
    gl.generateMipmap(gl.TEXTURE_2D);
  }
  /** What is written on the pad, 140 x 140, 0 to 255. */
  ink(v: Uint8Array) {
    const { gl } = this;
    gl.bindTexture(gl.TEXTURE_2D, this.inkTex.t);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, INK, INK, gl.RED, gl.UNSIGNED_BYTE, v);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  }

  /** The card's side of a board. */
  private hold(b: Board): Held {
    const old = this.held.get(b);
    if (old) return old;
    const { gl } = this;
    const instanced = (parts: number, bytes: number) => {
      const vao = gl.createVertexArray()!;
      const buf = gl.createBuffer()!;
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, bytes, gl.DYNAMIC_DRAW);
      for (let i = 0; i < parts; i++) {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, 4, gl.FLOAT, false, parts * 16, i * 16);
        gl.vertexAttribDivisor(i, 1);
      }
      return [vao, buf] as const;
    };
    const [plateVao, plateBuf] = instanced(3, b.plates.byteLength);
    const [lampVao, lampBuf] = instanced(2, b.lamps.byteLength);
    gl.bindVertexArray(this.none);
    const data = (w: number, h: number, format: number) => texture(gl, w, h, { format, linear: false, target: false });
    const held: Held = {
      plateVao, plateBuf, lampVao, lampBuf,
      dials: data(b.size.w, b.size.h, gl.RG32F),
      lights: data(b.size.lights, b.size.rows, gl.R32F),
      which: data(b.size.lights, b.size.rows, gl.R32F),
      on: Array(b.size.rows).fill(0),
      list: new Float32Array(b.size.lights * b.size.rows),
      plates: data(3, b.n, gl.RGBA32F),
      lampAt: data(2, b.n, gl.RGBA32F),
      at: new Float32Array(b.n * 8),
    };
    b.changed.sheet = b.changed.lights = true;
    this.held.set(b, held);
    return held;
  }
  private send(b: Board, t: Held) {
    const { gl } = this;
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    if (b.changed.sheet) {
      gl.bindTexture(gl.TEXTURE_2D, t.dials.t);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, b.size.w, b.size.h, gl.RG, gl.FLOAT, b.sheet);
    }
    if (b.changed.lights) {
      gl.bindTexture(gl.TEXTURE_2D, t.lights.t);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, b.size.lights, b.size.rows, gl.RED, gl.FLOAT, b.lights);
      for (let r = 0, w = b.size.lights; r < b.size.rows; r++) {
        let n = 0;
        for (let i = 0; i < w; i++) if (b.lights[r * w + i] > 0.03) t.list[r * w + n++] = i;
        t.on[r] = n;
      }
      gl.bindTexture(gl.TEXTURE_2D, t.which.t);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, b.size.lights, b.size.rows, gl.RED, gl.FLOAT, t.list);
    }
    b.changed.sheet = b.changed.lights = false;
    for (let i = 0; i < b.n; i++) {
      const l = b.lampOf[i] * LAMP;
      for (let k = 0; k < 4; k++) t.at[i * 8 + k] = b.lamps[l + k];
      t.at[i * 8 + 4] = b.lamps[l + 4];
      t.at[i * 8 + 5] = b.gap[i];
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, t.plateBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, b.plates);
    gl.bindBuffer(gl.ARRAY_BUFFER, t.lampBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, b.lamps);
    gl.bindTexture(gl.TEXTURE_2D, t.plates.t);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 3, b.n, gl.RGBA, gl.FLOAT, b.plates);
    gl.bindTexture(gl.TEXTURE_2D, t.lampAt.t);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 2, b.n, gl.RGBA, gl.FLOAT, t.at);
  }

  private resize(v: Look) {
    const { gl } = this;
    const W = Math.round(v.w * v.dpr);
    const H = Math.round(v.h * v.dpr);
    if (this.size === `${W}x${H}`) return;
    this.size = `${W}x${H}`;
    const c = gl.canvas as HTMLCanvasElement;
    c.width = W;
    c.height = H;
    drop(gl, this.pic);
    if (this.msaa) {
      gl.deleteFramebuffer(this.msaa.fbo);
      gl.deleteRenderbuffer(this.msaa.rb);
    }
    this.pic = texture(gl, W, H, { mips: true });
    const rb = gl.createRenderbuffer()!;
    gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
    const can = (gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES) as Int32Array | null) ?? [];
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, Math.max(0, ...[...can].filter((n) => n <= 4)), gl.RGBA16F, W, H);
    const fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rb);
    this.msaa = { fbo, rb };
  }

  draw(v: Look, time = 0) {
    const { gl, p } = this;
    if (gl.isContextLost()) return;
    this.resize(v);
    const pic = this.pic!;
    const [W, H] = [pic.w, pic.h];
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.msaa!.fbo);
    gl.viewport(0, 0, W, H);
    gl.disable(gl.DEPTH_TEST);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    this.paint(v, W, H, time);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.msaa!.fbo);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, pic.fbo!);
    gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindTexture(gl.TEXTURE_2D, pic.t);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, W, H);
    p.film.use();
    p.film.set({ uPic: pic, uPx: [1 / W, 1 / H], uSeed: (this.n++ % 97) / 97, uBloom: v.bloom, uExpose: v.expose });
    gl.bindVertexArray(this.none);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /** Everything that lies on the table, in linear light, into whatever is bound. Reads depth if the host has it switched on, and writes none. */
  paint(v: Look, W: number, H: number, time = 0) {
    const { gl, p } = this;
    const c = v.camera;
    const boards = v.boards.map((b) => ({ b, t: this.hold(b) }));
    for (const { b, t } of boards) this.send(b, t);

    const all = { uEye: c.eye, uSize: [W, H], uTime: time, uRight: c.right, uUp: c.up, uFocal: c.unit / c.half, uSigns: this.signTex, uInk: this.inkTex };
    const use = (n: string, more: Record<string, number | number[] | Tex> = {}) => {
      p[n].use();
      gl.uniformMatrix4fv(p[n].at('uCam'), false, c.cam);
      p[n].set({ ...all, ...more });
    };
    const four = (vao: WebGLVertexArrayObject, n: number) => {
      gl.bindVertexArray(vao);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
    };

    // a host may have left these on
    for (const what of [gl.BLEND, gl.CULL_FACE, gl.STENCIL_TEST, gl.POLYGON_OFFSET_FILL, gl.SAMPLE_ALPHA_TO_COVERAGE]) gl.disable(what);
    gl.colorMask(true, true, true, true);
    gl.depthMask(false);
    if (v.plain && this.plain?.ready) {
      const [p0, p1] = this.kept.map((b) => this.hold(b).dials);
      gl.bindVertexArray(this.none);
      this.plain.draw(v.plain, c, [W, H], this.signTex, p0, p1);
    } else {
      // the table reaches as far as one can see
      const far = Math.hypot(c.eye[0] - 0, c.eye[1], c.eye[2]) * 6;
      use('table', { uTable: v.slab ?? [c.eye[0] - far, c.eye[2] - far, c.eye[0] + far, c.eye[2] + c.eye[1]], uPad: [...v.pad, 0], uPadOn: v.padOn, uFade: [v.slab ? 0 : 0.28 / c.eye[1], 0] });
      const g = new Float32Array(40);
      v.shine.slice(0, 10).forEach((l, i) => g.set(l, i * 4));
      gl.uniform4fv(p.table.at('uGlowAt[0]'), g);
      gl.bindVertexArray(this.none);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.enable(gl.BLEND);
    // what the black glass mirrors
    if (v.mirror > 0 && c.eye[1] > 0) {
      gl.blendFunc(gl.ONE, gl.ONE);
      for (const { b, t } of boards) {
        use('lamp', { uMirror: v.mirror, uGlass: v.slab ?? [0, 0, 0, 0], uLit: b.lit, uVeil: b.veil });
        four(t.lampVao, b.m);
      }
    }
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
    for (const { b, t } of boards) {
      // One group of plates after the other, the farthest last: those lean, and hide the rods behind them.
      let from = 0;
      b.groups.forEach((g, i) => {
        const only = [from, from + g.count];
        if (i) {
          use('stem', { uThick: 2 * v.dpr, uOnly: [from, b.m], uLit: b.lit, uVeil: b.veil });
          four(t.lampVao, b.m);
        }
        use('plate', { uDials: t.dials, uLights: t.lights, uLampAt: t.lampAt, uGain: b.gain, uPass: b.pass, uOnly: only, uLit: b.lit, uVeil: b.veil });
        four(t.plateVao, b.n);
        from += g.count;
      });
    }
    // light on its way
    gl.blendFunc(gl.ONE, gl.ONE);
    for (const { b, t } of boards) {
      if (b.threads <= 0) continue;
      let from = 0;
      for (const [i, q] of b.groups.entries()) {
        const told = b.inTurn ? Math.max(0, Math.min(1, 2 * b.back[0] - (i ? 0 : 1))) : b.back[0];
        const cells = t.on[b.plates[from * PLATE + 10]];
        use('thread', { uDials: t.dials, uLights: t.lights, uWhich: t.which, uPlates: t.plates, uLampAt: t.lampAt, uGain: b.gain, uCells: cells, uGridN: [q.across, q.down], uThick: 1.5 * v.dpr, uBase: from, uPass: b.veil * b.lit * b.threads * Math.min(1, 260 / (q.across * q.down)), uBack: [told, told > 0 && told < 1 ? b.back[1] : 0] });
        if (cells) four(this.none, cells * q.count);
        from += q.count;
      }
    }
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
    for (const { b, t } of boards) {
      use('lamp', { uMirror: 0, uLit: b.lit, uVeil: b.veil });
      four(t.lampVao, b.m);
    }
    gl.disable(gl.BLEND);
    gl.depthMask(true);
  }
  private plain: Plain | null = null;
  private kept: Board[] = [];
  /** Lets the card build the next program of the plain while the visitor is still busy with something else: later they would hold up the flight. */
  warm() {
    this.plain ??= new Plain(this.gl);
    return this.plain.prepare();
  }
  /** Before one can see the plain: what it is a plain of. The boards are the reader and the writer. */
  learn(f: PlainFacts, boards: Board[]) {
    this.plain ??= new Plain(this.gl);
    this.kept = boards;
    const [a, b] = boards.map((q) => {
      const t = this.hold(q);
      this.send(q, t);
      return t.dials;
    });
    this.plain.learn(f, a, b, this.none);
  }
  /** Resolves when the card has built all programs. Before that the first picture would hold everybody up. */
  get built(): Promise<void> {
    return (this.building ??= this.build());
  }
  /** What it holds on the card, in bytes. */
  get holds() {
    let n = this.inkTex.bytes + this.signTex.bytes + (this.pic?.bytes ?? 0);
    for (const t of this.held.values()) n += t.dials.bytes + t.lights.bytes + t.which.bytes + t.plates.bytes + t.lampAt.bytes;
    return n;
  }
  /** Gives everything back to the card. */
  dispose() {
    const { gl } = this;
    for (const t of this.held.values()) {
      drop(gl, t.dials, t.lights, t.which, t.plates, t.lampAt);
      gl.deleteVertexArray(t.plateVao);
      gl.deleteVertexArray(t.lampVao);
      gl.deleteBuffer(t.plateBuf);
      gl.deleteBuffer(t.lampBuf);
    }
    this.held.clear();
    drop(gl, this.pic, this.inkTex, this.signTex);
    if (this.msaa) {
      gl.deleteFramebuffer(this.msaa.fbo);
      gl.deleteRenderbuffer(this.msaa.rb);
    }
    this.pic = this.msaa = null;
    gl.deleteVertexArray(this.none);
    forget(gl, Object.values(this.p));
    this.p = {};
    this.plain?.dispose();
    this.plain = null;
    this.pulse.dispose();
    this.size = '';
  }
  /** A dot is still on its way back from the card. */
  get waiting() {
    return this.pulse.waiting;
  }
  alive(now: number) {
    return !this.gl.isContextLost() && this.pulse.beats(now);
  }
}

/** The few things WebGL needs said over and over. */
export const KINDS: WebGLPowerPreference[] = ['high-performance', 'default', 'low-power'];

export function context(canvas: HTMLCanvasElement, kind: WebGLPowerPreference): WebGL2RenderingContext | null {
  const gl = canvas.getContext('webgl2', {
    alpha: false, antialias: false, depth: false, stencil: false, powerPreference: kind,
    // The room is drawn only when something moves, so the last picture has to stay (Safari shows black otherwise).
    preserveDrawingBuffer: true,
  });
  if (!gl || gl.isContextLost()) return null;
  if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) return null;
  return gl;
}

export interface Program {
  use(): void;
  /** Sets uniforms by name; numbers are floats, arrays are vectors, {tex, unit} are textures. */
  set(values: Record<string, number | number[] | Tex>): void;
  /** Where a uniform is, for the few that are set by hand. */
  at(name: string): WebGLUniformLocation | null;
  /** The card has finished building it; asking does not make anybody wait. Always true where a browser cannot tell. */
  readonly built: boolean;
  /** Asks the card about it once and for all; nothing is bound. */
  settle(): void;
  p: WebGLProgram;
}
export interface Tex {
  t: WebGLTexture;
  w: number;
  h: number;
  fbo?: WebGLFramebuffer;
  /** What it takes on the card, in bytes. */
  bytes: number;
}

export function program(gl: WebGL2RenderingContext, vs: string, fs: string, name: string): Program {
  const p = gl.createProgram()!;
  const parts = [
    [gl.VERTEX_SHADER, vs],
    [gl.FRAGMENT_SHADER, fs],
  ] as const;
  for (const [type, src] of parts) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, '#version 300 es\nprecision highp float;\nprecision highp int;\nprecision highp sampler2D;\n' + src);
    gl.compileShader(s);
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  let where: Map<string, { loc: WebGLUniformLocation; type: number }> | null = null;
  let units: Map<string, number> | null = null;
  const learn = () => {
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) {
      const log = (gl.getAttachedShaders(p) ?? []).map((s) => gl.getShaderInfoLog(s)).join('\n');
      throw new Error(`${name}: ${gl.getProgramInfoLog(p)}\n${log}`);
    }
    where = new Map();
    units = new Map();
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) as number;
    for (let i = 0; i < n; i++) {
      const u = gl.getActiveUniform(p, i)!;
      where.set(u.name, { loc: gl.getUniformLocation(p, u.name)!, type: u.type });
      if (u.type === gl.SAMPLER_2D) units.set(u.name, units.size);
    }
  };
  const slow = gl.getExtension('KHR_parallel_shader_compile');
  return {
    p,
    get built() {
      return !slow || gl.isContextLost() || !!gl.getProgramParameter(p, slow.COMPLETION_STATUS_KHR);
    },
    at: (name) => where?.get(name)?.loc ?? null,
    settle() {
      if (!where) learn();
    },
    use() {
      if (!where) learn();
      gl.useProgram(p);
    },
    set(values) {
      for (const [k, v] of Object.entries(values)) {
        const u = where!.get(k);
        if (!u) continue;
        if (typeof v === 'number') {
          if (u.type === gl.INT) gl.uniform1i(u.loc, v);
          else gl.uniform1f(u.loc, v);
        } else if (Array.isArray(v)) {
          if (v.length === 2) gl.uniform2fv(u.loc, v);
          else if (v.length === 3) gl.uniform3fv(u.loc, v);
          else gl.uniform4fv(u.loc, v);
        } else {
          const unit = units!.get(k)!;
          gl.activeTexture(gl.TEXTURE0 + unit);
          gl.bindTexture(gl.TEXTURE_2D, v.t);
          gl.uniform1i(u.loc, unit);
        }
      }
    },
  };
}

/** Waits until all of them are built, without holding anybody up: whoever asks a program too early stands still until it is there. */
export async function builtAll(list: Program[], longest = 20_000): Promise<void> {
  const until = performance.now() + longest;
  while (list.some((p) => !p.built) && performance.now() < until) await new Promise((r) => setTimeout(r, 25));
}
/** Gives programs back to the card. */
export function forget(gl: WebGL2RenderingContext, list: Program[]) {
  for (const { p } of list) {
    for (const s of gl.getAttachedShaders(p) ?? []) gl.deleteShader(s);
    gl.deleteProgram(p);
  }
}

/** Resolves when the host can spare a moment. */
export type Turn = (() => Promise<unknown>) & {
  /**
   * A host with a queue of its own takes all programs at once: it calls each when nobody moves, lets the card work, and asks
   * for the outcome later (`settle`, once it is `built`, or after a while where a browser cannot tell). It resolves when all are done.
   */
  build?: (todo: (() => Program)[]) => Promise<unknown>;
};
export const pause = (ms = 0) => new Promise<void>((r) => setTimeout(r, ms));

/** What a host does with a step of ours that comes between two pictures of his: he runs it, and puts his own context right afterwards (three.js: `renderer.resetState()`). */
export type Tidy = <T>(step: () => T) => T;

const CUTS = ['BLEND', 'DEPTH_TEST', 'CULL_FACE', 'SCISSOR_TEST', 'STENCIL_TEST', 'POLYGON_OFFSET_FILL', 'SAMPLE_ALPHA_TO_COVERAGE'] as const;
/** As our steps want to find a context: nothing is cut off, and no buffer of the host's lies where a picture is handed over. */
export function plain(gl: WebGL2RenderingContext) {
  for (const k of CUTS) gl.disable(gl[k]);
  gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null);
  gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0);
}

/**
 * Runs a step of ours between two pictures of a host, and leaves no trace of it. A host who tidies up himself is asked nothing.
 * Otherwise some thirty settings are read and put back, and in Safari the first of these questions stands still, with the whole
 * page, until the card is through with everything it has been given.
 */
export function politely<T>(gl: WebGL2RenderingContext, step: () => T, tidy?: Tidy): T {
  if (tidy)
    return tidy(() => {
      plain(gl);
      return step();
    });
  const back = keep(gl);
  try {
    return step();
  } finally {
    back();
  }
}

/** Remembers how a host has left its context, and gives back a function that puts it all back: he goes on drawing between two steps of ours. */
export function keep(gl: WebGL2RenderingContext): () => void {
  const g = (k: number) => gl.getParameter(k);
  const unit = g(gl.ACTIVE_TEXTURE) as number;
  const bound: WebGLTexture[] = [];
  for (let i = 0; i < 16; i++) {
    gl.activeTexture(gl.TEXTURE0 + i);
    bound.push(g(gl.TEXTURE_BINDING_2D));
  }
  gl.activeTexture(unit);
  const [draw, read, vao, arr, rb, pack, unpack, prog] = [gl.DRAW_FRAMEBUFFER_BINDING, gl.READ_FRAMEBUFFER_BINDING, gl.VERTEX_ARRAY_BINDING, gl.ARRAY_BUFFER_BINDING, gl.RENDERBUFFER_BINDING, gl.PIXEL_PACK_BUFFER_BINDING, gl.PIXEL_UNPACK_BUFFER_BINDING, gl.CURRENT_PROGRAM].map(g);
  const view = g(gl.VIEWPORT) as Int32Array;
  const clear = g(gl.COLOR_CLEAR_VALUE) as Float32Array;
  const mask = g(gl.COLOR_WRITEMASK) as boolean[];
  const depth = g(gl.DEPTH_WRITEMASK) as boolean;
  const store = [gl.UNPACK_ALIGNMENT, gl.UNPACK_FLIP_Y_WEBGL, gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.UNPACK_ROW_LENGTH].map((k) => [k, g(k)] as [number, number]);
  const caps = CUTS.map((k) => [gl[k], gl.isEnabled(gl[k])] as [number, boolean]);
  plain(gl);
  return () => {
    for (let i = 0; i < 16; i++) {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, bound[i]);
    }
    gl.activeTexture(unit);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, draw);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, read);
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, arr);
    gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pack);
    gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, unpack);
    gl.useProgram(prog);
    gl.viewport(view[0], view[1], view[2], view[3]);
    gl.clearColor(clear[0], clear[1], clear[2], clear[3]);
    gl.colorMask(mask[0], mask[1], mask[2], mask[3]);
    gl.depthMask(depth);
    for (const [k, v] of store) gl.pixelStorei(k, v);
    for (const [k, on] of caps) on ? gl.enable(k) : gl.disable(k);
  };
}

/**
 * Builds programs while somebody else goes on drawing. Where the browser can tell when one is ready, all are asked for at
 * once and nobody waits. Where it cannot (Firefox), a question stands still until the answer is there: so one at a time,
 * with a pause before it and after it. A host who gives a `turn` decides himself when the next heavy step may come:
 * it is awaited before each of them, and then the program is compiled, linked and used for the first time in one go.
 */
export async function buildGently(gl: WebGL2RenderingContext, todo: (() => Program)[], turn?: Turn, tidy?: Tidy): Promise<void> {
  if (turn?.build) return void (await turn.build(todo));
  if (turn) {
    for (const f of todo) {
      await turn();
      politely(gl, () => f().use(), tidy);
    }
    return;
  }
  if (gl.getExtension('KHR_parallel_shader_compile')) {
    const list = todo.map((f) => f());
    await builtAll(list);
    for (const p of list) {
      p.settle();
      await pause();
    }
    return;
  }
  for (const f of todo) {
    const p = f();
    gl.flush();
    await pause(50);
    p.settle();
    await pause(50);
  }
}

const BYTES: Record<number, number> = { 0x881a: 8, 0x8814: 16, 0x8230: 8, 0x822e: 4, 0x8229: 1, 0x8058: 4 }; // RGBA16F, RGBA32F, RG32F, R32F, R8, RGBA8
export interface TexOptions {
  format?: number;
  mips?: boolean;
  linear?: boolean;
  wrap?: number;
  target?: boolean;
}
/** A picture to draw into (or to fill later). */
export function texture(gl: WebGL2RenderingContext, w: number, h: number, o: TexOptions = {}): Tex {
  const { format = gl.RGBA16F, mips = false, linear = true, wrap = gl.CLAMP_TO_EDGE, target = true } = o;
  const t = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texStorage2D(gl.TEXTURE_2D, mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, format, w, h);
  const f = linear ? gl.LINEAR : gl.NEAREST;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : f);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  const tex: Tex = { t, w, h, bytes: Math.round(w * h * (BYTES[format] ?? 4) * (mips ? 4 / 3 : 1)) };
  if (target) {
    tex.fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, tex.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
  }
  return tex;
}
export function drop(gl: WebGL2RenderingContext, ...list: (Tex | null | undefined)[]) {
  for (const x of list) {
    if (!x) continue;
    if (x.fbo) gl.deleteFramebuffer(x.fbo);
    gl.deleteTexture(x.t);
  }
}

export const FULL = `const vec2 P[3]=vec2[3](vec2(-1.,-1.),vec2(3.,-1.),vec2(-1.,3.));
out vec2 uv; void main(){ vec2 p=P[gl_VertexID]; uv=p*.5+.5; gl_Position=vec4(p,0.,1.); }`;

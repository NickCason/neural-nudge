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
  p: WebGLProgram;
}
export interface Tex {
  t: WebGLTexture;
  w: number;
  h: number;
  fbo?: WebGLFramebuffer;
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
  return {
    p,
    at: (name) => where?.get(name)?.loc ?? null,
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
  const tex: Tex = { t, w, h };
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

// Small WebGL helpers shared by the material files: programs built from GLSL
// plus a #define block (like three.js ShaderMaterial), forgiving uniform
// setters, and the three.js blending modes.

export type GL = WebGLRenderingContext | WebGL2RenderingContext;

export type Defines = Record<string, string | number | boolean>;

/** A uniform as the event stores it: `{ value }`, so timeline paths like
 *  `node.material.uniforms.opacity.value` resolve. */
export type Uniform = { value: unknown };
export type Uniforms = Record<string, Uniform>;

export function defineBlock(defines: Defines) {
  return Object.entries(defines)
    .map(([k, v]) => `#define ${k} ${v === true ? 1 : v === false ? 0 : v}`)
    .join("\n");
}

export class Program {
  readonly program: WebGLProgram;
  private locs = new Map<string, WebGLUniformLocation | null>();
  private attribs = new Map<string, number>();

  constructor(
    readonly gl: GL,
    vertex: string,
    fragment: string,
    defines: Defines = {},
  ) {
    const head = defineBlock(defines);
    const vs = this.compile(gl.VERTEX_SHADER, `precision highp float;\n${head}\n${vertex}`);
    const fs = this.compile(
      gl.FRAGMENT_SHADER,
      `precision highp float;\n${head}\n${fragment}`,
    );
    const p = gl.createProgram();
    if (!p) throw new Error("hoyo: createProgram failed");
    gl.attachShader(p, vs);
    gl.attachShader(p, fs);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) {
      throw new Error(`hoyo: link failed: ${gl.getProgramInfoLog(p)}`);
    }
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    this.program = p;
  }

  private compile(type: number, src: string) {
    const gl = this.gl;
    const s = gl.createShader(type);
    if (!s) throw new Error("hoyo: createShader failed");
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) {
      const log = gl.getShaderInfoLog(s);
      const lines = src.split("\n").map((l, i) => `${i + 1}: ${l}`).join("\n");
      throw new Error(`hoyo: shader compile failed: ${log}\n${lines}`);
    }
    return s;
  }

  use() {
    this.gl.useProgram(this.program);
  }

  loc(name: string) {
    let l = this.locs.get(name);
    if (l === undefined) {
      l = this.gl.getUniformLocation(this.program, name);
      this.locs.set(name, l);
    }
    return l;
  }

  attrib(name: string) {
    let a = this.attribs.get(name);
    if (a === undefined) {
      a = this.gl.getAttribLocation(this.program, name);
      this.attribs.set(name, a);
    }
    return a;
  }

  /** Set a uniform from a JS value; silently skips uniforms the compiler dropped. */
  set(name: string, value: unknown) {
    const l = this.loc(name);
    if (!l) return;
    const gl = this.gl;
    if (typeof value === "number") gl.uniform1f(l, value);
    else if (typeof value === "boolean") gl.uniform1f(l, value ? 1 : 0);
    else if (value instanceof Float32Array && value.length === 16) gl.uniformMatrix4fv(l, false, value);
    else if (Array.isArray(value) || value instanceof Float32Array) {
      const v = value as ArrayLike<number>;
      if (v.length === 2) gl.uniform2f(l, v[0], v[1]);
      else if (v.length === 3) gl.uniform3f(l, v[0], v[1], v[2]);
      else if (v.length === 4) gl.uniform4f(l, v[0], v[1], v[2], v[3]);
      else if (v.length === 16) gl.uniformMatrix4fv(l, false, new Float32Array(v));
    }
  }

  setInt(name: string, value: number) {
    const l = this.loc(name);
    if (l) this.gl.uniform1i(l, value);
  }

  dispose() {
    this.gl.deleteProgram(this.program);
  }
}

/** three.js blending constants: 0 none, 1 normal, 2 additive, 3 subtractive, 4 multiply. */
export function applyBlending(gl: GL, blending: number) {
  if (blending === 0) {
    gl.disable(gl.BLEND);
    return;
  }
  gl.enable(gl.BLEND);
  gl.blendEquation(gl.FUNC_ADD);
  switch (blending) {
    case 2:
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      break;
    case 3:
      gl.blendFuncSeparate(gl.ZERO, gl.ONE_MINUS_SRC_COLOR, gl.ZERO, gl.ONE);
      break;
    case 4:
      gl.blendFunc(gl.ZERO, gl.SRC_COLOR);
      break;
    default:
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }
}

/** Depth state for a material: three.js defaults are test and write on. */
export function applyDepth(gl: GL, test: boolean, write: boolean) {
  if (test) gl.enable(gl.DEPTH_TEST);
  else gl.disable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  gl.depthMask(write);
}

export function hexToRgb(hex: number): [number, number, number] {
  return [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
}

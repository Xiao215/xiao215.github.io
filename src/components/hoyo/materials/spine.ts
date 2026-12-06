// SPINE: Spine rigs drawn with the event's spine shader (m66445 / m27514):
// vertex colour times texture, opacity, optional two-colour tint, gradient,
// BLEND_MODE tint and ALPHA_TEST. Slot blend modes come from the rig.

import { PolygonBatcher, Shader, SkeletonRenderer } from "@esotericsoftware/spine-webgl";
import { applyDepth, defineBlock, type Defines } from "../gl";
import type { DrawContext, HoyoContext, Renderable, SceneNodeLike } from "../types";
import { GRADIENT_GLSL, TINT_GLSL } from "./common";

const VERT = /* glsl */ `
attribute vec4 a_position;
attribute vec4 a_color;
attribute vec2 a_texCoords;
#ifdef TWO_COLOR
attribute vec4 a_color2;
varying vec4 vColor2;
#endif
uniform mat4 u_projTrans;
uniform float opacity;
varying vec2 vUv;
varying vec4 vColor;
#if USE_GRADIENT != 0
  varying vec3 vPosition;
#endif
void main() {
  vUv = a_texCoords;
  vColor = a_color;
  vColor.a *= opacity;
  #ifdef TWO_COLOR
    vColor2 = a_color2;
  #endif
  #if USE_GRADIENT != 0
    vPosition = vec3(a_position.xy, 0.0);
  #endif
  gl_Position = u_projTrans * vec4(a_position.xy, 0.0, 1.0);
}
`;

const FRAG = /* glsl */ `
uniform sampler2D u_texture;
varying vec2 vUv;
varying vec4 vColor;
#ifdef TWO_COLOR
varying vec4 vColor2;
#endif
${TINT_GLSL}
${GRADIENT_GLSL}
void main() {
  gl_FragColor = texture2D(u_texture, vUv);
  applyTint(gl_FragColor);
  #if ALPHA_TEST != 0
    const float alphaTest = min(1., float(ALPHA_TEST) / 100.);
    if (gl_FragColor.a < alphaTest) discard;
    gl_FragColor.a = min(gl_FragColor.a, (gl_FragColor.a - alphaTest) / (1. - alphaTest));
  #endif
  applyGradient(gl_FragColor);
  #ifdef TWO_COLOR
    gl_FragColor.rgb = ((gl_FragColor.a - 1.0) * vColor2.a + 1.0 - gl_FragColor.rgb) * vColor2.rgb + gl_FragColor.rgb * vColor.rgb;
    gl_FragColor.a *= vColor.a;
  #else
    gl_FragColor *= vColor;
  #endif
}
`;

type SpineGpu = { batcher: PolygonBatcher; renderer: SkeletonRenderer };

/** Shared batcher + renderer (one pair per tint mode) for every Spine node. */
export function spineGpu(ctx: HoyoContext, twoColor: boolean): SpineGpu {
  return ctx.shared(`spine-gpu:${twoColor}`, () => {
    const batcher = new PolygonBatcher(ctx.spineContext, twoColor);
    const renderer = new SkeletonRenderer(ctx.spineContext, twoColor);
    renderer.premultipliedAlpha = false;
    return { batcher, renderer, dispose: () => batcher.dispose() };
  });
}

/** Compile (once) a spine-webgl Shader from GLSL plus defines. */
export function spineShader(ctx: HoyoContext, key: string, vert: string, frag: string, defines: Defines) {
  const block = defineBlock(defines);
  return ctx.shared(`spine-shader:${key}:${block}`, () => {
    const s = new Shader(
      ctx.spineContext,
      `precision highp float;\n${block}\n${vert}`,
      `precision highp float;\n${block}\n${frag}`,
    );
    return s;
  });
}

/** Uniform locations by program, looked up once rather than on every draw. */
const locations = new WeakMap<WebGLProgram, Map<string, WebGLUniformLocation | null>>();

/** Set a uniform on a spine Shader, skipping ones the compiler removed. */
export function setUniform(ctx: HoyoContext, shader: Shader, name: string, value: unknown) {
  const gl = ctx.gl;
  const program = shader.getProgram()!;
  let locs = locations.get(program);
  if (!locs) locations.set(program, (locs = new Map()));
  let loc = locs.get(name);
  if (loc === undefined) locs.set(name, (loc = gl.getUniformLocation(program, name)));
  if (!loc) return;
  if (typeof value === "number") gl.uniform1f(loc, value);
  else if (Array.isArray(value) && value.length === 3) gl.uniform3f(loc, value[0], value[1], value[2]);
  else if (Array.isArray(value) && value.length === 2) gl.uniform2f(loc, value[0], value[1]);
  else if (value instanceof Float32Array && value.length === 16) gl.uniformMatrix4fv(loc, false, value);
}

export function createSpine(ctx: HoyoContext, node: SceneNodeLike): Renderable | null {
  if (!node.spine) return null;
  const mat = node.material!;
  const twoColor = !!node.spec.spine?.twoColor;
  const defines: Defines = { ALPHA_TEST: 0, BLEND_MODE: 0, USE_GRADIENT: 0, ...mat.defines };
  if (twoColor) defines.TWO_COLOR = 1;
  const shader = spineShader(ctx, "SPINE", VERT, FRAG, defines);
  const gpu = spineGpu(ctx, twoColor);

  return {
    draw(n: SceneNodeLike, frame: DrawContext) {
      const sp = n.spine;
      if (!sp) return;
      const u = n.material!.uniforms;
      const opacity = (u.opacity?.value as number) ?? 1;
      if (opacity <= 0) return;
      const gl = ctx.gl;
      shader.bind();
      shader.setUniformi(Shader.SAMPLER, 0);
      setUniform(ctx, shader, Shader.MVP_MATRIX, frame.mvp);
      setUniform(ctx, shader, "opacity", opacity);
      setUniform(ctx, shader, "gradient", u.gradient?.value);
      setUniform(ctx, shader, "blendColor", u.blendColor?.value);
      setUniform(ctx, shader, "blendIntensity", u.blendIntensity?.value);
      applyDepth(gl, n.material!.depthTest, n.material!.depthWrite);
      gpu.batcher.begin(shader);
      gpu.renderer.draw(gpu.batcher, sp.skeleton);
      gpu.batcher.end();
    },
  };
}

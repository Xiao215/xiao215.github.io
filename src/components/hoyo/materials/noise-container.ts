// NOISE_CONTAINER: a plane that shows a texture wobbled by a scrolling noise
// map (shaders m86770 vertex / m52069 fragment, ported as is). The texture is
// either an image (diffuse = image id) or, with the noiseContainer modifier,
// the node's own children drawn into a canvas-sized target, sampled in
// screen space when USE_SCREEN_UV is 1. Noise maps repeat (the event's
// textureParameterMap gives common_noise and noise_a wrap 1000).
//
// Our images are uploaded without three.js's flipY, so image lookups go
// through texFlip (u, 1 - v). Render targets are not flipped in either.

import { TextureWrap, type GLTexture } from "@esotericsoftware/spine-webgl";
import { applyBlending, applyDepth, Program, type Defines, type GL } from "../gl";
import { containerOf } from "../modifiers/cache-container";
import type { DrawContext, HoyoContext, Renderable, SceneNodeLike } from "../types";

/** three.js names the shader chunks inject for a ShaderMaterial. */
export const THREE_VERT_HEAD = /* glsl */ `
uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;
attribute vec3 position;
attribute vec2 uv;
`;

/** Image lookup with three.js flipY semantics. */
export const TEX_FLIP_GLSL = /* glsl */ `
vec4 texFlip(sampler2D t, vec2 p) { return texture2D(t, vec2(p.x, 1.0 - p.y)); }
`;

const VERT = /* glsl */ `
${THREE_VERT_HEAD}
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const FRAG = /* glsl */ `
${TEX_FLIP_GLSL}
uniform sampler2D diffuse;
vec4 texDiffuse(vec2 p) {
  #if DIFFUSE_FLIP == 1
    return texFlip(diffuse, p);
  #else
    return texture2D(diffuse, p);
  #endif
}
varying vec2 vUv;
uniform vec2 resolution;
#if USE_SCREEN_UV

#endif
#if USE_SPEED_MAP == 1 || USE_SPEED_MAP == 2
  uniform sampler2D speedMap;
  uniform vec2 speedMapLevel;
  uniform vec2 speedMapCenter;
float remap(float value, float min1, float max1, float min2, float max2) {
  return min2 + (value - min1) * (max2 - min2) / (max1 - min1);
}

#endif
#if USE_LEVEL_MAP == 1 ||USE_LEVEL_MAP == 2
  uniform sampler2D levelMap;
#endif
#if USE_CHANGE == 1
  uniform float changeSpeed;
#endif
#if USE_RING_UV == 1
  uniform float centerMaskOpacity;
  uniform float centerMaskWidth;
vec2 ringUv(vec2 param1, float scale){
    vec2 param8 = param1 - 0.5;
    float param15 = length(param8);
    float param11 = atan(param8.x,param8.y);
    float param17 = param15 * 2.;
    float param13 = param11 / 6.283185307;
    float param14 = 0.5 + param13;
    vec2 param18 = vec2(param14, pow(param17,scale));
    return param18;
}
vec2 invRingUv(vec2 param18, float scale){
    param18.y = pow(param18.y,1./scale);
    param18.x = param18.x * 6.283185307;
    vec2 param8 = -vec2(sin(param18.x),cos(param18.x)) * param18.y / 2.;
    return param8 + 0.5;
}

#endif

uniform sampler2D noiseMap;
uniform vec2 noiseScale;
uniform vec2 noiseCenter;
uniform vec3 uvScale;
uniform vec2 noiseSpeed;
uniform float time;
uniform vec2 noiseCurve;
uniform vec2 noiseLevel;
uniform float opacity;
vec2 fun1(){
    // CONTAINER_SCREEN: a container's target is the size of our canvas, not of
    // the plane (the event's plane always filled the screen), so read it in
    // screen space whatever the crop.
    #if USE_SCREEN_UV == 1 || CONTAINER_SCREEN == 1
      return gl_FragCoord.xy/resolution;
    #else
      return vUv;
    #endif
}

vec4 fun2(vec4 originColor, vec4 debugColor, vec4 debugColor2){
    #if DEBUG_MODE == 1
      return debugColor;
    #elif DEBUG_MODE == 2
      return debugColor2;
    #else
      return originColor;
    #endif
}

float fun3(vec4 rgba){
    #if X_NOISE == 2
      return rgba.g;
    #elif X_NOISE == 3
      return rgba.b;
    #else
      return rgba.r;
    #endif
}

float fun4(vec4 rgba){
    #if Y_NOISE == 1
      return rgba.r;
    #elif Y_NOISE == 3
      return rgba.b;
    #else
      return rgba.g;
    #endif
}

vec2 fun5(vec2 level){
    vec4 levelColor;
    #if USE_LEVEL_MAP == 1
      levelColor = texFlip(levelMap, vUv);
      float xLevel = 0.;
      #if X_LEVEL_MAP == 1
        xLevel = levelColor.r;
      #elif X_LEVEL_MAP == 2
        xLevel = levelColor.g;
      #elif X_LEVEL_MAP == 3
        xLevel = levelColor.b;
      #endif
      float yLevel = 0.;
      #if Y_LEVEL_MAP == 1
        yLevel = levelColor.r;
      #elif Y_LEVEL_MAP == 2
        yLevel = levelColor.g;
      #elif Y_LEVEL_MAP == 3
        yLevel = levelColor.b;
      #endif
      #if DEBUG_MODE == 2
        return vec2(xLevel,yLevel);
      #else
        return vec2(xLevel,yLevel)*level;
      #endif

    #elif USE_LEVEL_MAP == 2
      levelColor = 1. - texFlip(levelMap, vUv);
      float xLevel = 0.;
      #if X_LEVEL_MAP == 1
        xLevel = levelColor.r;
      #elif X_LEVEL_MAP == 2
        xLevel = levelColor.g;
      #elif X_LEVEL_MAP == 3
        xLevel = levelColor.b;
      #endif
      float yLevel = 0.;
      #if Y_LEVEL_MAP == 1
        yLevel = levelColor.r;
      #elif Y_LEVEL_MAP == 2
        yLevel = levelColor.g;
      #elif Y_LEVEL_MAP == 3
        yLevel = levelColor.b;
      #endif
      #if DEBUG_MODE == 2
        return vec2(xLevel,yLevel);
      #else
        return vec2(xLevel,yLevel)*level;
      #endif
    #else
      return level;
    #endif
}

vec4 fun6(vec4 rgba){
    #if USE_CHANGE == 1
      float nr = rgba.r*abs(sin(time*changeSpeed+vUv.x));
      float ng = rgba.g*abs(cos(time*changeSpeed+vUv.y));
      vec4 color= vec4(nr, ng, rgba.b, rgba.a);
      #if USE_RING_UV == 1
        float r = centerMaskWidth;
        float d = length(vUv-0.5);
        float c = 1.0-smoothstep(r, r-centerMaskWidth, d)*centerMaskOpacity;
        return vec4(color.rgb*c,color.a);
      #else
        return color;
      #endif
    #else
      #if USE_RING_UV == 1
        float r = centerMaskWidth;
        float d = length(vUv-0.5);
        float c = 1.0-smoothstep(r, r-centerMaskWidth, d)*centerMaskOpacity;
        return vec4(rgba.rgb*c,rgba.a);
      #else
        return rgba;
      #endif
    #endif
}

float fun7(float a){
    #if USE_SCREEN_UV == 1
      return 1.;
    #else
      return a;
    #endif
}

vec2 fun8(vec2 center, vec3 scale){
    vec2 uv = scale.xy*(vUv-.5)+.5;
    #if USE_RING_UV == 1
      uv = ringUv(uv+center, scale.z);
    #endif
    return uv;
}

vec2 fun9(vec2 noiseUv, vec3 scale, vec2 center){
    vec2 speedUv;
    vec4 speedColor;
    #if USE_SPEED_MAP == 1
      #if USE_SCREEN_UV == 1
        speedUv = gl_FragCoord.xy/resolution;
      #elif USE_RING_UV == 1
        speedUv = ringUv(vUv+noiseUv, 1.);
      #else
        speedUv = vUv;
      #endif

      speedColor = texFlip(speedMap, vUv);

    float xSpeed = 0.;
      #if X_SPEED_MAP == 1
          xSpeed = speedColor.r;
        #elif X_SPEED_MAP == 2
          xSpeed = speedColor.g;
        #elif X_SPEED_MAP == 3
          xSpeed = speedColor.b;
        #endif
        float ySpeed = 0.;
        #if Y_SPEED_MAP == 1
          ySpeed = speedColor.r;
        #elif Y_SPEED_MAP == 2
          ySpeed = speedColor.g;
        #elif Y_SPEED_MAP == 3
          ySpeed = speedColor.b;
        #endif

    #if USE_RING_UV == 1
      return  speedMapLevel*vec2 (xSpeed, ySpeed) * (invRingUv(speedUv,1.) - vUv);
      #endif

      return speedMapLevel*noiseUv*vec2 (xSpeed, ySpeed);
    #elif USE_SPEED_MAP == 2
      #if USE_SCREEN_UV == 1
        speedUv = gl_FragCoord.xy/resolution;
      #else
        speedUv = vUv;
      #endif
      speedColor = 1.0-texFlip(speedMap, speedUv);
      float xSpeed = 0.;
      #if X_SPEED_MAP == 1
          xSpeed = speedColor.r;
        #elif X_SPEED_MAP == 2
          xSpeed = speedColor.g;
        #elif X_SPEED_MAP == 3
          xSpeed = speedColor.b;
        #endif
        float ySpeed = 0.;
        #if Y_SPEED_MAP == 1
          ySpeed = speedColor.r;
        #elif Y_SPEED_MAP == 2
          ySpeed = speedColor.g;
        #elif Y_SPEED_MAP == 3
          ySpeed = speedColor.b;
        #endif
      #if USE_RING_UV == 1
      return  speedMapLevel*vec2 (xSpeed, ySpeed) * (invRingUv(speedUv,1.) - vUv);
      #endif
      return speedMapLevel*noiseUv*vec2 (xSpeed, ySpeed);
    #else
      return noiseUv;
    #endif
}

void main(){
    vec2 param15 = fun8(noiseCenter, uvScale);
    vec2 param19 = noiseSpeed * time;
    vec3 param31 = vec3(noiseCurve.y);
    vec2 param36 = fun5(noiseLevel);
    vec2 param12 = fun1();
      vec2 param16 = noiseScale * param15;
    vec2 param20 = param16 + param19;
    vec4 param6 = texFlip(noiseMap, param20);
    vec4 param4 = fun6(param6);
      float param21 = fun3(param4);
        float param22 = fun4(param4);
        vec2 param23 = vec2(param21, param22);
    vec3 param25 = vec3(param23, 1.);
    vec3 param27 = param25 + noiseCurve.x;
    vec3 param30 = clamp(param27, 0., 1.);
    vec3 param32 = pow(param30, param31);
    vec2 param35 = param32.xy - 0.5;
      vec2 param37 = param35 * param36;
    vec2 param10 = param37 * 1.;
      vec2 param39 = fun9(param10, uvScale, noiseCenter);
        vec2 param40 = param12 + param39;
    vec4 param41 = texDiffuse(param40);
    float param7 = param41.w * opacity;
    float param45 = fun7(param7);
    vec2 param47 = vec2(1., param45);
      vec4 param2 = vec4(param4.rgb, param45);
    vec4 param1 = vec4(param41.rgb, param7);
    vec4 param3 = vec4(param40, param47);
    vec4 param48 = fun2(param1, param2, param3);
      gl_FragColor = param48;
}
`;

/** The shader's own define defaults, so every #if has a value. */
const DEFAULTS: Defines = {
  USE_RING_UV: 0,
  USE_SCREEN_UV: 0,
  DEBUG_MODE: 0,
  X_NOISE: 1,
  Y_NOISE: 1,
  USE_LEVEL_MAP: 0,
  X_LEVEL_MAP: 0,
  Y_LEVEL_MAP: 0,
  USE_CHANGE: 0,
  USE_SPEED_MAP: 0,
  X_SPEED_MAP: 0,
  Y_SPEED_MAP: 0,
  CONTAINER_SCREEN: 0,
};

export function noiseDefines(defines: Defines, extra: Defines = {}): Defines {
  const d: Defines = { ...DEFAULTS, ...defines, ...extra };
  // Their defines are sometimes strings ("0"); normalise for the #if tests.
  for (const k of Object.keys(d)) if (typeof d[k] === "string" && /^-?\d+$/.test(d[k] as string)) d[k] = Number(d[k]);
  return d;
}

export function defineKey(d: Defines) {
  return Object.keys(d)
    .sort()
    .map((k) => `${k}=${d[k]}`)
    .join(",");
}

/** Look up an image uniform; noise maps get repeat wrapping (once). */
export function imageTexture(ctx: HoyoContext, id: unknown, repeat = false): GLTexture | null {
  const key = typeof id === "string" ? id : "";
  if (!key) return null;
  const tex = ctx.textures.get(key);
  if (!tex) {
    warnOnce(`texture ${key} is missing from the export`);
    return null;
  }
  if (repeat) ctx.shared(`repeat:${key}`, () => tex.setWraps(TextureWrap.Repeat, TextureWrap.Repeat));
  return tex;
}

/** A 1x1 white texture for samplers the node leaves empty. */
export function whiteTexture(ctx: HoyoContext): WebGLTexture | null {
  return ctx.shared("white-1x1", () => {
    const gl = ctx.gl;
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    return { texture: t, dispose: () => gl.deleteTexture(t) };
  }).texture;
}

/** Bind an image texture (or white) to a unit and point a sampler at it. */
export function bindImage(ctx: HoyoContext, program: Program, name: string, unit: number, tex: GLTexture | null) {
  const gl = ctx.gl;
  if (!program.loc(name)) return;
  if (tex) tex.bind(unit);
  else {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, whiteTexture(ctx));
  }
  program.setInt(name, unit);
}

/** Bind a raw GL texture (a render target) to a unit. */
export function bindRaw(gl: GL, program: Program, name: string, unit: number, tex: WebGLTexture | null) {
  if (!program.loc(name)) return;
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  program.setInt(name, unit);
}

export type PlaneMesh = {
  draw(program: Program): void;
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
  dispose(): void;
};

/**
 * Buffers for a node's plane: an exported geometry (geometry.id), or a
 * three.js PlaneGeometry built from geometry.config {width, height}.
 */
export function planeMesh(gl: GL, node: SceneNodeLike): PlaneMesh | null {
  let pos: Float32Array;
  let uv: Float32Array;
  let index: Uint16Array;
  const geo = node.geometry;
  const config = node.spec.geometry?.config as { width?: number; height?: number } | undefined;
  if (geo?.attributes?.position) {
    pos = new Float32Array(geo.attributes.position.array);
    uv = geo.attributes.uv ? new Float32Array(geo.attributes.uv.array) : new Float32Array((pos.length / 3) * 2);
    index = new Uint16Array(geo.index ?? [...Array(pos.length / 3).keys()]);
  } else if (config && typeof config.width === "number" && typeof config.height === "number") {
    const w = config.width / 2;
    const h = config.height / 2;
    pos = new Float32Array([-w, h, 0, w, h, 0, -w, -h, 0, w, -h, 0]);
    uv = new Float32Array([0, 1, 1, 1, 0, 0, 1, 0]);
    index = new Uint16Array([0, 2, 1, 2, 3, 1]);
  } else return null;

  const make = (target: number, data: ArrayBufferView) => {
    const b = gl.createBuffer();
    gl.bindBuffer(target, b);
    gl.bufferData(target, data, gl.STATIC_DRAW);
    return b;
  };
  const posBuf = make(gl.ARRAY_BUFFER, pos);
  const uvBuf = make(gl.ARRAY_BUFFER, uv);
  const idxBuf = make(gl.ELEMENT_ARRAY_BUFFER, index);
  const bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (let i = 0; i < pos.length; i += 3) {
    bounds.minX = Math.min(bounds.minX, pos[i]);
    bounds.maxX = Math.max(bounds.maxX, pos[i]);
    bounds.minY = Math.min(bounds.minY, pos[i + 1]);
    bounds.maxY = Math.max(bounds.maxY, pos[i + 1]);
  }
  return {
    bounds,
    draw(program) {
      const aPos = program.attrib("position");
      const aUv = program.attrib("uv");
      gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
      gl.enableVertexAttribArray(aPos);
      gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 0, 0);
      if (aUv >= 0) {
        gl.bindBuffer(gl.ARRAY_BUFFER, uvBuf);
        gl.enableVertexAttribArray(aUv);
        gl.vertexAttribPointer(aUv, 2, gl.FLOAT, false, 0, 0);
      }
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
      gl.drawElements(gl.TRIANGLES, index.length, gl.UNSIGNED_SHORT, 0);
      gl.disableVertexAttribArray(aPos);
      if (aUv >= 0) gl.disableVertexAttribArray(aUv);
    },
    dispose() {
      gl.deleteBuffer(posBuf);
      gl.deleteBuffer(uvBuf);
      gl.deleteBuffer(idxBuf);
    },
  };
}

/** Push the noise uniforms every noise shader shares. */
export function setNoiseUniforms(program: { set(name: string, v: unknown): void }, u: Record<string, { value: unknown }>, frame: DrawContext) {
  for (const k of [
    "noiseLevel",
    "noiseSpeed",
    "uvScale",
    "noiseCurve",
    "noiseCenter",
    "noiseScale",
    "changeSpeed",
    "centerMaskOpacity",
    "centerMaskWidth",
    "speedMapLevel",
    "speedMapCenter",
  ]) {
    if (u[k] !== undefined) program.set(k, u[k].value);
  }
  program.set("time", frame.time);
  program.set("resolution", [frame.width, frame.height]);
}

export function createNoiseContainer(ctx: HoyoContext, node: SceneNodeLike): Renderable | null {
  const gl = ctx.gl;
  const mat = node.material!;
  const mesh = planeMesh(gl, node);
  if (!mesh) return null;
  // A container node (noiseContainer modifier) shows its children; it has no image.
  const hasModifier = (node.spec.modifier ?? []).some((m) => m.id === "noiseContainer" || m.id === "cacheContainer");
  const defines = noiseDefines(mat.defines, { DIFFUSE_FLIP: hasModifier ? 0 : 1, CONTAINER_SCREEN: hasModifier ? 1 : 0 });
  const program = ctx.shared(`noise-container:${defineKey(defines)}`, () => new Program(gl, VERT, FRAG, defines));

  return {
    get ownsChildren() {
      return !!containerOf(node);
    },
    draw(n: SceneNodeLike, frame: DrawContext) {
      const m = n.material!;
      const u = m.uniforms;
      const opacity = (u.opacity?.value as number) ?? 1;
      if (opacity <= 0) return;
      const container = containerOf(n);
      let diffuse: GLTexture | null = null;
      if (container) {
        // Children first, into the target (drawChildren keeps the caller's matrices).
        container.render(frame);
      } else {
        diffuse = imageTexture(ctx, u.diffuse?.value);
        if (!diffuse) return;
      }
      program.use();
      program.set("projectionMatrix", frame.projection);
      program.set("modelViewMatrix", frame.modelView);
      program.set("opacity", opacity);
      setNoiseUniforms(program, u, frame);
      if (container) bindRaw(gl, program, "diffuse", 0, container.texture);
      else {
        diffuse!.bind(0);
        program.setInt("diffuse", 0);
      }
      bindImage(ctx, program, "noiseMap", 1, imageTexture(ctx, u.noiseMap?.value, true));
      bindImage(ctx, program, "levelMap", 2, imageTexture(ctx, u.levelMap?.value));
      bindImage(ctx, program, "speedMap", 3, imageTexture(ctx, u.speedMap?.value));
      applyBlending(gl, m.blending);
      applyDepth(gl, m.depthTest, m.depthWrite);
      mesh.draw(program);
      gl.activeTexture(gl.TEXTURE0);
    },
    localBounds: () => mesh.bounds,
    dispose: () => mesh.dispose(),
  };
}

const warned = new Set<string>();
export function warnOnce(msg: string) {
  if (warned.has(msg)) return;
  warned.add(msg);
  console.warn(`hoyo: ${msg}`);
}

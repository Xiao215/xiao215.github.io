// CACHE_DISPLAY: shows a cacheContainer's children (drawn into a canvas-sized
// texture) on the node's plane, sampled in screen space, with one opacity
// for the whole group plus the event's extras: an offset outline shadow or
// stroke, masks, colour adjust, tint and glitch. Shaders m7197 vertex /
// m65290 fragment, ported as is. CACHE_2shadow (cache-2shadow.ts) is the same
// with a newer fragment shader.
//
// Differences from the event: blurs (blur, shadowBlur, strokeBlur) are not
// implemented; every scene in the dump leaves them at 0, where the event
// copies the texture unblurred, which is what we sample. Offsets are in the
// event's renderer pixels (about one per design unit), so they are scaled to
// our device pixels.

import { applyBlending, applyDepth, Program, type Defines } from "../gl";
import { containerOf } from "../modifiers/cache-container";
import type { DrawContext, HoyoContext, Renderable, SceneNodeLike } from "../types";
import {
  bindImage,
  bindRaw,
  defineKey,
  imageTexture,
  planeMesh,
  TEX_FLIP_GLSL,
  THREE_VERT_HEAD,
  warnOnce,
} from "./noise-container";

const VERT = /* glsl */ `
${THREE_VERT_HEAD}
#if USE_MASK != 0 || COLOR_ADJUST != 0 || USE_BLUR == 2
  varying vec2 vUv;
#endif
void main() {
  #if USE_MASK != 0 || COLOR_ADJUST != 0 || USE_BLUR == 2
    // Masks are images: flip v for three.js's flipY.
    vUv = vec2(uv.x, 1.0 - uv.y);
  #endif
  #if USE_SPRITE == 1
    gl_Position = vec4((uv - .5) * 2., 0., 1.);
  #else
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  #endif
}
`;

const FRAG = /* glsl */ `
${TEX_FLIP_GLSL}
uniform sampler2D diffuse;

uniform vec2 resolution;
uniform float opacity;

#if USE_BLUR == 2
uniform sampler2D blurredMap;
uniform sampler2D blurMaskMap;
#endif

#if USE_MASK > 0 || USE_BLUR == 2
varying vec2 vUv;
#endif

#if BLEND_MODE != 0
uniform vec3 blendColor;
uniform float blendIntensity;
#endif

#if USE_STROKE == 1
uniform sampler2D strokeMap;
uniform vec2 strokeBlur;
uniform vec2 strokeOffset;
uniform vec3 strokeColor;
uniform float strokeOpacity;
uniform float strokeWidth;
#endif

#if USE_SHADOW == 1
uniform sampler2D blurMap;
uniform vec2 shadowBlur;
uniform vec2 shadowOffset;
uniform vec3 shadowColor;
uniform float shadowOpacity;
#endif

#if USE_GLITCH != 0
uniform vec4 glitch;
uniform float time;
uniform sampler2D noiseMap;

float rand(float n){return fract(sin(n) * 43758.5453123);}
float noise(float p){
  float fl = floor(p);
    float fc = fract(p);
  return mix(rand(fl), rand(fl + 1.0), fc);
}
float blockyNoise(vec2 uv, float threshold, float scale, float seed) {
    float glitchTime = time * glitch.w;
  float scroll = floor(glitchTime + sin(11.0 * glitchTime) + sin(glitchTime) ) * 0.77;
    vec2 noiseUV = uv.yy / scale + scroll;
    float noise2 = texFlip(noiseMap, noiseUV).r;

    float id = floor( noise2 * 20.0);
    id = noise(id + seed) - 0.5;

    if ( abs(id) > threshold ) id = 0.0;

  return id;
}
#endif

#if COLOR_ADJUST != 0
uniform vec3 colorCSB;
vec3 colorDesaturate(vec3 col, float saturation){
 return mix(col, vec3(dot(col, vec3(.3,.59,.11))), saturation);
}
#endif

#if USE_MASK > 0
uniform sampler2D mask;
uniform vec2 maskCurve;
uniform vec2 maskOffset;
uniform float maskAngle;
#endif

#if USE_MASK == 1 || COLOR_ADJUST == 2
vec2 rotate2D(vec2 pos, float ang){
    float param4 = cos(ang);
    float param5 = sin(ang);
    float param7 = param5 * -1.;
    mat2 param8 = mat2(param4, param7, param5, param4);
    vec2 param10 = param8 * pos;
    return param10;
}
#elif USE_MASK > 1
uniform vec2 feather;
vec2 gridUv(float time, vec2 uv, vec2 grid){
    vec2 uvmapGrid = uv / grid;
    float mapGridXNow = floor(fract(time)*grid.x)/grid.x;
    float mapGridYNow = 1.-(floor(fract(time/grid.y)*grid.y)+1.)/grid.y;
    return vec2(mapGridXNow,mapGridYNow) + uvmapGrid;
}
#endif

#if USE_MASK == 3
float median(vec3 color){
    return max(min(color.r, color.g), min(max(color.r, color.g), color.b));
}
#endif

void main() {
  vec2 uv = gl_FragCoord.xy/resolution;

  #if USE_GLITCH != 0
    float glitchTime = time * glitch.w;
    float displaceIntesnsity = (0.2 +  0.3 * pow( sin(glitchTime * 1.2), 5.0)) * glitch.x;
    float displace = blockyNoise(uv + vec2(uv.y, 0.0), displaceIntesnsity, 25.0 / glitch.z, 66.6) / 10.;
    uv.x += displace;
  #endif

  vec4 baseColor = texture2D(diffuse, uv);
  float originalAlpha = baseColor.a;

  vec4 color = baseColor;

  #if USE_BLUR == 2
    vec4 bColor = texture2D(blurredMap, uv);
    float maskWeight = texture2D(blurMaskMap, vUv).r;
    color = mix(color, bColor, maskWeight);
  #endif

  #if USE_GLITCH == 2
    float rgbIntesnsity = (0.1 + 0.1 * sin(glitchTime* 3.7)) * glitch.y;
    vec2 offs = 0.1 * vec2(blockyNoise(uv.xy + vec2(uv.y, 0.0), rgbIntesnsity, 65.0 / glitch.z, 341.0), 0.0);
    color.r = texture2D(diffuse, uv + offs).r;
    color.b = texture2D(diffuse, uv - offs).b;
  #endif

  float accumulatedAlpha = originalAlpha;

  #if USE_STROKE == 1
    float strokeRaw = texture2D(strokeMap, (gl_FragCoord.xy + strokeOffset) / resolution).a;

    float sWidth = clamp(strokeWidth, 0.01, 9.9);
    float edgeStart = 1.0 - (sWidth * 0.1);

    float strokeMask = smoothstep(edgeStart, min(edgeStart + 0.04, 1.0), strokeRaw);

    float strokeFactor = strokeMask * clamp(strokeOpacity, 0.0, 1.0);

    color.rgb = mix(color.rgb, strokeColor, strokeFactor * (1.0 - originalAlpha));

    accumulatedAlpha = max(accumulatedAlpha, strokeFactor);
  #endif

  #if USE_SHADOW == 1
    float shadowRaw = texture2D(blurMap, (gl_FragCoord.xy + shadowOffset) / resolution).a;
    float shadowFactor = clamp(shadowRaw * shadowOpacity, 0.0, 1.0);

    color.rgb = mix(color.rgb, shadowColor, shadowFactor * (1.0 - accumulatedAlpha));

    accumulatedAlpha = max(accumulatedAlpha, shadowFactor);
  #endif

  gl_FragColor = vec4(color.rgb, accumulatedAlpha);
  gl_FragColor.a *= opacity;
  float maskAlpha = 1.;

  #if USE_MASK > 0 || COLOR_ADJUST == 2
    #if USE_MASK == 1 || COLOR_ADJUST == 2
      maskAlpha = texture2D(mask, rotate2D(vUv,maskAngle)+maskOffset)[MASK_CHANNEL];
    #elif USE_MASK == 2
      maskAlpha = texture2D(mask, gridUv(maskAngle, vUv, maskOffset))[MASK_CHANNEL];
      maskAlpha = smoothstep(feather.x, feather.y, maskAlpha);
    #elif USE_MASK == 3
      maskAlpha = median(texture2D(mask, gridUv(maskAngle, vUv, maskOffset)).rgb);
      maskAlpha = smoothstep(feather.x, feather.y, maskAlpha);
    #endif
      #if INVERSE_MASK == 1
      maskAlpha = 1.-maskAlpha;
    #endif
      gl_FragColor.a *= pow(min(1.,max(0.,maskAlpha+maskCurve.x)), maskCurve.y);
  #endif

  #if COLOR_ADJUST != 0
    vec3 adjLev = colorCSB * maskAlpha;
    gl_FragColor.rgb = colorDesaturate(gl_FragColor.rgb, adjLev.y);
    gl_FragColor.rgb = pow(gl_FragColor.rgb, vec3(adjLev.x + 1.));
    gl_FragColor.rgb = min(gl_FragColor.rgb + adjLev.z, vec3(1.));
  #endif

  #if BLEND_MODE == 1
    gl_FragColor.rgb = mix(gl_FragColor.rgb, blendColor, blendIntensity);
  #elif BLEND_MODE == 2
    gl_FragColor.rgb += blendColor * blendIntensity;
  #elif BLEND_MODE == 3
    gl_FragColor.rgb -= blendColor * blendIntensity;
  #elif BLEND_MODE == 4
    gl_FragColor.rgb *= blendColor * blendIntensity;
  #elif BLEND_MODE == 5
    gl_FragColor.rgb = mix(gl_FragColor.rgb, blendColor - gl_FragColor.rgb, blendIntensity);
  #endif
}
`;

const DEFAULTS: Defines = {
  USE_BLUR: 0,
  USE_SHADOW: 0,
  USE_STROKE: 0,
  USE_SPRITE: 0,
  USE_MASK: 0,
  MASK_CHANNEL: 0,
  COLOR_ADJUST: 0,
  INVERSE_MASK: 0,
  BLEND_MODE: 0,
  USE_GLITCH: 0,
};

const PLAIN_UNIFORMS = [
  "shadowColor",
  "shadowOpacity",
  "strokeColor",
  "strokeOpacity",
  "strokeWidth",
  "maskAngle",
  "maskOffset",
  "maskCurve",
  "feather",
  "colorCSB",
  "blendColor",
  "blendIntensity",
  "glitch",
];

/** Device pixels per world unit at the design plane (z = 0). */
function pixelsPerUnit(frame: DrawContext) {
  const dist = frame.cameraPosition[2] || 1920;
  return (frame.projection[5] * frame.height) / 2 / dist;
}

/** Shared by CACHE_DISPLAY and CACHE_2shadow, which differ only in the fragment shader. */
export function createCacheMaterial(ctx: HoyoContext, node: SceneNodeLike, key: string, frag: string): Renderable | null {
  const gl = ctx.gl;
  const mat = node.material!;
  const mesh = planeMesh(gl, node);
  if (!mesh) return null;
  const defines: Defines = { ...DEFAULTS };
  for (const [k, v] of Object.entries(mat.defines)) defines[k] = typeof v === "string" && /^-?\d+$/.test(v) ? Number(v) : v;
  const u0 = mat.uniforms;
  for (const k of ["blur", "shadowBlur", "strokeBlur"]) {
    const v = u0[k]?.value as number[] | undefined;
    if (v && (v[0] > 0.01 || v[1] > 0.01)) warnOnce(`${node.name}: ${key} ${k} is not supported; drawn unblurred`);
  }
  const program = ctx.shared(`${key}:${defineKey(defines)}`, () => new Program(gl, VERT, frag, defines));

  return {
    get ownsChildren() {
      return !!containerOf(node);
    },
    draw(n: SceneNodeLike, frame: DrawContext) {
      const container = containerOf(n);
      if (!container) return;
      const m = n.material!;
      const u = m.uniforms;
      const opacity = (u.opacity?.value as number) ?? 1;
      if (opacity <= 0) return;
      container.render(frame);
      program.use();
      program.set("projectionMatrix", frame.projection);
      program.set("modelViewMatrix", frame.modelView);
      program.set("opacity", opacity);
      program.set("resolution", [frame.width, frame.height]);
      program.set("time", frame.time);
      for (const k of PLAIN_UNIFORMS) if (u[k] !== undefined) program.set(k, u[k].value);
      const k = pixelsPerUnit(frame);
      for (const name of ["shadowOffset", "strokeOffset"]) {
        const v = (u[name]?.value as number[] | undefined) ?? [0, 0];
        program.set(name, [v[0] * k, v[1] * k]);
      }
      // No blur passes: the blurred buffers are the texture itself.
      bindRaw(gl, program, "diffuse", 0, container.texture);
      bindRaw(gl, program, "blurMap", 1, container.texture);
      bindRaw(gl, program, "strokeMap", 2, container.texture);
      bindRaw(gl, program, "blurredMap", 3, container.texture);
      bindImage(ctx, program, "blurMaskMap", 4, imageTexture(ctx, u.blurMaskMap?.value));
      bindImage(ctx, program, "mask", 5, imageTexture(ctx, u.mask?.value));
      bindImage(ctx, program, "noiseMap", 6, imageTexture(ctx, u.noiseMap?.value, true));
      applyBlending(gl, m.blending);
      applyDepth(gl, m.depthTest, m.depthWrite);
      mesh.draw(program);
      gl.activeTexture(gl.TEXTURE0);
    },
    localBounds: () => mesh.bounds,
    dispose: () => mesh.dispose(),
  };
}

export function createCacheDisplay(ctx: HoyoContext, node: SceneNodeLike) {
  return createCacheMaterial(ctx, node, "cache-display", FRAG);
}

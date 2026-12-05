// CACHE_2shadow: CACHE_DISPLAY with the event's newer fragment shader
// (m7229 vertex / m3818 fragment): the same screen-space cache display with
// shadow and stroke, plus fallbacks for undefined defines and WebGL1-safe
// mask channels. Used on Paimon in p01, p02 and p09 so her whole rig fades
// as one layer. See cache-display.ts for how it is drawn.

import type { HoyoContext, SceneNodeLike } from "../types";
import { createCacheMaterial } from "./cache-display";
import { TEX_FLIP_GLSL } from "./noise-container";

const FRAG = /* glsl */ `
${TEX_FLIP_GLSL}
uniform sampler2D diffuse;

uniform vec2 resolution;
uniform float opacity;

#ifndef MASK_CHANNEL
#define MASK_CHANNEL 0
#endif
#ifndef INVERSE_MASK
#define INVERSE_MASK 0
#endif

#if USE_BLUR == 2
uniform sampler2D blurredMap;
uniform sampler2D blurMaskMap;
#endif

#if USE_MASK > 0 || COLOR_ADJUST != 0 || USE_BLUR == 2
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
    float sinGlitch = sin(glitchTime * 1.2);
  float displaceIntesnsity = (0.2 +  0.3 * sign(sinGlitch) * pow(abs(sinGlitch), 5.0)) * glitch.x;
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

    float edgeEnd = min(edgeStart + 0.04, 1.0);
    if (edgeEnd <= edgeStart) { edgeEnd = edgeStart + 0.01; }

    float strokeMask = smoothstep(edgeStart, edgeEnd, strokeRaw);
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
    vec4 maskTexel = vec4(1.0);
    #if USE_MASK == 1 || COLOR_ADJUST == 2
      maskTexel = texture2D(mask, rotate2D(vUv,maskAngle)+maskOffset);
    #elif USE_MASK == 2
      maskTexel = texture2D(mask, gridUv(maskAngle, vUv, maskOffset));
      maskTexel = vec4(smoothstep(feather.x, feather.y, maskTexel.r), smoothstep(feather.x, feather.y, maskTexel.g), smoothstep(feather.x, feather.y, maskTexel.b), smoothstep(feather.x, feather.y, maskTexel.a));
    #elif USE_MASK == 3
      maskAlpha = median(texture2D(mask, gridUv(maskAngle, vUv, maskOffset)).rgb);
      maskAlpha = smoothstep(feather.x, feather.y, maskAlpha);
    #endif

    #if USE_MASK == 1 || USE_MASK == 2 || COLOR_ADJUST == 2
      #if MASK_CHANNEL == 0
        maskAlpha = maskTexel.r;
      #elif MASK_CHANNEL == 1
        maskAlpha = maskTexel.g;
      #elif MASK_CHANNEL == 2
        maskAlpha = maskTexel.b;
      #else
        maskAlpha = maskTexel.a;
      #endif
    #endif

     #if INVERSE_MASK == 1
      maskAlpha = 1.-maskAlpha;
     #endif
    gl_FragColor.a *= pow(min(1.,max(0.,maskAlpha+maskCurve.x)), maskCurve.y);
  #endif

  #if COLOR_ADJUST != 0
    vec3 adjLev = colorCSB * maskAlpha;
  gl_FragColor.rgb = colorDesaturate(gl_FragColor.rgb, adjLev.y);
    gl_FragColor.rgb = pow(max(vec3(0.0), gl_FragColor.rgb), vec3(adjLev.x + 1.));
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

export function createCache2Shadow(ctx: HoyoContext, node: SceneNodeLike) {
  return createCacheMaterial(ctx, node, "cache-2shadow", FRAG);
}

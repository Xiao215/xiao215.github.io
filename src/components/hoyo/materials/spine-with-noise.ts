// SPINE_WITH_NOISE: a Spine rig whose texture lookups are wobbled by a
// scrolling noise map (clouds, fountain water). Shaders m74875 vertex /
// m23972 fragment, ported as is, drawn through spine-webgl like
// materials/spine.ts. The offset is in atlas UV space, as in theirs.
// Noise, level and speed maps are images, so they go through texFlip.

import { Shader } from "@esotericsoftware/spine-webgl";
import { applyDepth } from "../gl";
import type { DrawContext, HoyoContext, Renderable, SceneNodeLike } from "../types";
import { imageTexture, noiseDefines, TEX_FLIP_GLSL, whiteTexture } from "./noise-container";
import { setUniform, spineGpu, spineShader } from "./spine";

const VERT = /* glsl */ `
attribute vec4 a_position;
attribute vec4 a_color;
attribute vec2 a_texCoords;
#ifdef TWO_COLOR
attribute vec4 a_color2;
varying vec4 vColor2;
#endif
uniform mat4 u_projTrans;
varying vec2 vUv;
varying vec2 vUv2;
varying vec4 vColor;
void main() {
  vUv = a_texCoords;
  vUv2 = vec2(a_texCoords.x, 1.0 - a_texCoords.y);
  vColor = a_color;
  #ifdef TWO_COLOR
    vColor2 = a_color2;
  #endif
  gl_Position = u_projTrans * vec4(a_position.xy, 0.0, 1.0);
}
`;

const FRAG = /* glsl */ `
uniform sampler2D u_texture;
#ifdef TWO_COLOR
varying vec4 vColor2;
#endif
${TEX_FLIP_GLSL}
varying vec2 vUv;
varying vec2 vUv2;
varying vec4 vColor;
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
vec2 fun1(vec2 center, vec3 scale){
    vec2 uv = scale.xy*(vUv-.5)+.5;
    #if USE_RING_UV == 1
      uv = ringUv(uv+center, scale.z);
    #endif
    return uv;
}

vec4 fun2(vec4 originColor, vec4 debugColor, vec4 debugColor2){
    #if DEBUG_MODE == 1
      return debugColor;
    #elif DEBUG_MODE == 2
      return debugColor2;
    #else
      #ifdef TWO_COLOR
        vec4 c = originColor;
        c.rgb = ((c.a - 1.0) * vColor2.a + 1.0 - c.rgb) * vColor2.rgb + c.rgb * vColor.rgb;
        c.a *= vColor.a;
        return c;
      #else
        return originColor*vColor;
      #endif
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
      levelColor = texFlip(levelMap, vUv2);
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
      levelColor = 1. - texFlip(levelMap, vUv2);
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

vec2 fun7(vec2 noiseUv){
    vec2 speedUv;
    vec4 speedColor;
    #if USE_SPEED_MAP == 1
      #if USE_SCREEN_UV == 1
        speedUv = gl_FragCoord.xy/resolution;
      #else
        speedUv = vUv;
      #endif
      speedColor = texFlip(speedMap, speedUv);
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
      return speedMapLevel*((noiseUv-speedMapCenter)*vec2 (xSpeed, ySpeed)+speedMapCenter);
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
      return speedMapLevel*((noiseUv-speedMapCenter)*vec2 (xSpeed, ySpeed)+speedMapCenter);
    #else
      return noiseUv;
    #endif

}

float fun8(float a){
    #if USE_SCREEN_UV == 1
      return 1.;
    #else
      return a;
    #endif
}

void main(){
    vec2 param15 = fun1(noiseCenter, uvScale);
    vec2 param19 = noiseSpeed * time;
    vec3 param31 = vec3(noiseCurve.y);
    vec2 param36 = fun5(noiseLevel);
      vec2 param9 = noiseScale * param15;
    vec2 param16 = fun7(param9);
      vec2 param20 = param16 + param19;
    vec4 param8 = texFlip(noiseMap, param20);
    vec4 param6 = fun6(param8);
      float param21 = fun3(param6);
        float param22 = fun4(param6);
        vec2 param23 = vec2(param21, param22);
    vec3 param25 = vec3(param23, 1.);
    vec3 param27 = param25 + noiseCurve.x;
    vec3 param30 = clamp(param27, 0., 1.);
    vec3 param32 = pow(param30, param31);
    vec2 param35 = param32.xy - 0.5;
      vec2 param37 = param35 * param36;
    vec2 param38 = vUv + param37;
    vec4 param39 = texture2D(u_texture, param38);
    float param10 = param39.w * opacity;
    float param43 = fun8(param10);
    vec2 param45 = vec2(1., param43);
      vec4 param4 = vec4(param6.rgb, param43);
    vec4 param3 = vec4(param39.rgb, param10);
    vec4 param5 = vec4(param38, param45);
    vec4 param46 = fun2(param3, param4, param5);
      gl_FragColor = param46;
}
`;

const NOISE_UNIFORMS = [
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
];

export function createSpineWithNoise(ctx: HoyoContext, node: SceneNodeLike): Renderable | null {
  if (!node.spine) return null;
  const gl = ctx.gl;
  const twoColor = !!node.spec.spine?.twoColor;
  const defines = noiseDefines(node.material!.defines, twoColor ? { TWO_COLOR: 1 } : {});
  const shader = spineShader(ctx, "SPINE_WITH_NOISE", VERT, FRAG, defines);
  const gpu = spineGpu(ctx, twoColor);

  const bindSampler = (name: string, unit: number, id: unknown, repeat = false) => {
    const loc = gl.getUniformLocation(shader.getProgram()!, name);
    if (!loc) return;
    const tex = imageTexture(ctx, id, repeat);
    if (tex) tex.bind(unit);
    else {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, whiteTexture(ctx));
    }
    gl.uniform1i(loc, unit);
  };

  return {
    draw(n: SceneNodeLike, frame: DrawContext) {
      const sp = n.spine;
      if (!sp) return;
      const u = n.material!.uniforms;
      const opacity = (u.opacity?.value as number) ?? 1;
      if (opacity <= 0) return;
      shader.bind();
      shader.setUniformi(Shader.SAMPLER, 0);
      setUniform(ctx, shader, Shader.MVP_MATRIX, frame.mvp);
      setUniform(ctx, shader, "opacity", opacity);
      setUniform(ctx, shader, "time", frame.time);
      setUniform(ctx, shader, "resolution", [frame.width, frame.height]);
      for (const k of NOISE_UNIFORMS) if (u[k] !== undefined) setUniform(ctx, shader, k, u[k].value);
      bindSampler("noiseMap", 1, u.noiseMap?.value, true);
      bindSampler("levelMap", 2, u.levelMap?.value);
      bindSampler("speedMap", 3, u.speedMap?.value);
      gl.activeTexture(gl.TEXTURE0);
      applyDepth(gl, n.material!.depthTest, n.material!.depthWrite);
      gpu.batcher.begin(shader);
      gpu.renderer.draw(gpu.batcher, sp.skeleton);
      gpu.batcher.end();
    },
  };
}

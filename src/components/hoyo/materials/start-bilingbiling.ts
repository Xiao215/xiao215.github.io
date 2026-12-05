// start_bilingbiling: a star-field image that twinkles cell by cell (each
// cell of a cellCount grid pulses at its own speed and phase). Shaders
// m93675 vertex / m35828 fragment, ported as is; the image lookup flips v
// for three.js's flipY, the cell grid does not.

import { applyBlending, applyDepth, Program } from "../gl";
import type { DrawContext, HoyoContext, Renderable, SceneNodeLike } from "../types";
import { imageTexture, planeMesh, THREE_VERT_HEAD } from "./noise-container";

const VERT = /* glsl */ `
${THREE_VERT_HEAD}
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const FRAG = /* glsl */ `
uniform sampler2D diffuse;
uniform float time;
uniform float opacity;

uniform float twinkleSpd;
uniform float minBright;
uniform float maxBright;
uniform vec2 cellCount;
uniform float randomness;
uniform float sharpness;
uniform float twinkleAmt;
uniform float alphaAmt;
uniform vec3 tintColor;
uniform float seed;

varying vec2 vUv;

float hash21(vec2 value) {
    return fract(sin(dot(value, vec2(127.1, 311.7))) * 43758.5453123);
}

void main() {
    vec4 baseColor = texture2D(diffuse, vec2(vUv.x, 1.0 - vUv.y));

    vec2 safeCells = max(cellCount, vec2(1.0));
    vec2 cellId = floor(vUv * safeCells);
    float phaseRand = hash21(cellId + vec2(seed, seed * 0.37));
    float speedRand = hash21(cellId + vec2(seed * 1.73, seed * 2.41));
    float levelRand = hash21(cellId + vec2(seed * 3.17, seed * 4.29));

    float validRandom = max(0.0, min(1.0, randomness));
    float speedScale = mix(1.0 - validRandom * 0.75, 1.0 + validRandom, speedRand);
    float localSpeed = max(twinkleSpd, 0.0) * speedScale;
    float wave = sin(time * localSpeed + phaseRand * 6.28318531) * 0.5 + 0.5;
    float pulse = pow(wave, max(sharpness, 0.001));

    float low = min(minBright, maxBright);
    float high = max(minBright, maxBright);
    float localHigh = mix(low, high, mix(1.0, levelRand, validRandom * 0.35));
    float blink = mix(low, localHigh, pulse);
    float validAmount = max(0.0, min(1.0, twinkleAmt));
    float finalBlink = mix(1.0, blink, validAmount);

    float validAlphaAmt = max(0.0, min(1.0, alphaAmt));
    float alphaBlink = mix(1.0, max(0.0, min(1.0, finalBlink)), validAlphaAmt);
    float validOpacity = max(0.0, min(1.0, opacity));
    float finalAlpha = baseColor.a * alphaBlink * validOpacity;

    vec3 finalRgb = baseColor.rgb * tintColor * finalBlink;
    gl_FragColor = vec4(finalRgb, finalAlpha);
}
`;

const UNIFORMS = [
  "twinkleSpd",
  "minBright",
  "maxBright",
  "cellCount",
  "randomness",
  "sharpness",
  "twinkleAmt",
  "alphaAmt",
  "tintColor",
  "seed",
];

export function createStartBilingbiling(ctx: HoyoContext, node: SceneNodeLike): Renderable | null {
  const gl = ctx.gl;
  const mesh = planeMesh(gl, node);
  if (!mesh) return null;
  const program = ctx.shared("start-bilingbiling", () => new Program(gl, VERT, FRAG));
  return {
    draw(n: SceneNodeLike, frame: DrawContext) {
      const m = n.material!;
      const u = m.uniforms;
      const opacity = (u.opacity?.value as number) ?? 1;
      if (opacity <= 0) return;
      const tex = imageTexture(ctx, u.diffuse?.value);
      if (!tex) return;
      program.use();
      program.set("projectionMatrix", frame.projection);
      program.set("modelViewMatrix", frame.modelView);
      program.set("opacity", opacity);
      program.set("time", frame.time);
      for (const k of UNIFORMS) if (u[k] !== undefined) program.set(k, u[k].value);
      tex.bind(0);
      program.setInt("diffuse", 0);
      applyBlending(gl, m.blending);
      applyDepth(gl, m.depthTest, m.depthWrite);
      mesh.draw(program);
    },
    localBounds: () => mesh.bounds,
    dispose: () => mesh.dispose(),
  };
}

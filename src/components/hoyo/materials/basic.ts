// BASIC: the event's textured plane (shaders m40790 vertex / m39793 fragment),
// with opacity, USE_GRADIENT fade, BLEND_MODE tint and ALPHA_TEST.

import { applyBlending, applyDepth, Program, type Defines } from "../gl";
import type { GLTexture } from "@esotericsoftware/spine-webgl";
import type { DrawContext, HoyoContext, Renderable, SceneNodeLike } from "../types";
import { GRADIENT_GLSL, TINT_GLSL } from "./common";

const VERT = /* glsl */ `
attribute vec3 position;
attribute vec2 uv;
uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;
#if USE_TEXTURE == 1
  varying vec2 vUv;
#endif
#if USE_GRADIENT != 0
  varying vec3 vPosition;
#endif
void main() {
  #if USE_TEXTURE == 1
    // three.js uploads images flipped (flipY); ours are not, so flip v here.
    vUv = vec2(uv.x, 1.0 - uv.y);
  #endif
  #if USE_GRADIENT != 0
    vPosition = position;
  #endif
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const FRAG = /* glsl */ `
#if USE_TEXTURE == 1
  uniform sampler2D diffuse;
  varying vec2 vUv;
#else
  uniform vec3 color;
#endif
uniform float opacity;
${TINT_GLSL}
${GRADIENT_GLSL}
void main() {
  #if USE_TEXTURE == 1
    gl_FragColor = texture2D(diffuse, vUv);
  #else
    gl_FragColor = vec4(color, 1.0);
  #endif
  applyTint(gl_FragColor);
  #if ALPHA_TEST != 0
    const float alphaTest = min(1., float(ALPHA_TEST) / 100.);
    if (gl_FragColor.a < alphaTest) discard;
    gl_FragColor.a = min(gl_FragColor.a, (gl_FragColor.a - alphaTest) / (1. - alphaTest));
  #endif
  applyGradient(gl_FragColor);
  gl_FragColor.a *= opacity;
}
`;

function defineKey(d: Defines) {
  return Object.keys(d)
    .sort()
    .map((k) => `${k}=${d[k]}`)
    .join(",");
}

export function createBasic(ctx: HoyoContext, node: SceneNodeLike): Renderable | null {
  const mat = node.material!;
  const geo = node.geometry;
  if (!geo?.attributes?.position) return null;
  const gl = ctx.gl;
  const defines: Defines = {
    USE_TEXTURE: 1,
    ALPHA_TEST: 0,
    BLEND_MODE: 0,
    USE_GRADIENT: 0,
    ...mat.defines,
  };
  const program = ctx.shared(`basic:${defineKey(defines)}`, () => new Program(gl, VERT, FRAG, defines));

  const pos = new Float32Array(geo.attributes.position.array);
  const uvArr = geo.attributes.uv ? new Float32Array(geo.attributes.uv.array) : new Float32Array((pos.length / 3) * 2);
  const index = new Uint16Array(geo.index ?? [...Array(pos.length / 3).keys()]);
  const posBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
  gl.bufferData(gl.ARRAY_BUFFER, pos, gl.STATIC_DRAW);
  const uvBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, uvBuf);
  gl.bufferData(gl.ARRAY_BUFFER, uvArr, gl.STATIC_DRAW);
  const idxBuf = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let i = 0; i < pos.length; i += 3) {
    minX = Math.min(minX, pos[i]);
    maxX = Math.max(maxX, pos[i]);
    minY = Math.min(minY, pos[i + 1]);
    maxY = Math.max(maxY, pos[i + 1]);
  }

  return {
    draw(n: SceneNodeLike, frame: DrawContext) {
      const m = n.material!;
      const u = m.uniforms;
      let tex: GLTexture | undefined;
      if (defines.USE_TEXTURE == 1) {
        tex = ctx.textures.get(String(u.diffuse?.value ?? ""));
        if (!tex) return;
      }
      const opacity = (u.opacity?.value as number) ?? 1;
      if (opacity <= 0) return;
      program.use();
      program.set("projectionMatrix", frame.projection);
      program.set("modelViewMatrix", frame.modelView);
      program.set("opacity", opacity);
      program.set("color", u.color?.value);
      program.set("gradient", u.gradient?.value);
      program.set("blendColor", u.blendColor?.value);
      program.set("blendIntensity", u.blendIntensity?.value);
      if (tex) {
        tex.bind(0);
        program.setInt("diffuse", 0);
      }
      applyBlending(gl, m.blending);
      applyDepth(gl, m.depthTest, m.depthWrite);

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
    localBounds: () => ({ minX, minY, maxX, maxY }),
    dispose() {
      gl.deleteBuffer(posBuf);
      gl.deleteBuffer(uvBuf);
      gl.deleteBuffer(idxBuf);
    },
  };
}

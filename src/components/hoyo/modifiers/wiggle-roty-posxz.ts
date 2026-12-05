// wiggle_roty_posxz: the event's slow sway of a whole layout (position,
// rotation, spin, scale and opacity wobble), ported from their bundle. With
// the player's sway set to "pointer" it also leans gently toward the pointer.

import type { HoyoContext, Modifier, SceneNodeLike } from "../types";

type V3 = [number, number, number];

/** Their octave noise: sum of sines, each octave 2.56x faster. */
function wave(t: number, delay: number, octaves: number) {
  let v = 0;
  let f = 1 / (2 - 1 / Math.pow(2, octaves));
  for (let o = 0; o < octaves; o++) {
    v += Math.sin((t + delay) * f);
    f *= 2.56;
  }
  return v;
}

const v3 = (v: unknown, d: V3): V3 => (Array.isArray(v) && v.length >= 3 ? [v[0], v[1], v[2]] : d);
const num = (v: unknown, d: number) => (typeof v === "number" ? v : d);

/** How far the layout leans toward the pointer, in radians at full deflection. */
const LEAN_Y = 0.02;
const LEAN_X = 0.012;

export function createWiggle(ctx: HoyoContext, node: SceneNodeLike, data: Record<string, unknown>): Modifier {
  const moveSpeed = v3(data.moveSpeed, [1, 1, 1]);
  const moveAmp = v3(data.moveAmp, [10, 10, 0]);
  const moveDelay = v3(data.moveDelay, [0, 0, 0]);
  const moveOct = num(data.moveOctaves, 1);
  const rotSpeed = v3(data.rotSpeed, [1, 1, 1]);
  const rotAmp = v3(data.rotAmp, [0, 0, 0]);
  const rotDelay = v3(data.rotDelay, [0, 0, 0]);
  const rotOct = num(data.rotOctaves, 1);
  const spinSpeed = v3(data.spinSpeed, [0, 0, 0]);
  const scaleSpeed = v3(data.scaleSpeed, [1, 1, 1]);
  const scaleAmp = v3(data.scaleAmp, [0.1, 0.1, 0]);
  const scaleDelay = v3(data.scaleDelay, [0, 0, 0]);
  const scaleOct = num(data.scaleOctaves, 1);
  const opSpeed = num(data.opacitySpeed, 1);
  const opAmp = num(data.opacityAmp, 0);
  const opCenter = num(data.opacityCenter, 0);
  const opDelay = num(data.opacityDelay, 0);
  const opOct = num(data.opacityOctaves, 1);

  const move: V3 = [0, 0, 0];
  const rot: V3 = [0, 0, 0];
  const spin: V3 = [0, 0, 0];
  const scl: V3 = [0, 0, 0];
  const J: V3 = [node.initRot[0], node.initRot[1], node.initRot[2]];
  let op = 0;

  return {
    update(dt: number) {
      if (ctx.sway === "none") return;
      for (let i = 0; i < 3; i++) {
        if (moveAmp[i] !== 0) {
          move[i] += dt * moveSpeed[i];
          node.position[i] = node.initPos[i] + moveAmp[i] * wave(move[i], moveDelay[i], moveOct);
        }
        if (spinSpeed[i] !== 0) spin[i] += spinSpeed[i] * dt;
        if (rotAmp[i] !== 0) {
          rot[i] += dt * rotSpeed[i];
          J[i] = node.initRot[i] + rotAmp[i] * wave(rot[i], rotDelay[i], rotOct);
        }
      }
      node.rotation[0] = spin[0] + J[0];
      node.rotation[1] = spin[1] + J[1];
      node.rotation[2] = spin[2] + J[2];
      if (ctx.sway === "pointer") {
        node.rotation[1] += ctx.pointer.x * LEAN_Y;
        node.rotation[0] -= ctx.pointer.y * LEAN_X;
      }
      // (Their scale z wobble checks rotAmp.z; kept as is.)
      for (let i = 0; i < 3; i++) {
        const on = i === 2 ? rotAmp[2] !== 0 : scaleAmp[i] !== 0;
        if (on) {
          scl[i] += dt * scaleSpeed[i];
          node.scale[i] = node.initScl[i] + scaleAmp[i] * wave(scl[i], scaleDelay[i], scaleOct);
        }
      }
      const opacity = node.material?.uniforms.opacity;
      if (opAmp && opacity) {
        op += dt * opSpeed;
        opacity.value = opCenter + opAmp * wave(op, opDelay, opOct);
      }
    },
  };
}

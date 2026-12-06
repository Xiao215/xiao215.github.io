// The "extra" sway layer HoYoverse's Spine player adds on top of a rig: bones
// listed in the rig's `extra` block wobble on a sine or a noise wiggle, or
// lag behind like jelly. Ported from their player for the three modes our
// figures use (1 sine, 3 wiggle, 5 elastic); other modes are left still.

import { Vector2, type Bone, type Skeleton } from "@esotericsoftware/spine-webgl";

type Num = Record<string, number>;
type Anim = Num & { mode: number; sinScaleXSameAsY?: number; moveYSameAsX?: number; scaleYSameAsX?: number };
type SwayBone = Bone & {
  initX: number;
  initY: number;
  initScaleX: number;
  initScaleY: number;
  initRotation: number;
  prevX: number;
  prevY: number;
  speedX: number;
  speedY: number;
  ease: number;
};
export type SwayConfig = {
  rootBoneName: string;
  endBoneName?: string | string[];
  animation?: Record<string, Num>;
};

const mix = (a: number, b: number, w: number) => a + (b - a) * w;

function wiggle(period: number, amp: number, octaves: number, t: number, delay: number) {
  let sum = 0;
  let weight = 1;
  let total = 0;
  const n = octaves + 1;
  const c = 1 / (2 - 1 / Math.pow(2, n - 1));
  let freq = c;
  for (let i = 0; i < n; i++) {
    sum += weight * Math.sin((t * freq * Math.PI * 2) / period + delay);
    freq = c * Math.pow(1.5, i + 1);
    total += weight;
    weight *= 0.5;
  }
  return (sum / total) * amp;
}

const SINE: Num = {
  rotateOffset: 0, rotateTime: 2, rotateRange: 10, rotateCenter: 0, childOffset: 0.25, spring: 0, affectByLevel: 0.1, springLevel: 0,
  scaleYRange: 0, scaleYTime: 2, scaleYCenter: 0, scaleYOffset: 0, scaleYChildOffset: 0.25, scaleYSpring: 0, scaleYAffectByLevel: 0.1,
  scaleXRange: 0, scaleXTime: 2, scaleXCenter: 0, scaleXOffset: 0, scaleXChildOffset: 0.25, scaleXSpring: 0, scaleXAffectByLevel: 0.1,
  moveXRange: 0, moveXOffset: 0, moveXTime: 2, moveXChildOffset: 0.25, moveXSpring: 0, moveXAffectByLevel: 0.1, moveXCenter: 0,
  moveYRange: 0, moveYOffset: 0, moveYTime: 2, moveYChildOffset: 0.25, moveYSpring: 0, moveYAffectByLevel: 0.1,
};
const PARTS = ["Freq", "Amp", "Octaves", "Delay", "Center"];

function makeAnim(e: Num): Anim {
  const mode = e.mode ?? 1;
  if (mode === 1) {
    const a: Anim = { ...SINE, ...e, mode };
    if (e.moveYCenter === undefined) a.moveYCenter = a.moveXCenter;
    a.sinScaleXSameAsY = ["Range", "Center", "Time", "Offset", "ChildOffset", "Spring", "AffectByLevel"].every(
      (k) => a["scaleX" + k] === a["scaleY" + k],
    )
      ? 1
      : 0;
    return a;
  }
  if (mode === 3) {
    const a: Anim = {
      moveXFreq: 1, moveXAmp: 0, moveXOctaves: 0, moveXDelay: 0, moveXCenter: 0, moveXSeed: 0,
      scaleXFreq: 1, scaleXAmp: 0, scaleXOctaves: 0, scaleXDelay: 0, scaleXCenter: 0,
      rotateSpeed: 0, rotateFreq: 1, rotateAmp: 0, rotateOctaves: 0, rotateDelay: 0, rotateCenter: 0,
      ...e,
      mode,
    };
    for (const k of PARTS) {
      if (e["moveY" + k] === undefined) a["moveY" + k] = a["moveX" + k];
      if (e["scaleY" + k] === undefined) a["scaleY" + k] = a["scaleX" + k];
    }
    a.moveYSameAsX = PARTS.every((k) => a["moveX" + k] === a["moveY" + k]) ? 1 : 0;
    a.scaleYSameAsX = PARTS.every((k) => a["scaleX" + k] === a["scaleY" + k]) ? 1 : 0;
    return a;
  }
  if (mode === 5) {
    const a: Anim = { elasticSpring: 0.4, elasticFriction: 0.6, elasticSoftness: 1, ...e, mode };
    a.elasticSpringY ??= a.elasticSpring;
    a.elasticFrictionY ??= a.elasticFriction;
    a.elasticSoftnessY ??= a.elasticSoftness;
    return a;
  }
  return { mode: 0 };
}

class SwayBones {
  private anims: Record<string, Anim>;
  private ends: string[];
  private root: SwayBone | null;
  private tmp = new Vector2();

  constructor(cfg: SwayConfig, skeleton: Skeleton) {
    this.anims = Object.fromEntries(Object.entries(cfg.animation ?? {}).map(([k, v]) => [k, makeAnim(v)]));
    this.ends = ([] as string[]).concat(cfg.endBoneName ?? []).filter(Boolean);
    this.root = skeleton.findBone(cfg.rootBoneName) as SwayBone | null;
    if (this.root) this.init(this.root);
  }

  private init(b: SwayBone) {
    b.initX = b.x;
    b.initY = b.y;
    b.initScaleX = b.scaleX;
    b.initScaleY = b.scaleY;
    b.initRotation = b.rotation;
    b.prevX = b.worldX;
    b.prevY = b.worldY;
    b.speedX = b.speedY = b.ease = 0;
    for (const c of b.children) this.init(c as SwayBone);
  }

  render(track: string, t: number, frames: number) {
    const e = this.anims[track] ?? this.anims.default;
    if (!e || !this.root) return;
    if (e.mode === 1) this.sine(e, t, this.root, 0);
    else if (e.mode === 3) this.wiggle(e, t);
    else if (e.mode === 5) this.elastic(e, this.root, frames);
  }

  private sine(e: Anim, t: number, n: SwayBone, level: number) {
    if (this.ends.includes(n.data.name)) return;
    const wave = (off: number, co: number, sp: number, time: number, range: number, aff: number, center: number) =>
      Math.sin(((off - Math.pow(co * level, 1 + sp) + t) * Math.PI * 2) / time) * range * Math.pow(1 + level * aff, 1 + e.springLevel) + center;
    n.rotation = n.initRotation + wave(e.rotateOffset, e.childOffset, e.spring, e.rotateTime, e.rotateRange, e.affectByLevel, e.rotateCenter);
    if (e.scaleYRange) {
      const c = wave(e.scaleYOffset, e.scaleYChildOffset, e.scaleYSpring, e.scaleYTime, e.scaleYRange, e.scaleYAffectByLevel, e.scaleYCenter);
      n.scaleY = n.initScaleY + c;
      if (e.sinScaleXSameAsY) n.scaleX = n.initScaleX + c;
    }
    if (!e.sinScaleXSameAsY && e.scaleXRange)
      n.scaleX = n.initScaleX + wave(e.scaleXOffset, e.scaleXChildOffset, e.scaleXSpring, e.scaleXTime, e.scaleXRange, e.scaleXAffectByLevel, e.scaleXCenter);
    if (e.moveXRange) n.x = n.initX + wave(e.moveXOffset, e.moveXChildOffset, e.moveXSpring, e.moveXTime, e.moveXRange, e.moveXAffectByLevel, e.moveXCenter);
    if (e.moveYRange) n.y = n.initY + wave(e.moveYOffset, e.moveYChildOffset, e.moveYSpring, e.moveYTime, e.moveYRange, e.moveYAffectByLevel, e.moveYCenter);
    for (const c of n.children) this.sine(e, t, c as SwayBone, level + 1);
  }

  private wiggle(e: Anim, t: number) {
    const r = this.root!;
    const w = (k: string, seed = 0) =>
      e[k + "Amp"] === 0 ? 0 : wiggle(e[k + "Freq"], e[k + "Amp"], e[k + "Octaves"], t, e[k + "Delay"] + seed) + e[k + "Center"];
    r.x = r.initX + w("moveX");
    r.y = r.initY + (e.moveYSameAsX ? w("moveX", e.moveXSeed) : w("moveY"));
    const sx = w("scaleX");
    r.scaleX = r.initScaleX + sx;
    r.scaleY = r.initScaleY + (e.scaleYSameAsX ? sx : w("scaleY"));
    r.rotation = r.initRotation + t * e.rotateSpeed * 360 + e.rotateCenter + w("rotate");
  }

  private elastic(e: Anim, b: SwayBone, frames: number) {
    if (this.ends.includes(b.data.name) || !b.parent) return;
    const p = b.parent;
    const wx = b.initX * p.a + b.initY * p.b + p.worldX;
    const wy = b.initX * p.c + b.initY * p.d + p.worldY;
    b.speedX = (b.speedX + (wx - b.prevX) * e.elasticSpring * frames) * e.elasticFriction;
    b.speedY = (b.speedY + (wy - b.prevY) * e.elasticSpringY * frames) * e.elasticFrictionY;
    b.prevX += b.speedX;
    b.prevY += b.speedY;
    const l = p.worldToLocal(this.tmp.set(b.prevX, b.prevY));
    if (Number.isNaN(l.x) || Number.isNaN(l.y)) return;
    b.x = mix(b.x, l.x * e.elasticSoftness + (1 - e.elasticSoftness) * b.initX, b.ease);
    b.y = mix(b.y, l.y * e.elasticSoftnessY + (1 - e.elasticSoftnessY) * b.initY, b.ease);
    b.ease += 0.1 * (1 - b.ease) * frames;
  }
}

/** Build the sway layer for a rig's JSON, or null when it has none. */
export function createSway(json: { extra?: Record<string, SwayConfig> }, skeleton: Skeleton) {
  const bones = Object.values(json.extra ?? {}).map((cfg) => new SwayBones(cfg, skeleton));
  if (!bones.length) return null;
  let prev = 0;
  return (track: string, t: number) => {
    const frames = Math.min(2, Math.abs(t - prev) / 0.0167);
    prev = t;
    for (const b of bones) b.render(track, t, frames);
  };
}

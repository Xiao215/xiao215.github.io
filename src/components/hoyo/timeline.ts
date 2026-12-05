// The event's timeline format ("THREEPlayer" clips), played at 30 frames per
// second like theirs. Clip types:
//   1  nested timeline (clips + cues)
//   2  per-frame values: data[].frames[k] is the value at frame start + k
//   3  tween: data[].frames = [from, to] over start..end with an ease
//   4  Spine track sequence: data[] = { start, end, animation, mix, loop, sync, time }
//   5  stepped values (visible, renderOrder ...): data[].value from data[].start on
//   6  Spine skin switches: data[].skin
// Property paths are "<node name>.<path>", e.g. "layout.position" or
// "cut.material.uniforms.opacity.value".

import type { SceneNode } from "./node";

export const TIMELINE_FPS = 30;

type Block = {
  start: number;
  end?: number;
  frames?: unknown[];
  ease?: string;
  value?: unknown;
  animation?: string;
  mix?: number;
  loop?: boolean;
  sync?: boolean;
  time?: number;
  skin?: string;
};

export type ClipJSON = {
  type: number;
  start?: number;
  name: string;
  loop?: boolean;
  cues?: { frame: number; method: string }[];
  clips?: ClipJSON[];
  data?: Block[];
  clipStart?: number;
  clipEnd?: number;
  valueType?: string;
  track?: number;
  sync?: boolean;
};

export type TimelineJSON = Record<string, ClipJSON>;

export type Cue = { frame: number; method: string; timeline: string };

/* ---------------- easing ---------------- */

function cubicBezier(x1: number, y1: number, x2: number, y2: number) {
  const bx = (t: number) => 3 * (1 - t) * (1 - t) * t * x1 + 3 * (1 - t) * t * t * x2 + t * t * t;
  const by = (t: number) => 3 * (1 - t) * (1 - t) * t * y1 + 3 * (1 - t) * t * t * y2 + t * t * t;
  const dx = (t: number) => 3 * (1 - t) * (1 - t) * x1 + 6 * (1 - t) * t * (x2 - x1) + 3 * t * t * (1 - x2);
  return (x: number) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 8; i++) {
      const d = dx(t);
      if (Math.abs(d) < 1e-6) break;
      const nt = t - (bx(t) - x) / d;
      if (nt < 0 || nt > 1) break;
      t = nt;
    }
    if (Math.abs(bx(t) - x) > 1e-4) {
      let lo = 0;
      let hi = 1;
      for (let i = 0; i < 30; i++) {
        t = (lo + hi) / 2;
        if (bx(t) < x) lo = t;
        else hi = t;
      }
    }
    return by(t);
  };
}

/** GSAP CustomEase SVG path: "M0,0 C x1,y1 x2,y2 x,y ..." (x runs 0..1). */
function pathEase(d: string) {
  const nums = (d.match(/-?\d*\.?\d+(?:e-?\d+)?/gi) ?? []).map(Number);
  if (nums.length < 8) return (x: number) => x;
  const segs: number[][] = [];
  let px = nums[0];
  let py = nums[1];
  for (let i = 2; i + 5 < nums.length; i += 6) {
    segs.push([px, py, nums[i], nums[i + 1], nums[i + 2], nums[i + 3], nums[i + 4], nums[i + 5]]);
    px = nums[i + 4];
    py = nums[i + 5];
  }
  const at = (s: number[], t: number, o: number) => {
    const u = 1 - t;
    return u * u * u * s[o] + 3 * u * u * t * s[o + 2] + 3 * u * t * t * s[o + 4] + t * t * t * s[o + 6];
  };
  return (x: number) => {
    const s = segs.find((g) => x <= g[6]) ?? segs[segs.length - 1];
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 30; i++) {
      const t = (lo + hi) / 2;
      if (at(s, t, 0) < x) lo = t;
      else hi = t;
    }
    return at(s, (lo + hi) / 2, 1);
  };
}

const power = (p: number) => ({
  in: (t: number) => Math.pow(t, p),
  out: (t: number) => 1 - Math.pow(1 - t, p),
  inout: (t: number) => (t < 0.5 ? Math.pow(2 * t, p) / 2 : 1 - Math.pow(2 * (1 - t), p) / 2),
});
const NAMED: Record<string, { in: (t: number) => number; out: (t: number) => number; inout: (t: number) => number }> = {
  power0: power(1),
  linear: power(1),
  none: power(1),
  power1: power(2),
  quad: power(2),
  power2: power(3),
  cubic: power(3),
  power3: power(4),
  quart: power(4),
  power4: power(5),
  quint: power(5),
  strong: power(5),
  sine: {
    in: (t) => 1 - Math.cos((t * Math.PI) / 2),
    out: (t) => Math.sin((t * Math.PI) / 2),
    inout: (t) => -(Math.cos(Math.PI * t) - 1) / 2,
  },
  expo: {
    in: (t) => (t === 0 ? 0 : Math.pow(2, 10 * t - 10)),
    out: (t) => (t === 1 ? 1 : 1 - Math.pow(2, -10 * t)),
    inout: (t) => (t === 0 || t === 1 ? t : t < 0.5 ? Math.pow(2, 20 * t - 10) / 2 : (2 - Math.pow(2, -20 * t + 10)) / 2),
  },
  circ: {
    in: (t) => 1 - Math.sqrt(1 - t * t),
    out: (t) => Math.sqrt(1 - (t - 1) * (t - 1)),
    inout: (t) => (t < 0.5 ? (1 - Math.sqrt(1 - 4 * t * t)) / 2 : (Math.sqrt(1 - Math.pow(-2 * t + 2, 2)) + 1) / 2),
  },
  back: {
    in: (t) => 2.70158 * t * t * t - 1.70158 * t * t,
    out: (t) => 1 + 2.70158 * Math.pow(t - 1, 3) + 1.70158 * Math.pow(t - 1, 2),
    inout: (t) => {
      const c = 1.70158 * 1.525;
      return t < 0.5
        ? (Math.pow(2 * t, 2) * ((c + 1) * 2 * t - c)) / 2
        : (Math.pow(2 * t - 2, 2) * ((c + 1) * (t * 2 - 2) + c) + 2) / 2;
    },
  },
};

const easeCache = new Map<string, (t: number) => number>();

export function easeFunction(name = "linear"): (t: number) => number {
  let fn = easeCache.get(name);
  if (fn) return fn;
  if (name.startsWith("custom ")) {
    const body = name.slice(7).trim();
    if (/^[Mm]/.test(body)) fn = pathEase(body);
    else {
      const [a, b, c, d] = body.split(/[ ,]+/).map(Number);
      fn = cubicBezier(a, b, c, d);
    }
  } else {
    const [base, kind = "out"] = name.toLowerCase().split(".");
    const e = NAMED[base];
    fn = e ? e[kind === "inout" ? "inout" : kind === "in" ? "in" : "out"] : (t: number) => t;
  }
  easeCache.set(name, fn);
  return fn;
}

/* ---------------- property targets ---------------- */

type Target = { get(): unknown; set(v: unknown): void };

function resolvePath(find: (name: string) => SceneNode | null, path: string): { node: SceneNode; target: Target } | null {
  const parts = path.split(".");
  const node = find(parts[0]);
  if (!node) return null;
  let obj: Record<string, unknown> = node as unknown as Record<string, unknown>;
  for (let i = 1; i < parts.length - 1; i++) {
    const next = obj?.[parts[i]];
    if (next === undefined || next === null) return null;
    obj = next as Record<string, unknown>;
  }
  const prop = parts[parts.length - 1];
  if (prop === "quaternion" && obj === (node as unknown)) {
    return {
      node,
      target: {
        get: () => node.quaternion ?? [0, 0, 0, 1],
        set: (v) => {
          node.quaternion = [...(v as number[])];
        },
      },
    };
  }
  return {
    node,
    target: {
      get: () => obj[prop],
      set: (v) => {
        const cur = obj[prop];
        if (Array.isArray(v) && Array.isArray(cur)) {
          for (let i = 0; i < v.length; i++) cur[i] = v[i];
        } else obj[prop] = v;
      },
    },
  };
}

function toVec(v: unknown, valueType: string): number[] | number | boolean | unknown {
  if (valueType === "c" && typeof v === "number") {
    return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
  }
  return v;
}

function lerp(a: unknown, b: unknown, t: number): unknown {
  if (typeof a === "number" && typeof b === "number") return a + (b - a) * t;
  if (Array.isArray(a) && Array.isArray(b)) {
    const out = a.map((x, i) => (x as number) + ((b[i] as number) - (x as number)) * t);
    if (a.length === 4 && t > 0 && t < 1) {
      // Quaternions: nlerp along the short arc.
      const dot = a.reduce((s: number, x, i) => s + (x as number) * (b[i] as number), 0);
      if (dot < 0) for (let i = 0; i < 4; i++) out[i] = (a[i] as number) - ((b[i] as number) + (a[i] as number)) * t;
    }
    return out;
  }
  return t < 1 ? a : b;
}

/* ---------------- clips ---------------- */

abstract class Clip {
  readonly name: string;
  readonly start: number;
  readonly loop: boolean;
  clipStart: number;
  clipEnd: number;
  percent = -1;

  constructor(json: ClipJSON) {
    this.name = json.name;
    this.start = json.start ?? 0;
    this.loop = !!json.loop;
    const data = json.data ?? [];
    this.clipStart = json.clipStart ?? (data[0]?.start ?? 0);
    this.clipEnd = json.clipEnd ?? (data.length ? (data[data.length - 1].end ?? data[data.length - 1].start) : 0);
  }

  get duration() {
    return this.clipEnd - this.clipStart;
  }

  reset() {
    this.percent = -1;
  }

  /** frame: parent-relative frame. */
  update(frame: number, loop: boolean, delta: number) {
    let i = frame - this.start;
    const d = this.duration;
    if (d && (this.loop || loop)) i = ((i % d) + d) % d;
    const old = this.percent;
    if (i >= 0 && i <= d) {
      this.percent = d ? i / d : 1;
      this.render(i + this.clipStart, delta, this.percent >= old);
    } else if (i < 0 && old !== 0) {
      this.percent = 0;
      this.render(this.clipStart, delta, false);
    } else if (i > d && old !== 1) {
      this.percent = 1;
      this.render(this.clipEnd, delta, true);
    }
  }

  abstract render(frame: number, delta: number, forward: boolean): void;
}

function getBlock(data: Block[], frame: number) {
  for (let i = data.length - 1; i >= 0; i--) if (data[i].start <= frame) return data[i];
  return data[0];
}

class FramesClip extends Clip {
  constructor(
    json: ClipJSON,
    private data: Block[],
    private valueType: string,
    private target: Target,
  ) {
    super(json);
  }

  private frameAt(f: number) {
    const b = getBlock(this.data, f);
    const frames = b.frames ?? [];
    return toVec(frames[Math.max(0, Math.min(frames.length - 1, f - b.start))], this.valueType);
  }

  render(frame: number) {
    const lo = Math.floor(frame);
    const hi = Math.ceil(frame);
    const a = this.frameAt(lo);
    this.target.set(hi === lo ? a : lerp(a, this.frameAt(hi), frame - lo));
  }
}

class TweenClip extends Clip {
  constructor(
    json: ClipJSON,
    private data: Block[],
    private valueType: string,
    private target: Target,
  ) {
    super(json);
  }

  render(frame: number) {
    const b = getBlock(this.data, frame);
    const frames = b.frames ?? [];
    const dur = (b.end ?? b.start) - b.start;
    if (!dur || frames.length < 2) {
      this.target.set(toVec(frames[0], this.valueType));
      return;
    }
    const t = easeFunction(b.ease)(Math.max(0, Math.min(1, (frame - b.start) / dur)));
    const from = toVec(frames[0], this.valueType);
    const to = toVec(frames[frames.length - 1], this.valueType);
    this.target.set(lerp(from, to, t));
  }
}

class SetClip extends Clip {
  constructor(
    json: ClipJSON,
    private data: Block[],
    private valueType: string,
    private target: Target,
  ) {
    super(json);
  }

  render(frame: number) {
    this.target.set(toVec(getBlock(this.data, frame).value, this.valueType));
  }
}

class SpineClip extends Clip {
  readonly track: number;
  readonly sync: boolean;

  constructor(
    json: ClipJSON,
    private data: Block[],
    private node: SceneNode,
  ) {
    super(json);
    this.track = json.track ?? 0;
    this.sync = !!json.sync;
    // A synced clip owns the rig's clock, as in theirs.
    if (this.sync && node.spine) node.spine.frozen = true;
  }

  render(frame: number, delta: number, forward: boolean) {
    const sp = this.node.spine;
    if (!sp) return;
    const b = getBlock(this.data, frame);
    if (!b.animation || !sp.data.findAnimation(b.animation)) return;
    const state = sp.state;
    let a = ((frame - b.start) / TIMELINE_FPS) * state.timeScale;
    const synced = this.sync || !!b.sync;
    let entry = state.tracks[this.track];
    if (!(entry && entry.animation && entry.animation.name === b.animation && entry.loop === !!b.loop)) {
      state.data.defaultMix = b.mix ?? 0;
      entry = state.setAnimation(this.track, b.animation, !!b.loop);
      entry.trackTime = a + (b.time ?? 0);
    }
    if (!entry) return;
    if (synced) {
      entry.timeScale = 0;
      entry.trackTime = a + (b.time ?? 0);
      if (!forward) a = (((b.end ?? b.start) - frame) / TIMELINE_FPS) * state.timeScale;
      entry.mixTime = Math.min(a, b.mix ?? 0);
      if (this.sync) state.update(delta);
    } else {
      entry.timeScale = 1;
    }
  }
}

class SkinClip extends Clip {
  constructor(
    json: ClipJSON,
    private data: Block[],
    private node: SceneNode,
  ) {
    super(json);
  }

  render(frame: number) {
    const sp = this.node.spine;
    const skin = getBlock(this.data, frame).skin;
    if (!sp || !skin || sp.skeleton.skin?.name === skin) return;
    sp.skeleton.setSkinByName(skin);
    sp.skeleton.setSlotsToSetupPose();
  }
}

class GroupClip extends Clip {
  readonly clips: Clip[] = [];
  readonly cues: { frame: number; method: string }[];

  constructor(
    json: ClipJSON,
    find: (name: string) => SceneNode | null,
    private onCue: (cue: Cue) => void,
  ) {
    super(json);
    this.cues = json.cues ?? [];
    for (const c of json.clips ?? []) {
      const clip = makeClip(c, find, onCue);
      if (clip) this.clips.push(clip);
    }
    this.clipStart = this.clips.length ? Math.min(...this.clips.map((c) => c.clipStart)) : 0;
    this.clipEnd = this.clips.reduce((m, c) => Math.max(m, c.start + c.duration), 0);
  }

  reset() {
    super.reset();
    for (const c of this.clips) c.reset();
  }

  /** Fire cues crossed between two frames (parent-relative). */
  cross(from: number, to: number) {
    for (const cue of this.cues) {
      const f = cue.frame + this.start;
      if (from < f && to >= f) this.onCue({ ...cue, timeline: this.name });
    }
    for (const c of this.clips) if (c instanceof GroupClip) c.cross(from - this.start, to - this.start);
  }

  update(frame: number, loop: boolean, delta: number) {
    for (const c of this.clips) c.update(frame - this.start, loop || this.loop, delta);
  }

  render() {}
}

function makeClip(json: ClipJSON, find: (name: string) => SceneNode | null, onCue: (cue: Cue) => void): Clip | null {
  if (json.type === 1) return new GroupClip(json, find, onCue);
  const data = json.data ?? [];
  if (!data.length) return null;
  if (json.type === 4 || json.type === 6) {
    const node = find(json.name);
    if (!node?.spine) return null;
    return json.type === 4 ? new SpineClip(json, data, node) : new SkinClip(json, data, node);
  }
  const resolved = resolvePath(find, json.name);
  if (!resolved) return null;
  const vt = json.valueType ?? "f";
  if (json.type === 2) return new FramesClip(json, data, vt, resolved.target);
  if (json.type === 3) return new TweenClip(json, data, vt, resolved.target);
  if (json.type === 5) return new SetClip(json, data, vt, resolved.target);
  return null;
}

export type PlayOptions = {
  /** First frame (default 0). */
  start?: number;
  /** Last frame (default: the timeline's length). */
  end?: number;
  loop?: boolean;
  /** Speed multiplier (default 1). */
  speed?: number;
};

/** One playable timeline from a timeline.json. */
export class Timeline {
  readonly root: GroupClip;
  frame = 0;
  private from = 0;
  private to = 0;
  private loop = false;
  private speed = 1;
  private playing = false;
  private resolve: (() => void) | null = null;

  constructor(
    json: ClipJSON,
    find: (name: string) => SceneNode | null,
    onCue: (cue: Cue) => void,
  ) {
    this.root = new GroupClip(json, find, onCue);
  }

  get length() {
    return this.root.clipEnd;
  }

  get cues() {
    return this.root.cues;
  }

  get isPlaying() {
    return this.playing;
  }

  /** Play from start to end; resolves when it gets there (or is interrupted). */
  play(opts: PlayOptions = {}): Promise<void> {
    this.resolve?.();
    this.from = opts.start ?? 0;
    this.to = opts.end ?? this.length;
    this.loop = !!opts.loop;
    this.speed = opts.speed ?? 1;
    this.root.reset();
    this.frame = this.from;
    this.playing = true;
    this.root.update(this.frame, false, 0);
    return new Promise((res) => {
      this.resolve = res;
    });
  }

  stop() {
    this.playing = false;
    const r = this.resolve;
    this.resolve = null;
    r?.();
  }

  /** Jump to a frame and apply every clip there. */
  seek(frame: number) {
    this.frame = frame;
    this.root.update(frame, false, 0);
  }

  advance(dt: number) {
    if (!this.playing) return;
    const dir = this.to >= this.from ? 1 : -1;
    const prev = this.frame;
    let next = prev + dir * dt * TIMELINE_FPS * this.speed;
    let done = false;
    if ((dir > 0 && next >= this.to) || (dir < 0 && next <= this.to)) {
      if (this.loop) next = this.from + (next - this.to);
      else {
        next = this.to;
        done = true;
      }
    }
    this.frame = next;
    if (dir > 0) this.root.cross(prev, next);
    this.root.update(next, false, dt);
    if (done) this.stop();
  }
}

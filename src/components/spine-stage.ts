// The drawing side of SpineFigure: every figure on the page shares ONE hidden
// WebGL canvas. A figure is a plain 2D canvas; to draw it, the shared canvas
// renders the skeleton and the figure copies the result across. One context
// means shaders compile once, each rig's textures upload once, and there is no
// ~16-context cap to dodge, so figures no longer build a fresh context (a
// 10-30ms hitch each) every time they scroll back into view.
//
// This module pulls in spine-webgl, so spine-figure.tsx imports it lazily: the
// library stays out of every page's first load.

import {
  AnimationState,
  AnimationStateData,
  AtlasAttachmentLoader,
  BlendMode,
  GLTexture,
  ManagedWebGLRenderingContext,
  Matrix4,
  Physics,
  PolygonBatcher,
  Shader,
  Skeleton,
  SkeletonJson,
  SkeletonRenderer,
  TextureAtlas,
  Vector2,
  type SkeletonData,
} from "@esotericsoftware/spine-webgl";
import { createSway, type SwayConfig } from "@/lib/spine-sway";

/**
 * Animation names by track; null leaves a track empty. "a>b" plays a once,
 * then loops b.
 */
export type Tracks = (string | null)[];
export type Box = { x: number; y: number; w: number; h: number };
type RigJson = {
  skeleton: { spine?: string };
  bones: { transform?: string; inherit?: string }[];
  extra?: Record<string, SwayConfig>;
};
type RigFiles = { json: RigJson; atlas: string; images: Map<string, HTMLImageElement> };

/* ---------------- loading ---------------- */

const files = new Map<string, Promise<RigFiles>>();

/**
 * Load and decode an atlas page. Decoding here, off the main thread, means the
 * texture upload later does not decode the PNG itself mid-scroll.
 */
async function loadImage(src: string) {
  const img = new Image();
  img.src = src;
  try {
    await img.decode();
  } catch {
    throw new Error(`image ${src}`);
  }
  return img;
}

/** Fetch a rig's files once per page, however many figures use it. */
function loadFiles(rig: string) {
  let p = files.get(rig);
  if (!p) {
    const dir = rig.slice(0, rig.lastIndexOf("/") + 1);
    p = (async () => {
      const [json, atlas] = await Promise.all([
        fetch(`${rig}.json`).then((r) => r.json() as Promise<RigJson>),
        fetch(`${rig}.atlas`).then((r) => r.text()),
      ]);
      // Spine 4.1 exports call bone inheritance "transform"; 4.2 reads "inherit".
      if (/^4\.[01](\D|$)/.test(json.skeleton.spine ?? ""))
        for (const b of json.bones) if (b.transform && !b.inherit) b.inherit = b.transform;
      const pages = new TextureAtlas(atlas).pages.map((page) => page.name);
      const images = new Map<string, HTMLImageElement>();
      await Promise.all(pages.map(async (name) => images.set(name, await loadImage(dir + name))));
      return { json, atlas, images };
    })();
    files.set(rig, p);
    p.catch(() => files.delete(rig));
  }
  return p;
}

/* ---------------- the task queue and the clock ---------------- */

/**
 * Heavy steps (a texture upload, parsing a rig, measuring the frame) wait
 * their turn here and run a few milliseconds' worth per frame, so a row of
 * figures scrolling into view starts over several frames, not in one hitch.
 */
const tasks: (() => void)[] = [];
let pumping = 0;

function pump() {
  pumping = 0;
  const start = performance.now();
  do {
    try {
      tasks.shift()?.();
    } catch (err) {
      console.error(err);
    }
  } while (tasks.length && performance.now() - start < 6);
  if (tasks.length) pumping = requestAnimationFrame(pump);
}

/** Queue a heavy step; returns a function that takes it back out. */
export function enqueue(task: () => void) {
  tasks.push(task);
  if (!pumping) pumping = requestAnimationFrame(pump);
  return () => {
    const i = tasks.indexOf(task);
    if (i >= 0) tasks.splice(i, 1);
  };
}

/**
 * One clock for every figure. Laptops and desktops animate at 60fps; phones
 * step at 30fps, each figure on its own offset, so only some of them do work
 * in any one frame and the page keeps scrolling at full speed.
 */
const FIGURE_FPS =
  typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches ? 30 : 60;
const FRAME_MS = 1000 / FIGURE_FPS;
/** Refreshes land a little early or late; without slack a frame due now waits for the next one. */
const SLACK_MS = 2;
const running = new Set<Figure>();
let clock = 0;

function tickAll(now: number) {
  clock = 0;
  for (const figure of running) figure.tick(now);
  if (running.size) clock = requestAnimationFrame(tickAll);
}

/* ---------------- the shared WebGL stage ---------------- */

class Stage {
  readonly canvas = document.createElement("canvas");
  readonly ctx: ManagedWebGLRenderingContext;
  readonly gl: WebGLRenderingContext;
  readonly shader: Shader;
  readonly batcher: PolygonBatcher;
  readonly renderer: SkeletonRenderer;
  /** Every live figure, to redraw after a lost context comes back. */
  readonly figures = new Set<Figure>();
  /** Parsed rigs with their textures uploaded, kept for the page's lifetime. */
  private rigs = new Map<string, SkeletonData>();
  private lost = false;

  constructor() {
    this.canvas.width = this.canvas.height = 1;
    // A premultiplied canvas: normal blending already writes premultiplied
    // colour, so the figure composites cleanly over the page.
    this.ctx = new ManagedWebGLRenderingContext(this.canvas, {
      alpha: true,
      premultipliedAlpha: true,
      antialias: true,
    });
    this.gl = this.ctx.gl;
    if (!this.gl) throw new Error("spine: no WebGL");
    this.shader = Shader.newTwoColoredTextured(this.ctx);
    this.batcher = new PolygonBatcher(this.ctx, true);
    const setBlend = this.batcher.setBlendMode.bind(this.batcher);
    // Additive and screen glows add light but must not write alpha, or they
    // would paint their black backing onto the page.
    this.batcher.setBlendMode = (mode: BlendMode, pma: boolean) => {
      setBlend(mode, pma);
      this.gl.colorMask(true, true, true, mode !== BlendMode.Additive && mode !== BlendMode.Screen);
    };
    this.renderer = new SkeletonRenderer(this.ctx, true);
    this.renderer.premultipliedAlpha = false;
    // spine-webgl re-creates its textures, shaders and buffers itself once the
    // context is back; all that is left is to paint the figures again.
    this.canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      this.lost = true;
    });
    this.canvas.addEventListener("webglcontextrestored", () => {
      this.lost = false;
      for (const f of this.figures) f.draw();
    });
  }

  /** A rig's skeleton data, uploading its textures the first time. */
  rig(rig: string, { json, atlas: atlasText, images }: RigFiles) {
    let data = this.rigs.get(rig);
    if (!data) {
      const atlas = new TextureAtlas(atlasText);
      for (const page of atlas.pages) page.setTexture(new GLTexture(this.ctx, images.get(page.name)!));
      data = new SkeletonJson(new AtlasAttachmentLoader(atlas)).readSkeletonData(json);
      this.rigs.set(rig, data);
    }
    return data;
  }

  /**
   * Draw a skeleton into the bottom-left w x h of the shared canvas and copy
   * it onto the figure's own canvas.
   */
  paint(target: CanvasRenderingContext2D, w: number, h: number, mvp: Matrix4, skeleton: Skeleton) {
    if (this.lost) return;
    const c = this.canvas;
    // Grow only: resizing clears and reallocates the buffer.
    if (c.width < w || c.height < h) {
      c.width = Math.max(c.width, w);
      c.height = Math.max(c.height, h);
    }
    const gl = this.gl;
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    this.shader.bind();
    this.shader.setUniformi(Shader.SAMPLER, 0);
    this.shader.setUniform4x4f(Shader.MVP_MATRIX, mvp.values);
    this.batcher.begin(this.shader);
    this.renderer.draw(this.batcher, skeleton);
    this.batcher.end();
    this.shader.unbind();
    gl.colorMask(true, true, true, true);
    // GL's origin is the bottom-left corner; the canvas image's is the top-left.
    target.clearRect(0, 0, w, h);
    target.drawImage(c, 0, c.height - h, w, h, 0, 0, w, h);
  }
}

let stage: Stage | null | undefined;

/** The shared stage, or null when WebGL is unavailable. */
function getStage() {
  if (stage === undefined) {
    try {
      stage = new Stage();
    } catch {
      stage = null;
    }
  }
  return stage;
}

/* ---------------- one figure ---------------- */

/** Measured frames, by rig and options, so a figure that comes back skips the sweep. */
const boxes = new Map<string, Box>();

export type FigureOptions = {
  skin?: string;
  hide?: string[];
  poses: Tracks[];
  box?: Box;
  timeScale: number;
  align: "bottom" | "center";
};

export class Figure {
  private stage: Stage;
  private target: CanvasRenderingContext2D;
  private mvp = new Matrix4();
  private skeleton!: Skeleton;
  private state!: AnimationState;
  private sway: ((track: string, t: number) => void) | null = null;
  private box: Box = { x: 0, y: 0, w: 1, h: 1 };
  private time = 0;
  private last = 0;
  private next = 0;
  private visible = false;
  private ready = false;
  private disposed = false;
  private current: Tracks = [];
  private muted: string[] = [];
  private reduce: boolean;
  /** The canvas's size in device pixels, measured on resize, not every frame. */
  private size = { w: 1, h: 1 };

  /** Throws when there is no WebGL; the caller leaves the figure empty. */
  constructor(
    readonly canvas: HTMLCanvasElement,
    private opts: FigureOptions,
  ) {
    const s = getStage();
    const target = canvas.getContext("2d");
    if (!s || !target) throw new Error("spine: no WebGL");
    this.stage = s;
    this.target = target;
    this.reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    s.figures.add(this);
  }

  async load(rig: string, tracks: Tracks) {
    const files = await loadFiles(rig);
    // Each heavy step runs inside its queued turn, not after it, so two
    // figures never build in the same frame.
    enqueue(() => this.disposed || this.build(rig, files, tracks));
  }

  private build(rig: string, files: RigFiles, tracks: Tracks) {
    const data = this.stage.rig(rig, files);
    this.skeleton = new Skeleton(data);
    if (this.opts.skin) {
      this.skeleton.setSkinByName(this.opts.skin);
      this.skeleton.setSlotsToSetupPose();
    }
    this.skeleton.updateWorldTransform(Physics.pose);
    this.sway = createSway(files.json, this.skeleton);
    const stateData = new AnimationStateData(data);
    stateData.defaultMix = 0.25;
    this.state = new AnimationState(stateData);
    this.state.timeScale = this.opts.timeScale;
    const poses = [tracks, ...this.opts.poses];
    const key = JSON.stringify([rig, this.opts.skin, this.opts.hide, poses]);
    const box = this.opts.box ?? boxes.get(key);
    if (box) return this.begin(tracks, box);
    // Measuring takes a turn of its own.
    enqueue(() => {
      if (this.disposed) return;
      const swept = this.sweep(poses);
      boxes.set(key, swept);
      this.begin(tracks, swept);
    });
  }

  /** Show the first frame and start animating. */
  private begin(tracks: Tracks, box: Box) {
    this.box = box;
    this.setTracks(tracks, true);
    // Settle into the pose before the first frame is shown.
    this.step(this.reduce ? 0.6 : 0.05);
    this.ready = true;
    this.draw();
    this.loop();
  }

  /** The area the figure covers across a few seconds of each pose. */
  private sweep(poses: Tracks[]): Box {
    const off = new Vector2();
    const size = new Vector2();
    const tmp: number[] = [];
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const pose of poses) {
      this.state.clearTracks();
      this.skeleton.setToSetupPose();
      this.apply(pose);
      for (let i = 0; i <= 30; i++) {
        this.state.update(i ? 0.1 : 0);
        this.state.apply(this.skeleton);
        this.skeleton.updateWorldTransform(Physics.pose);
        this.hideSlots();
        this.skeleton.getBounds(off, size, tmp);
        if (!Number.isFinite(off.x) || size.x <= 0) continue;
        x0 = Math.min(x0, off.x);
        y0 = Math.min(y0, off.y);
        x1 = Math.max(x1, off.x + size.x);
        y1 = Math.max(y1, off.y + size.y);
      }
    }
    this.state.clearTracks();
    this.skeleton.setToSetupPose();
    this.current = [];
    if (!Number.isFinite(x0)) return { x: -100, y: 0, w: 200, h: 200 };
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }

  private has(name: string) {
    return name.split(">").every((part) => !!this.skeleton.data.findAnimation(part));
  }

  /** Start a track: "a" loops a; "a>b" plays a once and then loops b. */
  private start(track: number, name: string) {
    const [first, then] = name.split(">");
    const entry = this.state.setAnimation(track, first, !then);
    if (then) this.state.addAnimation(track, then, true, 0);
    return entry;
  }

  private apply(tracks: Tracks) {
    tracks.forEach((name, i) => {
      if (name && this.has(name)) this.start(i, name);
    });
  }

  private hideSlots() {
    for (const name of this.opts.hide ?? []) {
      const slot = this.skeleton.findSlot(name);
      if (slot) slot.setAttachment(null);
    }
  }

  /** Empty these slots for now; unlike `hide`, they still count for the frame. */
  setMuted(names: string[]) {
    const before = this.muted;
    this.muted = names;
    if (!this.skeleton) return;
    for (const name of before) {
      if (names.includes(name)) continue;
      const slot = this.skeleton.findSlot(name);
      const setup = slot?.data.attachmentName;
      if (slot && setup) slot.setAttachment(this.skeleton.getAttachment(slot.data.index, setup));
    }
    this.muteSlots();
    if (!this.visible || this.reduce) this.draw();
  }

  private muteSlots() {
    for (const name of this.muted) this.skeleton.findSlot(name)?.setAttachment(null);
  }

  setTracks(tracks: Tracks, immediate = false) {
    if (!this.state) return;
    const n = Math.max(tracks.length, this.current.length);
    for (let i = 0; i < n; i++) {
      const name = tracks[i] ?? null;
      if (name === (this.current[i] ?? null)) continue;
      if (name && this.has(name)) {
        const entry = this.start(i, name);
        if (immediate) entry.mixDuration = 0;
      } else {
        this.state.setEmptyAnimation(i, immediate ? 0 : 0.25);
      }
    }
    this.current = [...tracks];
    if (this.ready && this.reduce) {
      this.step(0.6);
      this.draw();
    }
  }

  setVisible(visible: boolean) {
    this.visible = visible;
    this.loop();
  }

  private loop() {
    if (running.has(this) || !this.ready || this.reduce || !this.visible || this.disposed) return;
    this.last = performance.now();
    this.next = this.last + Math.random() * FRAME_MS;
    running.add(this);
    if (!clock) clock = requestAnimationFrame(tickAll);
  }

  /** Called by the shared clock every frame; steps when this figure is due. */
  tick(now: number) {
    if (!this.visible || this.disposed || document.hidden) {
      running.delete(this);
      return;
    }
    if (now < this.next - SLACK_MS) return;
    // Keep to the schedule; after a stall, start it again from now.
    this.next += FRAME_MS;
    if (this.next < now) this.next = now + FRAME_MS;
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    this.step(dt);
    this.draw();
  }

  resume() {
    this.loop();
  }

  private step(dt: number) {
    this.time += dt;
    this.state.update(dt);
    this.state.apply(this.skeleton);
    this.skeleton.update(dt);
    if (this.sway) {
      const top = this.state.tracks[0]?.animation?.name ?? "";
      this.sway(top, this.time * this.state.timeScale);
    }
    this.skeleton.updateWorldTransform(Physics.update);
    this.hideSlots();
    this.muteSlots();
  }

  /** Measure the canvas; called when it is created and when it resizes. */
  measure() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.size = {
      w: Math.max(1, Math.round(this.canvas.clientWidth * dpr)),
      h: Math.max(1, Math.round(this.canvas.clientHeight * dpr)),
    };
    this.draw();
  }

  draw() {
    if (!this.ready || this.disposed) return;
    const c = this.canvas;
    const { w, h } = this.size;
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
    // Fit the swept box inside the canvas, centred, resting on the bottom.
    const b = this.box;
    const scale = Math.min(w / b.w, h / b.h);
    const vw = w / scale;
    const vh = h / scale;
    const x = b.x + b.w / 2 - vw / 2;
    const y = this.opts.align === "bottom" ? b.y : b.y + b.h / 2 - vh / 2;
    this.mvp.ortho2d(x, y, vw, vh);
    this.stage.paint(this.target, w, h, this.mvp, this.skeleton);
  }

  dispose() {
    this.disposed = true;
    running.delete(this);
    this.stage.figures.delete(this);
  }
}

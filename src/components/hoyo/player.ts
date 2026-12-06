// mountHoyoScene: draws one exported HoYoverse event scene (scripts/hoyo-export.cjs)
// on a single WebGL canvas with the event's own perspective camera, scene graph,
// Spine rigs, shaders and timeline. Framework free; see hoyo-scene.tsx for React.

import {
  AnimationState,
  AnimationStateData,
  AssetManager,
  AtlasAttachmentLoader,
  ManagedWebGLRenderingContext,
  MeshAttachment,
  Physics,
  RegionAttachment,
  Skeleton,
  SkeletonJson,
  TextureFilter,
  type GLTexture,
  type SkeletonData,
  type TextureAtlas,
  type TrackEntry,
} from "@esotericsoftware/spine-webgl";
import "./builtins";
import type { GL } from "./gl";
import { invert, mat4, multiply, perspective, rng, transform4 } from "./math";
import { SceneNode } from "./node";
import { getMaterial, getModifier } from "./registry";
import { Timeline, type ClipJSON, type Cue, type PlayOptions, type TimelineJSON } from "./timeline";
import type { DrawContext, HoyoContext, SceneFile, SpineInstance } from "./types";

export type FitMode = "cover" | "contain" | "width" | "height";

/** A point on the z = 0 design plane (world units, origin at the centre, y up). */
export type FocusPoint = { x: number; y: number };

export type HoyoOptions = {
  /** Folder written by hoyo-export, e.g. "/hoyo/shrine/". */
  src: string;
  /** How the event's design frame (uiWidth x uiHeight) fills the container. Default "cover". */
  fit?: FitMode;
  /**
   * Which part of the design frame stays in view when "cover" crops it. A point,
   * or a function of the container size (CSS px) for per-aspect framing; it may
   * also return a zoom (> 1 crops further in).
   */
  focus?: FocusPoint | ((width: number, height: number) => FocusPoint & { zoom?: number });
  /** Extra zoom on top of the fit. Default 1. */
  zoom?: number;
  /** Cap on devicePixelRatio. Default 2. */
  maxPixelRatio?: number;
  /**
   * Cap on frames drawn per second, e.g. 30 for a backdrop; by default every
   * display refresh (120 a second on many laptops and phones).
   */
  maxFps?: number;
  /** Multisample the canvas. Default true; textured quads gain little from it. */
  antialias?: boolean;
  /** Clear colour (0..1 rgb). Default black. */
  background?: [number, number, number];
  /** Root timeline name in timeline.json (default: its first key); false for none. */
  timeline?: string | false;
  /**
   * What to play once loaded. Default: frame 0 to the first cue (the event holds
   * there until tapped), or the whole timeline when it has no cues. false = nothing.
   */
  autoplay?: PlayOptions | boolean;
  /** wiggle_roty_posxz sway: "idle" (as in the event), "pointer" (idle plus a gentle lean toward the pointer), "none". */
  sway?: "idle" | "pointer" | "none";
  /** Draw one frame and stop (reduced motion). frame = timeline frame, time = seconds of Spine idle to apply. */
  still?: boolean | { frame?: number; time?: number };
  /** Pause while the tab is hidden or the canvas is off screen. Default true. */
  autoPause?: boolean;
  /** Seed for particle layouts. */
  seed?: number;
};

export type ScreenRect = { x: number; y: number; width: number; height: number };

export type HoyoEvents = {
  ready: () => void;
  cue: (cue: Cue) => void;
  frame: (frame: number) => void;
  error: (err: unknown) => void;
};

export interface HoyoPlayer {
  readonly canvas: HTMLCanvasElement;
  /** Resolves when everything is loaded and the first frame is drawn. */
  readonly ready: Promise<void>;
  readonly timeline: Timeline | null;
  /** Play a frame range of the root timeline. */
  play(opts?: PlayOptions): Promise<void>;
  /** Jump the timeline to a frame. */
  seek(frame: number): void;
  setPaused(paused: boolean): void;
  readonly paused: boolean;
  /** Find a scene node by name. */
  node(name: string): SceneNode | null;
  /** Show or hide a node. */
  setVisible(name: string, visible: boolean): void;
  /** Play a Spine animation on a node; returns the track entry. */
  playAnimation(
    name: string,
    animation: string,
    opts?: { track?: number; loop?: boolean; mix?: number; then?: string; thenLoop?: boolean },
  ): TrackEntry | null;
  /**
   * Bounds of a node on screen, in CSS px relative to the container. For Spine
   * nodes, pass slot names (or a test) to measure just those attachments, e.g.
   * the 签 in a rig. visibleOnly skips slots whose alpha is 0.
   */
  screenBounds(
    name: string,
    opts?: { slots?: string[] | ((slot: string) => boolean); visibleOnly?: boolean; pad?: number },
  ): ScreenRect | null;
  /** Is a client-space point inside screenBounds(name, opts)? */
  hitTest(
    clientX: number,
    clientY: number,
    name: string,
    opts?: { slots?: string[] | ((slot: string) => boolean); visibleOnly?: boolean; pad?: number },
  ): boolean;
  /** Lean toward a point, x and y in -1..1 (only with sway "pointer"; set automatically from pointer moves). */
  setPointer(x: number, y: number): void;
  on<K extends keyof HoyoEvents>(event: K, fn: HoyoEvents[K]): () => void;
  /** Re-measure the container (called automatically on resize). */
  resize(): void;
  dispose(): void;
}

const DEFAULT_RIG_MIX = 0;

export function mountHoyoScene(container: HTMLElement, options: HoyoOptions): HoyoPlayer {
  return new Player(container, options);
}

class Player implements HoyoPlayer {
  readonly canvas: HTMLCanvasElement;
  readonly ready: Promise<void>;
  timeline: Timeline | null = null;
  paused = false;

  private opts: HoyoOptions;
  private src: string;
  private spineContext: ManagedWebGLRenderingContext;
  private gl: GL;
  private assets: AssetManager;
  private scene: SceneFile | null = null;
  private root: SceneNode | null = null;
  private nodes: SceneNode[] = [];
  private spines: SceneNode[] = [];
  private ctx: HoyoContext | null = null;
  private sharedMap = new Map<string, unknown>();
  private listeners = new Map<string, Set<(...args: never[]) => void>>();
  private raf = 0;
  private last = 0;
  private disposed = false;
  private offscreen = false;
  private hidden = false;
  private loaded = false;
  private time = 0;
  private cssW = 1;
  private cssH = 1;
  private pointerTarget = { x: 0, y: 0, active: false };
  private cleanup: (() => void)[] = [];

  // Camera.
  private proj = mat4();
  private baseProj = mat4();
  private view = mat4();
  private viewProj = mat4();
  private camPos: [number, number, number] = [0, 0, 1920];
  private tmpMV = mat4();
  private tmpMVP = mat4();
  private tmp4 = [0, 0, 0, 0];
  private tmpBounds = mat4();
  private tmpVerts = new Array<number>(2048);
  /** Scratch list of the nodes draw() visits, reused every frame. */
  private topLevel: SceneNode[] = [];

  constructor(
    private container: HTMLElement,
    options: HoyoOptions,
  ) {
    this.opts = options;
    this.src = options.src.endsWith("/") ? options.src : `${options.src}/`;
    const canvas = document.createElement("canvas");
    canvas.style.display = "block";
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.touchAction = "manipulation";
    container.appendChild(canvas);
    this.canvas = canvas;
    this.spineContext = new ManagedWebGLRenderingContext(canvas, {
      alpha: false,
      antialias: options.antialias ?? true,
      depth: true,
      premultipliedAlpha: false,
      preserveDrawingBuffer: false,
      powerPreference: "default",
    });
    this.gl = this.spineContext.gl;
    this.assets = new AssetManager(this.spineContext, this.src);
    this.ready = this.load().catch((err) => {
      this.emit("error", err);
      throw err;
    });
    this.ready.catch(() => {});
  }

  /* ---------------- loading ---------------- */

  private async load() {
    const [scene, timeline] = await Promise.all([
      fetchJson<SceneFile>(`${this.src}scene.json`),
      fetchJson<TimelineJSON>(`${this.src}timeline.json`).catch(() => null),
    ]);
    if (this.disposed) return;
    this.scene = scene;

    for (const path of Object.values(scene.textures)) this.assets.loadTexture(path);
    for (const prefix of Object.values(scene.rigs)) {
      this.assets.loadTextureAtlas(`${prefix}.atlas`);
      this.assets.loadJson(`${prefix}.json`);
    }
    await this.assets.loadAll();
    if (this.disposed) return;

    const textures = new Map<string, GLTexture>();
    for (const [id, path] of Object.entries(scene.textures)) {
      const tex = this.assets.require(path) as GLTexture;
      // three.js textures mipmap by default; WebGL1 can only mipmap powers of two.
      const img = tex.getImage() as { width: number; height: number };
      const pot = isPow2(img.width) && isPow2(img.height);
      if (this.webgl2 || pot) tex.setFilters(TextureFilter.MipMapLinearLinear, TextureFilter.Linear);
      textures.set(id, tex);
    }

    const rand = rng(this.opts.seed ?? 20260928);
    const shared = this.sharedMap;
    this.ctx = {
      gl: this.gl,
      webgl2: this.webgl2,
      spineContext: this.spineContext,
      scene,
      textures,
      shared<T>(key: string, create: () => T): T {
        if (!shared.has(key)) shared.set(key, create());
        return shared.get(key) as T;
      },
      random: rand,
      globals: { time: 0, delta: 0 },
      pointer: { x: 0, y: 0, active: false },
      sway: this.opts.sway ?? "idle",
      find: (name) => this.node(name),
      drawChildren: (node, frame) => {
        const sub: SceneNode[] = [];
        (node as SceneNode).traverse((n) => {
          if (n !== node && n.renderable && n.shown && !ownedBelow(n, node as SceneNode)) sub.push(n);
        });
        this.drawNodes(sub, { ...frame, modelView: mat4(), mvp: mat4() });
      },
    };

    // Build the tree.
    const root = new SceneNode({ type: 0, name: "__root", children: scene.children }, scene);
    const build = (parent: SceneNode) => {
      for (const spec of parent.spec.children ?? []) {
        const n = new SceneNode(spec, scene);
        n.parent = parent;
        n.index = this.nodes.length;
        this.nodes.push(n);
        parent.children.push(n);
        build(n);
      }
    };
    build(root);
    this.root = root;

    // Spine rigs.
    const rigData = new Map<string, SkeletonData>();
    for (const n of this.nodes) {
      if (n.type !== 3 || !n.spec.spine) continue;
      const sp = n.spec.spine;
      const prefix = scene.rigs[sp.id];
      if (!prefix) continue;
      let data = rigData.get(sp.id);
      if (!data) {
        const atlas = this.assets.require(`${prefix}.atlas`) as TextureAtlas;
        data = new SkeletonJson(new AtlasAttachmentLoader(atlas)).readSkeletonData(
          this.assets.require(`${prefix}.json`),
        );
        rigData.set(sp.id, data);
      }
      n.spine = this.createSpine(sp.id, data, n);
      this.spines.push(n);
    }

    // Materials and modifiers.
    this.buildRenderables();
    for (const n of this.nodes) {
      for (const m of n.spec.modifier ?? []) {
        const factory = getModifier(m.id);
        if (!factory) {
          warnOnce(`modifier ${m.id} (node ${n.name}) is not supported yet`);
          continue;
        }
        const inst = factory(this.ctx, n, m.data ?? {});
        if (inst) n.modifiers.push(inst);
      }
    }

    // Timeline.
    if (timeline && this.opts.timeline !== false) {
      const key = typeof this.opts.timeline === "string" ? this.opts.timeline : Object.keys(timeline)[0];
      const json: ClipJSON | undefined = timeline[key];
      if (json) this.timeline = new Timeline(json, (name) => this.node(name), (cue) => this.emit("cue", cue));
    }

    // Camera from the scene.
    const cam = scene.camera?.[0];
    const c = cam?.camera ?? { fov: 46.8961, near: 10, far: 20000 };
    const p = cam?.position ?? [0, 0, 1920];
    this.camPos = [p[0], p[1], p[2]];
    perspective(
      this.baseProj,
      c.fov ?? 50,
      scene.sceneConfig.uiWidth / scene.sceneConfig.uiHeight,
      c.near ?? 10,
      c.far ?? 20000,
    );
    const camWorld = mat4();
    camWorld[12] = p[0];
    camWorld[13] = p[1];
    camWorld[14] = p[2];
    invert(this.view, camWorld);

    this.attachListeners();
    this.loaded = true;
    this.resize();

    const still = this.opts.still;
    if (still) {
      const s = typeof still === "object" ? still : {};
      const frame = s.frame ?? this.defaultRange().end ?? 0;
      if (this.timeline) this.timeline.seek(frame);
      this.step(s.time ?? 1.5, true);
      this.draw();
      this.emit("ready");
      return;
    }

    if (this.timeline && this.opts.autoplay !== false) {
      const range = typeof this.opts.autoplay === "object" ? this.opts.autoplay : this.defaultRange();
      void this.timeline.play(range);
    }
    this.step(0, false);
    this.draw();
    this.emit("ready");
    this.start();
  }

  private get webgl2() {
    return typeof WebGL2RenderingContext !== "undefined" && this.gl instanceof WebGL2RenderingContext;
  }

  private defaultRange(): PlayOptions {
    const t = this.timeline;
    if (!t) return {};
    const firstCue = t.cues.length ? Math.min(...t.cues.map((c) => c.frame)) : undefined;
    return { start: 0, end: firstCue ?? t.length };
  }

  private createSpine(rig: string, data: SkeletonData, n: SceneNode): SpineInstance {
    const sp = n.spec.spine!;
    const skeleton = new Skeleton(data);
    const stateData = new AnimationStateData(data);
    stateData.defaultMix = DEFAULT_RIG_MIX;
    const state = new AnimationState(stateData);
    try {
      const first = sp.defaultAnimation || data.animations[0]?.name;
      if (first) state.setAnimation(0, first, !sp.playOnce);
      if (sp.skin) skeleton.setSkinByName(sp.skin);
      else if (data.skins.length > 1) skeleton.setSkin(data.skins[1]);
      skeleton.setSlotsToSetupPose();
      for (const o of sp.otherAnimation ?? []) {
        if (data.findAnimation(o.animation)) state.setAnimation(o.track, o.animation, true);
      }
    } catch (err) {
      console.error(`hoyo: spine setup for ${n.name}`, err);
    }
    if (sp.trackOffset && state.tracks[0]) state.tracks[0].trackTime += this.ctx!.random() * sp.trackOffset;
    if (sp.timeScale) state.timeScale = sp.timeScale;
    const inst: SpineInstance = { rig, data, skeleton, state, frozen: false };
    state.apply(skeleton);
    skeleton.updateWorldTransform(Physics.update);
    return inst;
  }

  private buildRenderables() {
    for (const n of this.nodes) {
      n.renderable?.dispose?.();
      n.renderable = null;
      const mat = n.material;
      if (!mat || (n.type !== 1 && n.type !== 3 && n.type !== 4)) continue;
      const factory = getMaterial(mat.id);
      if (!factory) {
        warnOnce(`material ${mat.id} (node ${n.name}) is not supported yet`);
        continue;
      }
      try {
        n.renderable = factory(this.ctx!, n);
      } catch (err) {
        console.error(`hoyo: material ${mat.id} for ${n.name}`, err);
      }
    }
  }

  /* ---------------- loop ---------------- */

  private start() {
    if (this.raf || this.disposed || this.paused || this.hidden || this.offscreen || !this.loaded) return;
    if (this.opts.still) return;
    this.last = performance.now();
    const minMs = this.opts.maxFps ? 1000 / this.opts.maxFps : 0;
    // The event clamps its clock to 1/30s, so a dropped frame slows things
    // down instead of skipping; a capped loop allows a frame and a half.
    const maxDt = Math.max(1 / 30, (1.5 * minMs) / 1000);
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop);
      // Skip refreshes that come sooner than the cap (with a little slack
      // for timer jitter, so 30fps on a 60Hz screen is every other frame).
      if (now - this.last < minMs - 2) return;
      const dt = Math.min(maxDt, Math.max(0, (now - this.last) / 1000));
      this.last = now;
      this.step(dt, true);
      this.draw();
    };
    this.raf = requestAnimationFrame(loop);
  }

  private stop() {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  private step(dt: number, advance: boolean) {
    const ctx = this.ctx!;
    this.time = (this.time + dt) % 1e4;
    ctx.globals.time = this.time;
    ctx.globals.delta = dt;

    // Pointer, smoothed.
    const pt = this.pointerTarget;
    const k = 1 - Math.exp(-dt * 3);
    ctx.pointer.x += ((pt.active ? pt.x : 0) - ctx.pointer.x) * k;
    ctx.pointer.y += ((pt.active ? pt.y : 0) - ctx.pointer.y) * k;
    ctx.pointer.active = pt.active;

    if (advance) this.timeline?.advance(dt);
    for (const n of this.nodes) for (const m of n.modifiers) m.update(dt, ctx);

    for (const n of this.spines) {
      const sp = n.spine!;
      if (!sp.frozen) sp.state.update(dt);
      sp.state.apply(sp.skeleton);
      sp.skeleton.update(dt);
      sp.skeleton.updateWorldTransform(Physics.update);
    }
    this.root!.updateWorld(null);
    if (advance && this.timeline) this.emit("frame", this.timeline.frame);
  }

  private draw() {
    if (!this.loaded || this.disposed) return;
    const gl = this.gl;
    const bg = this.opts.background ?? [0, 0, 0];
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.depthMask(true);
    gl.clearColor(bg[0], bg[1], bg[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.CULL_FACE);

    const frame: DrawContext = {
      gl,
      projection: this.proj,
      view: this.view,
      viewProjection: this.viewProj,
      modelView: this.tmpMV,
      mvp: this.tmpMVP,
      cameraPosition: this.camPos,
      time: this.time,
      delta: (this.ctx!.globals.delta as number) ?? 0,
      width: this.canvas.width,
      height: this.canvas.height,
      globals: this.ctx!.globals,
    };
    // Children of a container that draws them itself (into a texture) are
    // skipped here. Reuses one array, so the loop allocates nothing per frame.
    const top = this.topLevel;
    top.length = 0;
    for (const n of this.nodes) if (n.renderable && n.shown && !ownedBelow(n, null)) top.push(n);
    this.drawNodes(top, frame);
  }

  /** three.js transparent sort (renderOrder, then far to near, then creation order), then draw. */
  private drawNodes(nodes: SceneNode[], frame: DrawContext) {
    for (const n of nodes) {
      const w = n.world;
      const c = transform4(frame.viewProjection, w[12], w[13], w[14], this.tmp4);
      n.depth = c[2] / c[3];
    }
    // Sorts in place: both callers pass a list built for this draw.
    nodes.sort((a, b) => a.renderOrder - b.renderOrder || b.depth - a.depth || a.index - b.index);
    for (const n of nodes) {
      multiply(frame.modelView, frame.view, n.world);
      multiply(frame.mvp, frame.viewProjection, n.world);
      try {
        n.renderable!.draw(n, frame);
      } catch (err) {
        warnOnce(`draw ${n.name}: ${(err as Error).message}`);
      }
    }
  }

  /* ---------------- camera fit ---------------- */

  resize() {
    if (!this.loaded || this.disposed) return;
    const rect = this.container.getBoundingClientRect();
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    this.cssW = w;
    this.cssH = h;
    const dpr = Math.min(this.opts.maxPixelRatio ?? 2, window.devicePixelRatio || 1);
    const bw = Math.max(1, Math.round(w * dpr));
    const bh = Math.max(1, Math.round(h * dpr));
    if (this.canvas.width !== bw || this.canvas.height !== bh) {
      this.canvas.width = bw;
      this.canvas.height = bh;
    }

    const W = this.scene!.sceneConfig.uiWidth;
    const H = this.scene!.sceneConfig.uiHeight;
    const fit = this.opts.fit ?? "cover";
    let k =
      fit === "contain"
        ? Math.min(w / W, h / H)
        : fit === "width"
          ? w / W
          : fit === "height"
            ? h / H
            : Math.max(w / W, h / H);
    const f = typeof this.opts.focus === "function" ? this.opts.focus(w, h) : (this.opts.focus ?? { x: 0, y: 0 });
    const zoom = (this.opts.zoom ?? 1) * ((f as { zoom?: number }).zoom ?? 1);
    k *= zoom;
    // Visible world size and centre; when cropping, keep the view inside the frame.
    const vw = w / k;
    const vh = h / k;
    const clamp = (c: number, view: number, size: number) =>
      view >= size ? 0 : Math.max(-size / 2 + view / 2, Math.min(size / 2 - view / 2, c));
    const cx = clamp(f.x, vw, W);
    const cy = clamp(f.y, vh, H);
    // Post-projection scale/offset (like three's setViewOffset) so the
    // perspective, and so the parallax, stays exactly the event's.
    const post = mat4();
    post[0] = (W * k) / w;
    post[5] = (H * k) / h;
    post[12] = (-2 * cx * k) / w;
    post[13] = (-2 * cy * k) / h;
    multiply(this.proj, post, this.baseProj);
    multiply(this.viewProj, this.proj, this.view);
    // Draw now, even mid-loop: resizing the canvas wipes it, and waiting for
    // the next frame would show that blank (black) buffer. On phones the
    // address bar slides in and out while scrolling and resizes every frame,
    // which made the backdrop flicker black.
    this.draw();
  }

  /* ---------------- events and input ---------------- */

  private attachListeners() {
    const ro = new ResizeObserver(() => this.resize());
    ro.observe(this.container);
    this.cleanup.push(() => ro.disconnect());

    if (this.opts.autoPause !== false) {
      const io = new IntersectionObserver((entries) => {
        this.offscreen = !entries.some((e) => e.isIntersecting);
        this.refreshRunning();
      });
      io.observe(this.canvas);
      this.cleanup.push(() => io.disconnect());
      const vis = () => {
        this.hidden = document.visibilityState === "hidden";
        this.refreshRunning();
      };
      document.addEventListener("visibilitychange", vis);
      this.cleanup.push(() => document.removeEventListener("visibilitychange", vis));
    }

    if (this.opts.sway === "pointer") {
      const move = (e: PointerEvent) => {
        if (e.pointerType === "touch") return;
        const r = this.container.getBoundingClientRect();
        this.setPointer(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2);
      };
      const leave = () => {
        this.pointerTarget.active = false;
      };
      window.addEventListener("pointermove", move, { passive: true });
      document.addEventListener("pointerleave", leave);
      this.cleanup.push(() => {
        window.removeEventListener("pointermove", move);
        document.removeEventListener("pointerleave", leave);
      });
    }

    const lost = (e: Event) => {
      e.preventDefault();
      this.stop();
    };
    const restored = () => {
      // Spine textures and shaders restore themselves; rebuild our programs.
      this.sharedMap.clear();
      this.buildRenderables();
      this.refreshRunning();
      this.draw();
    };
    this.canvas.addEventListener("webglcontextlost", lost);
    this.canvas.addEventListener("webglcontextrestored", restored);
    this.cleanup.push(() => {
      this.canvas.removeEventListener("webglcontextlost", lost);
      this.canvas.removeEventListener("webglcontextrestored", restored);
    });
  }

  private refreshRunning() {
    if (this.paused || this.hidden || this.offscreen) this.stop();
    else this.start();
  }

  setPaused(paused: boolean) {
    this.paused = paused;
    this.refreshRunning();
  }

  setPointer(x: number, y: number) {
    this.pointerTarget.x = Math.max(-1, Math.min(1, x));
    this.pointerTarget.y = Math.max(-1, Math.min(1, y));
    this.pointerTarget.active = true;
  }

  on<K extends keyof HoyoEvents>(event: K, fn: HoyoEvents[K]) {
    let set = this.listeners.get(event);
    if (!set) this.listeners.set(event, (set = new Set()));
    const f = fn as unknown as (...args: never[]) => void;
    set.add(f);
    return () => {
      set.delete(f);
    };
  }

  private emit<K extends keyof HoyoEvents>(event: K, ...args: Parameters<HoyoEvents[K]>) {
    const set = this.listeners.get(event) as Set<(...a: Parameters<HoyoEvents[K]>) => void> | undefined;
    set?.forEach((fn) => fn(...args));
  }

  /* ---------------- control ---------------- */

  play(opts?: PlayOptions) {
    if (!this.timeline) return Promise.resolve();
    const p = this.timeline.play(opts);
    if (this.opts.still) {
      // No motion: jump straight to the end of the range.
      this.timeline.seek(opts?.end ?? this.timeline.length);
      this.timeline.stop();
      this.settleMixes();
      this.step(0, false);
      this.draw();
    }
    return p;
  }

  seek(frame: number) {
    this.timeline?.seek(frame);
    if (!this.raf && this.loaded) {
      this.settleMixes();
      this.step(0, false);
      this.draw();
    }
  }

  /** Finish any Spine crossfades at once, so a jump shows the target pose rather than the old one. */
  private settleMixes() {
    for (const n of this.spines) {
      for (const e of n.spine!.state.tracks) {
        if (e?.mixingFrom) e.mixTime = e.mixDuration;
      }
    }
  }

  node(name: string) {
    return this.root?.find(name) ?? null;
  }

  setVisible(name: string, visible: boolean) {
    const n = this.node(name);
    if (n) n.visible = visible;
  }

  playAnimation(
    name: string,
    animation: string,
    opts: { track?: number; loop?: boolean; mix?: number; then?: string; thenLoop?: boolean } = {},
  ) {
    const sp = this.node(name)?.spine;
    if (!sp || !sp.data.findAnimation(animation)) return null;
    sp.state.data.defaultMix = opts.mix ?? 0.3;
    const entry = sp.state.setAnimation(opts.track ?? 0, animation, !!opts.loop);
    if (opts.then && sp.data.findAnimation(opts.then)) {
      sp.state.addAnimation(opts.track ?? 0, opts.then, opts.thenLoop ?? true, 0);
    }
    return entry;
  }

  screenBounds(
    name: string,
    opts: { slots?: string[] | ((slot: string) => boolean); visibleOnly?: boolean; pad?: number } = {},
  ): ScreenRect | null {
    const n = this.node(name);
    if (!n || !this.loaded) return null;
    // Scenes call this every frame to keep a tap target on a node, so it
    // projects each vertex straight into the running box: no arrays per call.
    const m = multiply(this.tmpBounds, this.viewProj, n.world);
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    const add = (px: number, py: number) => {
      const c = transform4(m, px, py, 0, this.tmp4);
      const x = ((c[0] / c[3]) * 0.5 + 0.5) * this.cssW;
      const y = (0.5 - (c[1] / c[3]) * 0.5) * this.cssH;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    };
    if (n.spine) {
      const sk = n.spine.skeleton;
      const slots = opts.slots;
      const want = typeof slots === "function" ? slots : slots ? (s: string) => slots.includes(s) : () => true;
      const verts = this.tmpVerts;
      for (const slot of sk.drawOrder) {
        if (!slot.bone.active || !want(slot.data.name)) continue;
        const att = slot.getAttachment();
        if (!att) continue;
        if (opts.visibleOnly && slot.color.a * sk.color.a <= 0.01) continue;
        let count = 0;
        if (att instanceof RegionAttachment) {
          if (opts.visibleOnly && att.color.a <= 0.01) continue;
          att.computeWorldVertices(slot, verts, 0, 2);
          count = 8;
        } else if (att instanceof MeshAttachment) {
          if (opts.visibleOnly && att.color.a <= 0.01) continue;
          count = att.worldVerticesLength;
          if (verts.length < count) verts.length = count;
          att.computeWorldVertices(slot, 0, count, verts, 0, 2);
        }
        for (let i = 0; i < count; i += 2) add(verts[i], verts[i + 1]);
      }
    } else if (n.geometry) {
      const pos = n.geometry.attributes.position;
      for (let i = 0; i < pos.array.length; i += pos.itemSize) add(pos.array[i], pos.array[i + 1]);
    }
    if (minX === Infinity) return null;
    const pad = opts.pad ?? 0;
    return { x: minX - pad, y: minY - pad, width: maxX - minX + 2 * pad, height: maxY - minY + 2 * pad };
  }

  hitTest(
    clientX: number,
    clientY: number,
    name: string,
    opts?: { slots?: string[] | ((slot: string) => boolean); visibleOnly?: boolean; pad?: number },
  ) {
    const r = this.screenBounds(name, opts);
    if (!r) return false;
    const c = this.container.getBoundingClientRect();
    const x = clientX - c.left;
    const y = clientY - c.top;
    return x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height;
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.stop();
    this.timeline?.stop();
    for (const f of this.cleanup) f();
    for (const n of this.nodes) {
      n.renderable?.dispose?.();
      for (const m of n.modifiers) m.dispose?.();
    }
    for (const v of this.sharedMap.values()) (v as { dispose?: () => void })?.dispose?.();
    this.sharedMap.clear();
    try {
      this.assets.dispose();
    } catch {
      // spine's atlas dispose re-adds the path prefix and throws; losing the context below frees it all anyway.
    }
    const lose = this.gl.getExtension("WEBGL_lose_context");
    lose?.loseContext();
    this.canvas.remove();
    this.listeners.clear();
  }
}

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`hoyo: ${url} ${res.status}`);
  return (await res.json()) as T;
}

function isPow2(n: number) {
  return n > 0 && (n & (n - 1)) === 0;
}

/** Is there a container (renderable.ownsChildren) between n and stop (exclusive)? */
function ownedBelow(n: SceneNode, stop: SceneNode | null) {
  for (let p = n.parent; p && p !== stop; p = p.parent) if (p.renderable?.ownsChildren) return true;
  return false;
}

const warned = new Set<string>();
function warnOnce(msg: string) {
  if (warned.has(msg)) return;
  warned.add(msg);
  console.warn(`hoyo: ${msg}`);
}

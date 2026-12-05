"use client";

// One Spine rig on its own small transparent canvas: the Paimon and slime
// figures around the site. Rigs come from HoYoverse's web events (see
// public/figures). The canvas only animates while it is on screen; with
// reduced motion it draws a single still frame.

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
} from "@esotericsoftware/spine-webgl";
import { useEffect, useRef, type CSSProperties } from "react";
import { createSway, type SwayConfig } from "@/lib/spine-sway";

/**
 * Animation names by track; null leaves a track empty. "a>b" plays a once,
 * then loops b.
 */
export type Tracks = (string | null)[];
type Box = { x: number; y: number; w: number; h: number };
type RigJson = {
  skeleton: { spine?: string };
  bones: { transform?: string; inherit?: string }[];
  extra?: Record<string, SwayConfig>;
};
type RigFiles = { json: RigJson; atlas: string; images: Map<string, HTMLImageElement> };

const files = new Map<string, Promise<RigFiles>>();

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`image ${src}`));
    img.src = src;
  });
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

type Options = {
  skin?: string;
  hide?: string[];
  poses: Tracks[];
  box?: Box;
  timeScale: number;
  align: "bottom" | "center";
};

class Figure {
  private ctx: ManagedWebGLRenderingContext;
  private gl: WebGLRenderingContext;
  private shader: Shader;
  private batcher: PolygonBatcher;
  private renderer: SkeletonRenderer;
  private mvp = new Matrix4();
  private skeleton!: Skeleton;
  private state!: AnimationState;
  private sway: ((track: string, t: number) => void) | null = null;
  private box: Box = { x: 0, y: 0, w: 1, h: 1 };
  private time = 0;
  private raf = 0;
  private last = 0;
  private visible = false;
  private ready = false;
  private disposed = false;
  private current: Tracks = [];
  private muted: string[] = [];
  private reduce: boolean;

  constructor(
    readonly canvas: HTMLCanvasElement,
    private opts: Options,
  ) {
    this.reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    // A premultiplied canvas: normal blending already writes premultiplied
    // colour, so the figure composites cleanly over the page.
    this.ctx = new ManagedWebGLRenderingContext(canvas, { alpha: true, premultipliedAlpha: true, antialias: true });
    this.gl = this.ctx.gl;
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
  }

  async load(rig: string, tracks: Tracks) {
    const { json, atlas: atlasText, images } = await loadFiles(rig);
    if (this.disposed) return;
    const atlas = new TextureAtlas(atlasText);
    for (const page of atlas.pages) page.setTexture(new GLTexture(this.ctx, images.get(page.name)!));
    const data = new SkeletonJson(new AtlasAttachmentLoader(atlas)).readSkeletonData(json);
    this.skeleton = new Skeleton(data);
    if (this.opts.skin) {
      this.skeleton.setSkinByName(this.opts.skin);
      this.skeleton.setSlotsToSetupPose();
    }
    this.skeleton.updateWorldTransform(Physics.pose);
    this.sway = createSway(json, this.skeleton);
    const stateData = new AnimationStateData(data);
    stateData.defaultMix = 0.25;
    this.state = new AnimationState(stateData);
    this.state.timeScale = this.opts.timeScale;
    this.box = this.opts.box ?? this.sweep([tracks, ...this.opts.poses]);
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
    if (this.raf || !this.ready || this.reduce || !this.visible || this.disposed) return;
    this.last = performance.now();
    const tick = (now: number) => {
      this.raf = 0;
      if (!this.visible || this.disposed || document.hidden) return;
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      this.step(dt);
      this.draw();
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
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

  draw() {
    if (!this.ready) return;
    const c = this.canvas;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(c.clientWidth * dpr));
    const h = Math.max(1, Math.round(c.clientHeight * dpr));
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
    const gl = this.gl;
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    // Fit the swept box inside the canvas, centred, resting on the bottom.
    const b = this.box;
    const scale = Math.min(w / b.w, h / b.h);
    const vw = w / scale;
    const vh = h / scale;
    const x = b.x + b.w / 2 - vw / 2;
    const y = this.opts.align === "bottom" ? b.y : b.y + b.h / 2 - vh / 2;
    this.mvp.ortho2d(x, y, vw, vh);
    this.shader.bind();
    this.shader.setUniformi(Shader.SAMPLER, 0);
    this.shader.setUniform4x4f(Shader.MVP_MATRIX, this.mvp.values);
    this.batcher.begin(this.shader);
    this.renderer.draw(this.batcher, this.skeleton);
    this.batcher.end();
    this.shader.unbind();
    gl.colorMask(true, true, true, true);
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.batcher.dispose();
    this.shader.dispose();
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}

export type SpineFigureProps = {
  /** Path to the rig without an extension, e.g. "/figures/anemo_slime". */
  rig: string;
  /** Animations to loop, by track. Changing them crossfades. */
  tracks: Tracks;
  /** Other track sets the figure will switch to, so the frame fits them all. */
  poses?: Tracks[];
  /** A fixed frame in skeleton units, instead of measuring the poses. */
  box?: Box;
  skin?: string;
  /** Slots to keep empty, e.g. a ground patch. */
  hide?: string[];
  /** Slots to empty for now, switched without reloading (they still count for the frame). */
  mute?: string[];
  timeScale?: number;
  align?: "bottom" | "center";
  className?: string;
  style?: CSSProperties;
};

export function SpineFigure({
  rig,
  tracks,
  poses = [],
  box,
  skin,
  hide,
  mute,
  timeScale = 1,
  align = "bottom",
  className,
  style,
}: SpineFigureProps) {
  const boxRef = useRef<HTMLSpanElement>(null);
  const figureRef = useRef<Figure | null>(null);
  const tracksRef = useRef(tracks);
  const key = JSON.stringify(tracks);
  const muteKey = JSON.stringify(mute ?? []);
  const muteRef = useRef<string[]>([]);
  // Mount once per rig and its options; tracks are handled below.
  const optsKey = JSON.stringify({ rig, poses, box, skin, hide, timeScale, align });

  useEffect(() => {
    tracksRef.current = tracks;
    figureRef.current?.setTracks(tracks);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    muteRef.current = JSON.parse(muteKey);
    figureRef.current?.setMuted(muteRef.current);
  }, [muteKey]);

  useEffect(() => {
    const holder = boxRef.current;
    if (!holder) return;
    const opts = JSON.parse(optsKey);
    // A page can hold only about 16 WebGL canvases, so a figure has one only
    // while it is on or near the screen, and gives it back when far away.
    let live: { figure: Figure; canvas: HTMLCanvasElement; ro: ResizeObserver } | null = null;
    const mount = () => {
      // A fresh canvas each time: a canvas never gets a working context back.
      const canvas = document.createElement("canvas");
      canvas.style.cssText = "display:block;width:100%;height:100%";
      holder.appendChild(canvas);
      let figure: Figure;
      try {
        figure = new Figure(canvas, opts);
      } catch {
        canvas.remove(); // no WebGL: the figure just stays empty
        return;
      }
      figure.setMuted(muteRef.current);
      figure.load(opts.rig, tracksRef.current).catch(() => {});
      figure.setVisible(true);
      const ro = new ResizeObserver(() => figure.draw());
      ro.observe(canvas);
      figureRef.current = figure;
      live = { figure, canvas, ro };
    };
    const unmount = () => {
      if (!live) return;
      live.ro.disconnect();
      live.figure.dispose();
      live.canvas.remove();
      live = null;
      figureRef.current = null;
    };
    // Near: keep a canvas. On screen: animate.
    const near = new IntersectionObserver(
      ([entry]) => (entry.isIntersecting ? live || mount() : unmount()),
      { rootMargin: "400px" },
    );
    const seen = new IntersectionObserver(([entry]) => live?.figure.setVisible(entry.isIntersecting));
    near.observe(holder);
    seen.observe(holder);
    const onVisibility = () => live?.figure.resume();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      near.disconnect();
      seen.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      unmount();
    };
  }, [optsKey]);

  return <span ref={boxRef} className={className} style={{ display: "block", ...style }} aria-hidden="true" />;
}

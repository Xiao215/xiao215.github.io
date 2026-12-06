// The two rooms (Paimon's room and the bookshelf room) drawn on one WebGL canvas
// from the scene graph of HoYoverse's "Teyvat in a Nutshell" page, with their
// own Spine rigs. Panning the camera moves each layer by its depth factor, so
// the furniture slides past at different speeds like theirs does.

import {
  AnimationState,
  AnimationStateData,
  AssetManager,
  AtlasAttachmentLoader,
  Color,
  ManagedWebGLRenderingContext,
  Physics,
  SceneRenderer,
  Skeleton,
  SkeletonJson,
  type GLTexture,
  type TextureAtlas,
} from "@esotericsoftware/spine-webgl";
import {
  HOME_BUTTON,
  MARKER,
  PAN,
  ROOM_BUTTON,
  SCENE,
  type SceneImage,
  type SceneRig,
} from "./scene";

type Rig = {
  skeleton: Skeleton;
  state: AnimationState;
};

export type RoomView = "home" | "room";

export type Frame = {
  /** World units per CSS pixel is 1 / scale. */
  scale: number;
  /** Camera centre in world units. */
  cx: number;
  cy: number;
  /** Visible world size. */
  worldW: number;
  worldH: number;
  /** Current camera pan, 0 at Paimon's room and PAN at the bookshelf. */
  pan: number;
  narrow: boolean;
};

const RIGS = [
  "main_paimeng",
  "index_book",
  "index_btn_bg",
  "index_btn_tips",
  "index_chuanglian",
  "index_qj_ab",
  "room_btn",
  "room_qj_b2",
] as const;

const easeInOut = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

export class Room {
  readonly canvas: HTMLCanvasElement;
  private context: ManagedWebGLRenderingContext;
  private renderer: SceneRenderer;
  private assets: AssetManager;
  private base: string;
  private rigs = new Map<string, Rig>();
  private textures = new Map<string, GLTexture>();
  private ready = false;
  private raf = 0;
  private last = 0;
  private running = false;
  private pan = 0;
  private panFrom = 0;
  private panTo = 0;
  private panStart = 0;
  private panDur = 1;
  private panDone: (() => void) | null = null;
  private buttonsIn = { home: 0, room: 0 };
  private hoverPaimon = false;
  /** Keep the fixed buttons away while something else is moving. */
  hold = false;

  /** Hide the fixed buttons at once, e.g. while the reader covers the room. */
  hideButtons() {
    this.hold = true;
    this.buttonsIn.home = 0;
    this.buttonsIn.room = 0;
  }
  private reduce: boolean;
  private lightPhase = 0;
  readonly frame: Frame = {
    scale: 1,
    cx: 0,
    cy: 0,
    worldW: 1920,
    worldH: 1080,
    pan: 0,
    narrow: false,
  };
  onFrame: ((frame: Frame) => void) | null = null;

  constructor(canvas: HTMLCanvasElement, base: string) {
    this.canvas = canvas;
    this.reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.context = new ManagedWebGLRenderingContext(canvas, {
      alpha: false,
      antialias: true,
      premultipliedAlpha: false,
    });
    this.renderer = new SceneRenderer(canvas, this.context, true);
    // No path prefix: spine's AssetManager.remove() adds the prefix a second
    // time while disposing, misses the asset and throws. Full paths avoid it.
    this.base = base;
    this.assets = new AssetManager(this.context);
  }

  async load() {
    const images = new Set<string>();
    for (const item of SCENE) {
      if ("tex" in item) images.add(item.tex);
    }
    for (const name of images) this.assets.loadTexture(`${this.base}room/${name}.webp`);
    for (const rig of RIGS) {
      this.assets.loadTextureAtlas(`${this.base}rigs/${rig}.atlas`);
      this.assets.loadJson(`${this.base}rigs/${rig}.json`);
    }
    await this.assets.loadAll();

    for (const name of images) {
      this.textures.set(name, this.assets.require(`${this.base}room/${name}.webp`));
    }
    for (const name of RIGS) {
      const atlas: TextureAtlas = this.assets.require(`${this.base}rigs/${name}.atlas`);
      const json = new SkeletonJson(new AtlasAttachmentLoader(atlas));
      const data = json.readSkeletonData(this.assets.require(`${this.base}rigs/${name}.json`));
      const skeleton = new Skeleton(data);
      const stateData = new AnimationStateData(data);
      stateData.defaultMix = 0.1;
      const state = new AnimationState(stateData);
      this.rigs.set(name, { skeleton, state });
    }

    // Their recipes, read from the page: Paimon comes in, then idles while
    // blinking, sparkling and breathing; hovering her swaps the last track.
    const paimon = this.rigs.get("main_paimeng")!.state;
    paimon.setAnimation(0, "in", false);
    paimon.addAnimation(0, "animation", true, 0);
    paimon.setAnimation(1, "eye", true);
    paimon.setAnimation(2, "lizi", true);
    paimon.setAnimation(3, "aa", true);
    for (const name of [
      "index_book",
      "index_btn_tips",
      "index_chuanglian",
      "index_qj_ab",
      "room_qj_b2",
    ]) {
      this.rigs.get(name)!.state.setAnimation(0, "animation", true);
    }
    for (const name of ["index_btn_bg", "room_btn"]) {
      const s = this.rigs.get(name)!.state;
      s.setAnimation(0, "in", false);
      s.addAnimation(0, "loop", true, 0);
    }
    this.ready = true;
  }

  /** Keep the stage 1080 units tall where it fits; on tall phones keep the middle 760 units wide. */
  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (!w || !h) return;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    const aspect = w / h;
    const narrow = aspect < 1.1;
    let worldH = 1080;
    let worldW = worldH * aspect;
    // Never show past the painted walls (2500 units wide in their layout).
    if (worldW > 2400) {
      worldW = 2400;
      worldH = worldW / aspect;
    }
    if (narrow) {
      // Tall phones: show no more height than the painted rooms have.
      worldH = Math.min(1380, Math.max(worldH, 780 / aspect));
      worldW = worldH * aspect;
    }
    this.frame.worldW = worldW;
    this.frame.worldH = worldH;
    this.frame.scale = h / worldH;
    this.frame.narrow = narrow;
    this.place();
    this.draw();
  }

  private place() {
    // On phones, centre on Paimon and lift the floor line a little.
    this.frame.cx = this.frame.narrow ? 40 : 0;
    this.frame.cy = this.frame.narrow ? -60 : 0;
    this.frame.pan = this.pan;
  }

  setHover(on: boolean) {
    if (on === this.hoverPaimon) return;
    this.hoverPaimon = on;
    const rig = this.rigs.get("main_paimeng");
    rig?.state.setAnimation(3, on ? "hover" : "aa", true);
  }

  /** Slide the camera between the two rooms. */
  goTo(view: RoomView, instant = false): Promise<void> {
    const to = view === "room" ? PAN : 0;
    if (this.panDone) this.panDone();
    this.panFrom = this.pan;
    this.panTo = to;
    this.panStart = performance.now();
    this.panDur = instant || this.reduce ? 1 : 1700;
    if (view === "room") this.restart("room_btn");
    else this.restart("index_btn_bg");
    return new Promise((resolve) => {
      this.panDone = resolve;
    });
  }

  private restart(name: string) {
    const s = this.rigs.get(name)?.state;
    if (!s) return;
    s.setAnimation(0, "in", false);
    s.addAnimation(0, "loop", true, 0);
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    const loop = (now: number) => {
      if (!this.running) return;
      this.tick(now);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  private tick(now: number) {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (this.panFrom !== this.panTo || this.panDone) {
      const k = Math.min(1, (now - this.panStart) / this.panDur);
      this.pan = this.panFrom + (this.panTo - this.panFrom) * easeInOut(k);
      if (k >= 1) {
        this.pan = this.panTo;
        this.panFrom = this.panTo;
        const done = this.panDone;
        this.panDone = null;
        done?.();
      }
    }
    // The fixed buttons leave as soon as the camera moves and return once it
    // has arrived (or, with hold set, once the book is back on the shelf).
    const step = dt / 0.3;
    const homeOn = this.pan < 40 && !this.hold;
    const roomOn = this.pan > PAN - 40 && !this.hold;
    this.buttonsIn.home = Math.max(0, Math.min(1, this.buttonsIn.home + (homeOn ? step : -step)));
    this.buttonsIn.room = Math.max(0, Math.min(1, this.buttonsIn.room + (roomOn ? step : -step)));
    if (this.pan > 40 && this.pan < PAN - 40) {
      this.buttonsIn.home = Math.min(this.buttonsIn.home, 1 - this.pan / 400);
      this.buttonsIn.room = Math.min(this.buttonsIn.room, Math.max(0, 1 - (PAN - this.pan) / 400));
    }
    this.lightPhase += dt;
    for (const rig of this.rigs.values()) rig.state.update(this.reduce ? 0 : dt);
    this.place();
    this.draw();
    this.onFrame?.(this.frame);
  }

  get buttons() {
    return this.buttonsIn;
  }

  private draw() {
    if (!this.ready) return;
    const gl = this.context.gl;
    const { worldW, worldH, cx, cy } = this.frame;
    const r = this.renderer;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0.32, 0.15, 0.16, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    r.camera.setViewport(worldW, worldH);
    r.camera.position.x = cx;
    r.camera.position.y = cy;
    r.begin();

    const pan = this.pan;
    const showHome = pan < PAN - 1;
    const showRoom = pan > 1;
    // The bookshelf room fades in as the camera starts to move, so its wall
    // never pops over the edge of Paimon's room.
    const roomAlpha = Math.min(1, pan / 500);

    for (const item of SCENE) {
      if (item.g === "fixed") continue;
      if (item.g === "home" && !showHome) continue;
      if (item.g === "room" && !showRoom) continue;
      const x = item.x + pan * item.f;
      if ("tex" in item) {
        this.drawImage(item, x, item.g === "room" ? roomAlpha : 1);
      } else {
        this.drawRig(item, x);
        if (item.rig === "main_paimeng") this.drawMarker(item, x);
      }
    }

    // Screen-fixed shading over everything, as in theirs.
    for (const item of SCENE) {
      if (item.g === "fixed" && "tex" in item) {
        this.drawImage(item, item.x + cx, 1, cy, this.frame.worldH / 1080);
      }
    }

    // Fixed buttons: the Bookshelf ticket in Paimon's room, Continue in the bookshelf room.
    const home = this.buttonPos("home");
    const room = this.buttonPos("room");
    this.drawButton("index_btn_bg", home.x, home.y, this.buttonsIn.home);
    this.drawButton("room_btn", room.x, room.y, this.buttonsIn.room);
    r.end();
  }

  /** Where the fixed buttons sit, in world units, for this frame. */
  buttonPos(which: "home" | "room") {
    const { narrow, cx, cy, worldW, worldH } = this.frame;
    if (narrow) {
      return { x: cx, y: cy - worldH / 2 + (which === "home" ? 150 : 170) };
    }
    const b = which === "home" ? HOME_BUTTON : ROOM_BUTTON;
    // Their layout is laid out for a 1920-wide frame; keep the buttons the
    // same distance from the left edge on wider and narrower screens.
    // The ticket sits a little lower than theirs so it rests on the cabinet face.
    return { x: cx - worldW / 2 + (b.x + 960), y: cy + b.y - (which === "home" ? 36 : 0) };
  }

  private drawButton(name: string, x: number, y: number, alpha: number) {
    if (alpha <= 0) return;
    const rig = this.rigs.get(name);
    if (!rig) return;
    const sk = rig.skeleton;
    sk.x = x;
    sk.y = y + (name === "room_btn" ? 62.3 : 0);
    sk.scaleX = sk.scaleY = 1;
    sk.color.a = alpha;
    rig.state.apply(sk);
    sk.updateWorldTransform(Physics.update);
    this.renderer.drawSkeleton(sk, false);
  }

  private tint = new Color(1, 1, 1, 1);

  /** Draw with a custom GL blend, then put the batcher's own blend back. */
  private blended(src: number, srcA: number, dst: number, draw: () => void) {
    const r = this.renderer;
    const gl = this.context.gl;
    r.batcher.flush();
    const b = r.batcher as unknown as Record<string, number>;
    const prev = [b.srcColorBlend, b.srcAlphaBlend, b.dstBlend];
    b.srcColorBlend = src;
    b.srcAlphaBlend = srcA;
    b.dstBlend = dst;
    gl.blendFuncSeparate(src, dst, srcA, dst);
    draw();
    r.batcher.flush();
    [b.srcColorBlend, b.srcAlphaBlend, b.dstBlend] = prev;
    gl.blendFuncSeparate(prev[0], prev[2], prev[1], prev[2]);
  }

  private drawImage(item: SceneImage, x: number, alpha: number, yOff = 0, sy = 1) {
    const tex = this.textures.get(item.tex);
    if (!tex) return;
    const r = this.renderer;
    const left = x - item.w / 2;
    const h = item.h * sy;
    const bottom = item.y * sy + yOff - h / 2;
    const { cx, worldW } = this.frame;
    if (left > cx + worldW / 2 + 4 || left + item.w < cx - worldW / 2 - 4) return;
    if (item.blend === "multiply") {
      // Three.js multiply: dst * src colour, so the transparent edges darken.
      const gl = this.context.gl;
      this.tint.set(1, 1, 1, 1);
      this.blended(gl.ZERO, gl.ZERO, gl.SRC_COLOR, () =>
        r.drawTexture(tex, left, bottom, item.w, h, this.tint),
      );
      return;
    }
    if (item.blend === "light") {
      // A soft shaft of light from the window that breathes slowly.
      const a = 0.16 + 0.05 * Math.sin(this.lightPhase * 0.8);
      const gl = this.context.gl;
      this.tint.set(1, 0.9, 0.82, a * alpha);
      this.blended(gl.SRC_ALPHA, gl.ONE, gl.ONE, () =>
        r.drawTexture(tex, left, bottom, item.w, h, this.tint),
      );
      return;
    }
    this.tint.set(1, 1, 1, alpha);
    r.drawTexture(tex, left, bottom, item.w, h, this.tint);
  }

  private drawRig(item: SceneRig, x: number) {
    const rig = this.rigs.get(item.rig);
    if (!rig) return;
    const sk = rig.skeleton;
    sk.x = x;
    sk.y = item.y;
    sk.scaleX = sk.scaleY = item.s;
    rig.state.apply(sk);
    sk.updateWorldTransform(Physics.update);
    this.renderer.drawSkeleton(sk, false);
  }

  private drawMarker(paimon: SceneRig, x: number) {
    if (this.pan > 1) return;
    const rig = this.rigs.get("index_btn_tips");
    if (!rig) return;
    const sk = rig.skeleton;
    sk.x = x + MARKER.x * paimon.s;
    sk.y = paimon.y + MARKER.y * paimon.s;
    sk.scaleX = sk.scaleY = MARKER.s * paimon.s;
    rig.state.apply(sk);
    sk.updateWorldTransform(Physics.update);
    this.renderer.drawSkeleton(sk, false);
  }

  /** Paimon's body box in world units, for hover and click. */
  paimonBox() {
    const p = SCENE.find((i) => i.id === "main_paimeng") as SceneRig;
    const x = p.x + this.pan * p.f;
    return {
      x: x - 200 * p.s,
      y: p.y - 560 * p.s,
      w: 470 * p.s,
      h: 1020 * p.s,
    };
  }

  dispose() {
    this.stop();
    this.assets.dispose();
    this.renderer.dispose();
    // Hand the context back now rather than at garbage collection; a page can
    // only hold ~16, and the browser drops the oldest (maybe the backdrop's).
    this.context.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}

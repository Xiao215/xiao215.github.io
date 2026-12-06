// cacheContainer: the event's "draw my children into a texture, then show
// that texture on my plane" modifier (their getBuffer + onBeforeRender). The
// children keep their world transforms and are drawn with the main camera
// into a canvas-sized target, so the plane samples it in screen space
// (gl_FragCoord / resolution). Used with the CACHE_DISPLAY and CACHE_2shadow
// materials (one opacity for a whole rig, outline shadows) and, through
// noiseContainer, with NOISE_CONTAINER (heat haze over a fountain).
//
// The modifier only attaches the target (node.userData.container); the
// material calls container.render(frame) right before it draws, and sets
// ownsChildren so the main pass skips the children.

import { hexToRgb } from "../gl";
import type { DrawContext, HoyoContext, Modifier, SceneNodeLike } from "../types";

export type Container = {
  /** Draw the node's children into the target (resized to the canvas). */
  render(frame: DrawContext): void;
  /** The target's colour texture, valid after render(). */
  readonly texture: WebGLTexture | null;
};

/** The container attached to a node, if a cacheContainer/noiseContainer modifier ran on it. */
export function containerOf(node: SceneNodeLike): Container | null {
  return (node.userData.container as Container | undefined) ?? null;
}

class RenderTarget {
  fb: WebGLFramebuffer | null = null;
  tex: WebGLTexture | null = null;
  depth: WebGLRenderbuffer | null = null;
  width = 0;
  height = 0;

  constructor(private gl: WebGLRenderingContext | WebGL2RenderingContext) {
    // A restored context has none of the old objects; rebuild on next use.
    // (Checking gl.isFramebuffer each frame instead is a synchronous GPU query.)
    (gl.canvas as HTMLCanvasElement).addEventListener("webglcontextrestored", () => {
      this.fb = this.tex = this.depth = null;
    });
  }

  /** (Re)create on first use, after a context loss, or on resize. */
  ensure(w: number, h: number) {
    const gl = this.gl;
    if (this.fb && w === this.width && h === this.height) return;
    this.dispose();
    this.width = w;
    this.height = h;
    this.tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.depth = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h);
    this.fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tex, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.depth);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  dispose() {
    const gl = this.gl;
    if (this.fb) gl.deleteFramebuffer(this.fb);
    if (this.tex) gl.deleteTexture(this.tex);
    if (this.depth) gl.deleteRenderbuffer(this.depth);
    this.fb = this.tex = this.depth = null;
  }
}

/** Shared by cacheContainer and noiseContainer: they differ only in the material that shows the result. */
export function attachContainer(ctx: HoyoContext, node: SceneNodeLike, data: Record<string, unknown>): Modifier | null {
  if (data.target) console.warn(`hoyo: ${node.name}: container target "${data.target}" is not supported; using its own children`);
  const gl = ctx.gl;
  const rt = new RenderTarget(gl);
  const clear = hexToRgb(typeof data.clearColor === "number" ? data.clearColor : 0xffffff);
  const container: Container = {
    get texture() {
      return rt.tex;
    },
    render(frame) {
      rt.ensure(frame.width, frame.height);
      const prev = gl.getParameter(gl.FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
      gl.bindFramebuffer(gl.FRAMEBUFFER, rt.fb);
      gl.viewport(0, 0, rt.width, rt.height);
      // Their clear: the clear colour at alpha 0, so soft edges fade toward it.
      gl.clearColor(clear[0], clear[1], clear[2], 0);
      gl.depthMask(true);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      ctx.drawChildren(node, frame);
      gl.bindFramebuffer(gl.FRAMEBUFFER, prev);
      gl.viewport(0, 0, frame.width, frame.height);
    },
  };
  node.userData.container = container;
  return {
    update() {},
    dispose() {
      rt.dispose();
      delete node.userData.container;
    },
  };
}

export function createCacheContainer(ctx: HoyoContext, node: SceneNodeLike, data: Record<string, unknown>) {
  return attachContainer(ctx, node, data);
}

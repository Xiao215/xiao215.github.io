// Shapes of the exported scene files and the plug-in interfaces that material
// and modifier files implement. See README.md in this folder.

import type {
  AnimationState,
  GLTexture,
  ManagedWebGLRenderingContext,
  Skeleton,
  SkeletonData,
} from "@esotericsoftware/spine-webgl";
import type { Defines, GL, Uniforms } from "./gl";
import type { Mat4 } from "./math";

/* ---------- File formats (written by scripts/hoyo-export.cjs) ---------- */

export type UniformSpec = { type: string; key: string; value: unknown };

export type MaterialSpec = {
  id: string;
  uniforms?: UniformSpec[];
  defines?: Defines;
  depthTest?: boolean;
  depthWrite?: boolean;
  transparent?: boolean;
  blending?: number;
  side?: number;
  [key: string]: unknown;
};

export type GeometrySpec = {
  type: number;
  attributes: Record<string, { itemSize: number; type?: number; array: number[] }>;
  index?: number[];
};

export type SpineSpec = {
  id: string;
  skin?: string;
  defaultAnimation?: string;
  otherAnimation?: { track: number; animation: string }[];
  playOnce?: boolean;
  timeScale?: number;
  trackOffset?: number;
  twoColor?: boolean;
};

export type ModifierSpec = { id: string; data?: Record<string, unknown> };

export type NodeSpec = {
  type: number;
  name: string;
  visible?: boolean;
  renderOrder?: number;
  position?: number[];
  rotation?: number[];
  scale?: number[];
  quaternion?: number[];
  children?: NodeSpec[];
  material?: MaterialSpec[];
  geometry?: { type: number; id: string; config?: Record<string, unknown> };
  spine?: SpineSpec;
  modifier?: ModifierSpec[];
  pluginId?: string;
  userData?: { pluginData?: Record<string, unknown>; [key: string]: unknown };
  frustumCulled?: boolean;
  [key: string]: unknown;
};

export type SceneFile = {
  id: string;
  sceneConfig: { uiWidth: number; uiHeight: number };
  camera: {
    position: number[];
    rotation?: number[];
    camera: { type: number; fov?: number; aspect?: number; near?: number; far?: number };
  }[];
  children: NodeSpec[];
  geometries: Record<string, GeometrySpec>;
  /** Shader defaults from the event's shaderMap, keyed by material id. */
  materials: Record<string, Omit<MaterialSpec, "id"> & { uniforms?: UniformSpec[] }>;
  /** Image id -> file path relative to the scene folder. */
  textures: Record<string, string>;
  /** Rig name -> path prefix relative to the scene folder (adds .json / .atlas). */
  rigs: Record<string, string>;
};

/* ---------- Runtime ---------- */

/** A node's material after merging the shader defaults with the node's overrides. */
export type Material = {
  id: string;
  uniforms: Uniforms;
  defines: Defines;
  depthTest: boolean;
  depthWrite: boolean;
  blending: number;
  transparent: boolean;
  side: number;
  spec: MaterialSpec;
};

export type SpineInstance = {
  rig: string;
  data: SkeletonData;
  skeleton: Skeleton;
  state: AnimationState;
  /** When true the core does not advance this rig (a timeline clip drives it). */
  frozen: boolean;
};

/** Everything a material or modifier may need when it is created. */
export interface HoyoContext {
  gl: GL;
  webgl2: boolean;
  spineContext: ManagedWebGLRenderingContext;
  scene: SceneFile;
  /** Loaded textures by image id. */
  textures: Map<string, GLTexture>;
  /** Shared GPU helpers, created once per player: ctx.shared("spine-batcher", () => ...). */
  shared<T>(key: string, create: () => T): T;
  /** Seeded random numbers (same layout every load). */
  random(): number;
  /** Global uniforms the event exposes to shaders ("time", "delta"). */
  globals: Record<string, unknown>;
  /** Pointer in -1..1 over the canvas (y up), smoothed; 0,0 when idle. */
  pointer: { x: number; y: number; active: boolean };
  /** The player's sway option, for modifiers that move the whole layout. */
  sway: "idle" | "pointer" | "none";
  /** Find a node by name (depth first, like three.js getObjectByName). */
  find(name: string): SceneNodeLike | null;
  /**
   * Draw a node's shown descendants with the frame's camera, sorted like the
   * main pass, into whatever framebuffer is bound. For containers whose
   * renderable sets ownsChildren (they render their children into a texture).
   */
  drawChildren(node: SceneNodeLike, frame: DrawContext): void;
}

/** Per draw: matrices for the node being drawn plus the frame's camera. */
export interface DrawContext {
  gl: GL;
  /** Projection (with the fit/crop applied). */
  projection: Mat4;
  view: Mat4;
  viewProjection: Mat4;
  /** view * node.world */
  modelView: Mat4;
  /** projection * view * node.world */
  mvp: Mat4;
  cameraPosition: [number, number, number];
  time: number;
  delta: number;
  /** Drawing-buffer size in device pixels. */
  width: number;
  height: number;
  globals: Record<string, unknown>;
}

/** What a material factory returns: something that can draw one node. */
export interface Renderable {
  draw(node: SceneNodeLike, frame: DrawContext): void;
  /** Bounds in the node's local space, for hit tests and buttons. */
  localBounds?(node: SceneNodeLike): { minX: number; minY: number; maxX: number; maxY: number } | null;
  /** True when this node draws its own children (see HoyoContext.drawChildren); the main pass then skips them. */
  readonly ownsChildren?: boolean;
  dispose?(): void;
}

export type MaterialFactory = (ctx: HoyoContext, node: SceneNodeLike) => Renderable | null;

export interface Modifier {
  /** Runs every tick before world matrices are updated. dt is in seconds. */
  update(dt: number, ctx: HoyoContext): void;
  dispose?(): void;
}

export type ModifierFactory = (
  ctx: HoyoContext,
  node: SceneNodeLike,
  data: Record<string, unknown>,
) => Modifier | null;

/** The public face of a scene node (see node.ts). */
export interface SceneNodeLike {
  readonly spec: NodeSpec;
  readonly name: string;
  readonly type: number;
  visible: boolean;
  renderOrder: number;
  position: number[];
  rotation: number[];
  scale: number[];
  quaternion: number[] | null;
  readonly initPos: number[];
  readonly initRot: number[];
  readonly initScl: number[];
  material: Material | null;
  readonly geometry: GeometrySpec | null;
  spine: SpineInstance | null;
  readonly children: SceneNodeLike[];
  readonly parent: SceneNodeLike | null;
  readonly world: Mat4;
  userData: Record<string, unknown>;
}

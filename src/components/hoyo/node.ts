// Scene nodes: the event's Object3D tree, with three.js transform rules.

import { hexToRgb, type Defines, type Uniforms } from "./gl";
import { compose, mat4, multiply, type Mat4 } from "./math";
import type {
  GeometrySpec,
  Material,
  MaterialSpec,
  Modifier,
  NodeSpec,
  Renderable,
  SceneFile,
  SceneNodeLike,
  SpineInstance,
  UniformSpec,
} from "./types";

export class SceneNode implements SceneNodeLike {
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
  spine: SpineInstance | null = null;
  readonly children: SceneNode[] = [];
  parent: SceneNode | null = null;
  readonly local: Mat4 = mat4();
  readonly world: Mat4 = mat4();
  userData: Record<string, unknown> = {};
  renderable: Renderable | null = null;
  modifiers: Modifier[] = [];
  /** Tree order, the last tie-breaker when sorting (three.js uses object id). */
  index = 0;
  /** Clip-space depth from the last draw, for the back-to-front sort. */
  depth = 0;

  constructor(
    readonly spec: NodeSpec,
    scene: SceneFile,
  ) {
    this.name = spec.name;
    this.type = spec.type;
    this.visible = spec.visible !== false;
    this.renderOrder = spec.renderOrder ?? 0;
    this.position = [...(spec.position ?? [0, 0, 0])];
    this.rotation = [...(spec.rotation ?? [0, 0, 0])];
    this.scale = [...(spec.scale ?? [1, 1, 1])];
    this.quaternion = spec.quaternion ? [...spec.quaternion] : null;
    this.initPos = [...this.position];
    this.initRot = [...this.rotation];
    this.initScl = [...this.scale];
    this.geometry = spec.geometry?.id ? (scene.geometries[spec.geometry.id] ?? null) : null;
    this.material = spec.material?.[0] ? buildMaterial(spec.material[0], scene) : null;
  }

  updateWorld(parentWorld: Mat4 | null) {
    compose(this.local, this.position, this.rotation, this.scale, this.quaternion);
    if (parentWorld) multiply(this.world, parentWorld, this.local);
    else this.world.set(this.local);
    for (const c of this.children) c.updateWorld(this.world);
  }

  /** Visible here and in every ancestor. */
  get shown(): boolean {
    if (!this.visible) return false;
    return this.parent ? this.parent.shown : true;
  }

  traverse(fn: (n: SceneNode) => void) {
    fn(this);
    for (const c of this.children) c.traverse(fn);
  }

  find(name: string): SceneNode | null {
    if (this.name === name) return this;
    for (const c of this.children) {
      const r = c.find(name);
      if (r) return r;
    }
    return null;
  }
}

export function uniformValue(u: UniformSpec): unknown {
  switch (u.type) {
    case "c":
      return typeof u.value === "number" ? hexToRgb(u.value) : u.value;
    case "v2":
    case "v3":
    case "v4":
      return Array.isArray(u.value) ? [...u.value] : u.value;
    default:
      return u.value;
  }
}

/** Shader defaults (from the event's shaderMap) overlaid with the node's material. */
export function buildMaterial(spec: MaterialSpec, scene: SceneFile): Material {
  const base = scene.materials[spec.id] ?? {};
  const uniforms: Uniforms = {};
  const typeOf: Record<string, string> = {};
  for (const u of base.uniforms ?? []) {
    uniforms[u.key] = { value: uniformValue(u) };
    typeOf[u.key] = u.type;
  }
  for (const u of spec.uniforms ?? []) {
    uniforms[u.key] = { value: uniformValue(u) };
    typeOf[u.key] = u.type;
  }
  const defines: Defines = { ...(base.defines ?? {}), ...(spec.defines ?? {}) };
  // The event switches USE_TEXTURE on whenever a texture uniform is given,
  // unless the node sets it explicitly.
  if (spec.defines?.USE_TEXTURE === undefined) {
    for (const u of spec.uniforms ?? []) if (u.type === "t" && u.value) defines.USE_TEXTURE = 1;
  }
  const pick = <T,>(k: string, d: T): T =>
    (spec[k] !== undefined ? spec[k] : (base as Record<string, unknown>)[k] !== undefined ? (base as Record<string, unknown>)[k] : d) as T;
  return {
    id: spec.id,
    uniforms,
    defines,
    depthTest: pick("depthTest", true),
    depthWrite: pick("depthWrite", true),
    blending: pick("blending", 1),
    transparent: pick("transparent", true),
    side: pick("side", 0),
    spec: { ...spec, uniformTypes: typeOf },
  };
}

// Material (shader) and modifier registries. Each shader or modifier lives in
// its own file under materials/ or modifiers/ and is added with one line in
// builtins.ts. The core never needs to know about them.

import type { MaterialFactory, ModifierFactory } from "./types";

const materials = new Map<string, MaterialFactory>();
const modifiers = new Map<string, ModifierFactory>();

/** Register how to draw nodes whose material[0].id is `id` (e.g. "BASIC"). */
export function registerMaterial(id: string, factory: MaterialFactory) {
  materials.set(id, factory);
}

/** Register a node modifier by its id in the scene graph (e.g. "wiggle_roty_posxz"). */
export function registerModifier(id: string, factory: ModifierFactory) {
  modifiers.set(id, factory);
}

export function getMaterial(id: string) {
  return materials.get(id);
}

export function getModifier(id: string) {
  return modifiers.get(id);
}

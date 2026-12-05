// noiseContainer: like cacheContainer, the node's children are drawn into a
// canvas-sized texture that the node's NOISE_CONTAINER plane then shows,
// wobbled by a scrolling noise map (heat haze, water). Ported from the
// event's bundle; their version is cacheContainer without the blur/shadow
// buffers, which is what attachContainer is.

import type { HoyoContext, SceneNodeLike } from "../types";
import { attachContainer } from "./cache-container";

export function createNoiseContainer(ctx: HoyoContext, node: SceneNodeLike, data: Record<string, unknown>) {
  return attachContainer(ctx, node, { clearColor: data.clearColor });
}

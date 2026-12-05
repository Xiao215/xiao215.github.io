// movieclip: plays a named timeline on its own node, on its own clock, over
// and over (the event's getTimeline(node, trackName) seeked each tick by
// 30 * delta * speed). Used for the bird gliding round the sky in p02. The
// export script inlines the timeline into data.timeline, so names in it
// resolve inside this node's subtree.

import type { SceneNode } from "../node";
import { Timeline, TIMELINE_FPS, type ClipJSON } from "../timeline";
import type { HoyoContext, Modifier, SceneNodeLike } from "../types";

function findIn(root: SceneNodeLike, name: string): SceneNodeLike | null {
  if (root.name === name) return root;
  for (const c of root.children) {
    const r = findIn(c, name);
    if (r) return r;
  }
  return null;
}

export function createMovieclip(_ctx: HoyoContext, node: SceneNodeLike, data: Record<string, unknown>): Modifier | null {
  const json = data.timeline as ClipJSON | undefined;
  if (!json) {
    console.warn(`hoyo: movieclip ${node.name}: no timeline "${String(data.trackName)}" (re-export to inline it)`);
    return null;
  }
  if (data.disable === true || data.isAutoPlay === false) return null;
  const speed = typeof data.speed === "number" ? data.speed : 1;
  const loop = data.isLoop !== false;
  const timeline = new Timeline(json, (name) => findIn(node, name) as SceneNode | null, () => {});
  let frame = 0;
  return {
    update(dt) {
      if (!speed) return;
      const length = timeline.length;
      frame += TIMELINE_FPS * dt * speed;
      if (length > 0) frame = loop ? frame % length : Math.min(frame, length);
      timeline.seek(frame);
    },
  };
}

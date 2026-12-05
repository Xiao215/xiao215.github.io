# hoyo player

A small WebGL player for scenes exported from the Genshin Impact web events.
It draws one scene on one canvas, with the event's own perspective camera,
so the layout and parallax match the original. Spine rigs use spine-webgl
4.2; planes and particles use the event's GLSL, ported.

Files:

- `player.ts`: `mountHoyoScene`, loading, the camera and fit, the loop, hit tests.
- `hoyo-scene.tsx`: the React wrapper (lazy load, pause when hidden, reduced motion).
- `timeline.ts`: the event's timeline clips (tweens, frame arrays, Spine tracks, skins).
- `node.ts`: scene nodes with three.js transform rules (Euler XYZ, T·R·S).
- `registry.ts` and `builtins.ts`: which shaders and modifiers exist.
- `materials/`, `modifiers/`: one file per shader or modifier.

## Using it

In React:

```tsx
import { HoyoScene } from "@/components/hoyo/hoyo-scene";

<HoyoScene
  src="/hoyo/shrine/"              // folder written by scripts/hoyo-export.cjs
  fit="cover"
  focus={(w, h) => (w > h ? { x: 0, y: -40 } : { x: 0, y: 0 })}
  sway="pointer"
  autoplay={{ start: 0, end: 80 }}  // play the intro, then hold
  stillFrame={{ frame: 80, time: 1 }}
  label="Short description for screen readers"
  style={{ position: "absolute", inset: 0 }}
  onReady={(player) => { /* wire buttons here */ }}
>
  {/* buttons and captions drawn over the canvas */}
</HoyoScene>
```

The wrapper is `position: relative` unless `style.position` says otherwise.
It mounts once per `src` (remount with a `key` to change other options), caps
the pixel ratio at 2, pauses while the tab is hidden or the canvas is off
screen, shows `stillFrame` without motion under `prefers-reduced-motion`, and
disposes the GL context on unmount.

Without React:

```ts
import { mountHoyoScene } from "@/components/hoyo";
const player = mountHoyoScene(element, { src: "/hoyo/shrine/", fit: "cover" });
await player.ready;
```

### Options

| option | meaning |
| --- | --- |
| `src` | Folder with `scene.json` and `timeline.json`. |
| `fit` | `cover` (default), `contain`, `width` or `height`, against the event's design frame (`sceneConfig.uiWidth × uiHeight`, 750×1668 here). |
| `focus` | World point to centre when cropping, or `(w, h) => ({x, y, zoom?})`. The view is clamped to the frame. A zoom below 1 shows past the edge of the art. |
| `zoom` | Extra zoom on top of the fit. |
| `maxPixelRatio` | Default 2. |
| `background` | Clear colour `[r, g, b]` in 0..1. |
| `timeline` | Timeline name in `timeline.json`, or `false`. Default: the first one. |
| `autoplay` | `{start, end}` to play on load, `true` for the whole timeline, `false` for none. Default: frame 0 to the first cue. |
| `sway` | `idle` (the event's own drift), `pointer` (drift plus a gentle lean toward the pointer), `none`. |
| `still` | Draw one frame and stop (`true` or `{frame, time}`); the wrapper sets this for reduced motion. |
| `autoPause` | Pause when hidden or off screen. Default true. |
| `seed` | Seed for particle layouts. |

### Player methods

- `ready`: resolves after the first frame is drawn.
- `play({start, end, loop?, speed?})`: plays a frame range of the timeline (30 fps) and resolves when it ends.
- `seek(frame)` and `setPaused(bool)`.
- `node(name)` and `setVisible(name, bool)`.
- `playAnimation(node, anim, {track, loop, mix, then, thenLoop})`: plays a Spine animation directly.
- `screenBounds(node, {slots, visibleOnly, pad})`: gives a node's rectangle in container CSS px. For Spine, `slots` limits it to some attachments.
- `hitTest(clientX, clientY, node, opts)`: the same rectangle as a point test.
- `on("ready" | "cue" | "frame" | "error", fn)`: returns an unsubscribe function.
- `setPointer(x, y)`, `resize()` and `dispose()`.

## Adding a scene

1. Get the event dump (the "ev" folder: `scenes/`, `img/`, `rigs/`, `src/`).
2. Find the scene id and its timeline in `scenes/scene.json` (`sceneList`).
3. Export it:

   ```sh
   node scripts/hoyo-export.cjs --ev "$EV" --scene scene_p03 --timeline p03.json \
     --slug shrine --drop journey_comment_mask,cut_all,p3_kong --show p3_ying \
     --sound medias/effect_fortune_draw.7396a823..mp3
   ```

   - Use `--drop` for UI layers and unwanted variants, such as the other traveller.
   - Use `--show` and `--hide` to fix starting visibility.
   - The CLI is documented at the top of the script.
4. Make a page that renders `<HoyoScene src="/hoyo/<slug>/" … />`. See `src/app/scenes/shrine/` for a full one.
5. If the console warns `hoyo: material X (node …) is not supported yet` (or
   `modifier Y`), the scene uses a shader or modifier the player does not support yet. Those nodes are skipped; add them as described below.

## Adding a shader or modifier

Each one is a single file plus one line in `builtins.ts`. The core never
needs to change.

### Shader (material)

The material id is the event's shader name, e.g. `NOISE_CONTAINER`. The
GLSL is in the event's `src/` bundles; search for the id or its `shaderMap`
entry.

```ts
// materials/noise-container.ts
import type { HoyoContext, Renderable, SceneNodeLike } from "../types";
import { Program, applyBlending, applyDepth } from "../gl";

export function createNoiseContainer(ctx: HoyoContext, node: SceneNodeLike): Renderable | null {
  const m = node.material!;          // merged uniforms, defines, blend flags
  const program = ctx.shared(`noise:${JSON.stringify(m.defines)}`, () =>
    new Program(ctx.gl, VERT, FRAG, m.defines));
  // build buffers from node.geometry, look up textures in ctx.textures
  return {
    draw(n, frame) {
      program.use();
      program.set("modelViewMatrix", frame.modelView);
      program.set("projectionMatrix", frame.projection);
      program.set("opacity", m.uniforms.opacity?.value ?? 1);
      applyBlending(ctx.gl, m.blending);
      applyDepth(ctx.gl, m.depthTest, m.depthWrite);
      // bind and draw
    },
    localBounds(n) { return { minX: -50, minY: -50, maxX: 50, maxY: 50 }; },
    dispose() { /* delete buffers; anything made with ctx.shared is disposed by the player */ },
  };
}
```

```ts
// builtins.ts
registerMaterial("NOISE_CONTAINER", createNoiseContainer);
```

Notes:

- `Program.set(name, value)` ignores uniforms the shader does not declare, so a material can push every uniform it has.
- Our shaders sample `(u, 1 - v)` to match three.js's `flipY`.
- `frame.time` is in seconds and wraps at 1e4, like the event's `time` uniform.
- Use `ctx.shared(key, create)` for anything one per player: programs, batchers, quads.
- For a Spine variant such as `SPINE_WITH_NOISE`, copy `materials/spine.ts`. It exports `spineGpu`, `spineShader` and `setUniform`. Use a different shader key and add the extra uniforms.
- The player sorts drawing like three.js: `renderOrder`, then far to near, then tree order. It skips hidden nodes.

### Modifier

The modifier id is the event's name, e.g. `noiseContainer`. A node lists its
modifiers in scene.json as `modifier: [{ id, data }]`; `data` is passed to
the factory.

```ts
// modifiers/follow-bone.ts
import type { HoyoContext, Modifier, SceneNodeLike } from "../types";

export function createFollowBone(ctx: HoyoContext, node: SceneNodeLike, data: Record<string, unknown>): Modifier | null {
  const target = ctx.find(String(data.target));
  if (!target?.spine) return null;
  return {
    update(dt) {
      const bone = target.spine!.skeleton.findBone(String(data.bone));
      if (bone) { node.position[0] = bone.worldX; node.position[1] = bone.worldY; }
    },
  };
}
```

```ts
// builtins.ts
registerModifier("spine_bone_follow_bone", createFollowBone);
```

Modifiers run every tick, after the timeline and before Spine and world
matrices are updated. They may change `position`, `rotation`, `scale`,
`visible` and material uniforms.

### Containers (drawing children into a texture)

Some event nodes draw their children into a canvas-sized texture and show
that texture on their own plane (`cacheContainer`, `noiseContainer`). The
modifier attaches `node.userData.container` (`modifiers/cache-container.ts`);
the material's renderable sets `ownsChildren` so the main pass skips the
children, and in `draw` calls `container.render(frame)`, which uses
`ctx.drawChildren(node, frame)` to draw them, sorted like the main pass, into
the target. The plane then samples it at `gl_FragCoord.xy / resolution`.

### Supported so far

- `NOISE_CONTAINER` (`materials/noise-container.ts`): a plane showing an image, or its container's children, wobbled by a scrolling noise map (heat haze, water). Noise maps repeat.
- `SPINE_WITH_NOISE` (`materials/spine-with-noise.ts`): a Spine rig whose texture lookups are wobbled by a noise map (clouds, fountain water).
- `CACHE_DISPLAY` (`materials/cache-display.ts`): shows a cacheContainer's children as one layer, with one opacity and the event's offset shadow/stroke; blurs are not implemented (all 0 in the dump).
- `CACHE_2shadow` (`materials/cache-2shadow.ts`): CACHE_DISPLAY with the event's newer fragment shader.
- `start_bilingbiling` (`materials/start-bilingbiling.ts`): a star image that twinkles cell by cell.
- `noiseContainer` (`modifiers/noise-container.ts`): draws the node's children into a texture for its NOISE_CONTAINER plane.
- `cacheContainer` (`modifiers/cache-container.ts`): the same for CACHE_DISPLAY / CACHE_2shadow planes (`target` is not supported).
- `movieclip` (`modifiers/movieclip.ts`): loops a named timeline on its own node (the export script inlines it into `data.timeline`).

## Making a Spine part tappable

The event's taps are DOM hotspots over the canvas that start a timeline
range and play a sound. To do the same, put a real `<button>` over the part
and keep it placed on every frame:

```tsx
const place = () => {
  const r = player.screenBounds("p3_ying", { slots: ["y_抽签盒", "y_签"] });
  if (!r) return;
  Object.assign(button.style, {
    transform: `translate(${r.x}px, ${r.y}px)`,
    width: `${Math.max(56, r.width)}px`,
    height: `${Math.max(56, r.height)}px`,
  });
};
player.on("frame", place);

button.onclick = async () => {
  const sound = new Audio("/hoyo/shrine/effect_fortune_draw.mp3");
  void sound.play().catch(() => {});
  await player.play({ start: 81, end: 232 });   // the event's interaction range
  // or, for a single rig animation:
  // player.playAnimation("p03_paimeng", "icon_in", { then: "b", thenLoop: true });
};
```

- Slot names come from the rig JSON (`rigs/<rig>.json`, `slots[].name`).
- Interaction ranges and sounds are in the event's app chunk: look for `timelineId` with `start`/`end` options, and for the `medias/` sound list.
- For a canvas-level tap without a button, use `player.hitTest(e.clientX, e.clientY, node, { slots })`. A real button is better for keyboard and screen readers.

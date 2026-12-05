#!/usr/bin/env node
/* eslint-disable @typescript-eslint/no-require-imports -- plain Node CommonJS script */
/*
 * hoyo-export: cut one scene out of the HoYoverse event dump and write it to
 * public/hoyo/<slug>/ for the player in src/components/hoyo/.
 *
 * Usage
 *   node scripts/hoyo-export.cjs --ev <ev folder> --scene <scene id> --slug <slug> [options]
 *
 * Required
 *   --ev <dir>          The event dump (has scenes/, img/, rigs/, src/).
 *   --scene <id>        Scene id, e.g. scene_p03 (reads <ev>/scenes/<id>.json).
 *   --slug <slug>       Output folder name: public/hoyo/<slug>/.
 *
 * Options
 *   --timeline <file>   Timeline file in <ev>/scenes/, e.g. p03.json. The event's own UI
 *                       clips (journey_comment_mask, cut, cut_top, cut_down) are always dropped,
 *                       and so is any clip whose node was dropped.
 *   --root <name>       Keep only the subtree under this node (its ancestors' transforms
 *                       are folded in as empty groups so the layout does not move).
 *   --drop a,b          Remove these nodes and everything under them.
 *   --hide a,b          Keep these nodes but start them hidden (visible: false).
 *   --show a,b          Start these nodes visible (e.g. Lumine, who is hidden in their graph).
 *   --sound <path>      Copy a sound into the folder. A path under the event base
 *                       (medias/effect_x.hash..mp3) is fetched from the event site, or
 *                       read from <ev>/medias/ if it was saved there. Repeatable.
 *   --quality <n>       WebP quality for textures (default 88). Alpha is kept lossless.
 *   --png               Keep PNGs instead of converting to WebP.
 *   --out <dir>         Output parent folder (default public/hoyo).
 *
 * Example (the shrine page)
 *   node scripts/hoyo-export.cjs --ev "$EV" --scene scene_p03 --timeline p03.json \
 *     --slug shrine --drop journey_comment_mask,cut_all,p3_kong --show p3_ying \
 *     --sound medias/effect_fortune_draw.7396a823..mp3
 *
 * Output (public/hoyo/<slug>/)
 *   scene.json     { id, sceneConfig, camera, children, geometries, materials, textures, rigs }
 *                  materials = the event's shader defaults (uniforms/defines/blend flags) for
 *                  every material id the subtree uses, so the player can merge node overrides.
 *                  textures = { <image id>: "tex/<file>" }, rigs = { <rig>: "rigs/<rig>" }.
 *                  Textures include shader defaults a node does not override (e.g. noise maps).
 *                  movieclip modifiers get their named timeline inlined as data.timeline.
 *   timeline.json  The timeline, keyed by name, as in the event ({ p03: {type:1, clips, cues} }).
 *   tex/*.webp     Plane and particle textures.
 *   rigs/<rig>.json, rigs/<rig>.atlas, rigs/<page>.webp   Spine rigs (atlas page names rewritten).
 *   *.mp3          Sounds passed with --sound.
 *
 * sharp comes from next's optional dependency; if it is missing, set SHARP_PATH to a
 * node_modules/sharp folder.
 */
"use strict";

const fs = require("fs");
const path = require("path");

const EVENT_BASE = "https://act.hoyoverse.com/ys/event/e20260928-review-kkmxf9/";
const UI_CLIPS = new Set(["journey_comment_mask", "cut", "cut_top", "cut_down"]);

function parseArgs(argv) {
  const out = { drop: [], hide: [], show: [], sound: [], quality: 88, png: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => argv[++i];
    switch (a) {
      case "--ev": out.ev = next(); break;
      case "--scene": out.scene = next(); break;
      case "--slug": out.slug = next(); break;
      case "--timeline": out.timeline = next(); break;
      case "--root": out.root = next(); break;
      case "--drop": out.drop.push(...next().split(",").filter(Boolean)); break;
      case "--hide": out.hide.push(...next().split(",").filter(Boolean)); break;
      case "--show": out.show.push(...next().split(",").filter(Boolean)); break;
      case "--sound": out.sound.push(next()); break;
      case "--quality": out.quality = Number(next()); break;
      case "--png": out.png = true; break;
      case "--out": out.out = next(); break;
      case "-h":
      case "--help":
        console.log(fs.readFileSync(__filename, "utf8").split("*/")[0]);
        process.exit(0);
        break;
      default:
        throw new Error(`Unknown option ${a}`);
    }
  }
  for (const k of ["ev", "scene", "slug"]) if (!out[k]) throw new Error(`--${k} is required (see --help)`);
  return out;
}

function loadSharp() {
  const tries = [process.env.SHARP_PATH, "sharp"].filter(Boolean);
  for (const t of tries) {
    try {
      return require(t);
    } catch {
      /* try the next */
    }
  }
  throw new Error("sharp not found; set SHARP_PATH=/path/to/node_modules/sharp");
}

/** Find a node by name anywhere in the tree; returns [node, ancestors]. */
function findNode(node, name, chain = []) {
  if (node.name === name) return [node, chain];
  for (const c of node.children || []) {
    const r = findNode(c, name, [...chain, node]);
    if (r) return r;
  }
  return null;
}

function walk(node, fn) {
  fn(node);
  for (const c of node.children || []) walk(c, fn);
}

async function main() {
  const opt = parseArgs(process.argv.slice(2));
  const ev = path.resolve(opt.ev);
  const outDir = path.resolve(opt.out || path.join(__dirname, "..", "public", "hoyo"), opt.slug);
  const sceneFile = path.join(ev, "scenes", `${opt.scene}.json`);
  const all = JSON.parse(fs.readFileSync(path.join(ev, "scenes", "scene.json"), "utf8"));
  const scene = fs.existsSync(sceneFile)
    ? JSON.parse(fs.readFileSync(sceneFile, "utf8"))
    : all.sceneList.find((s) => s.id === opt.scene);
  if (!scene) throw new Error(`No scene ${opt.scene}`);

  // 1. Cut the tree.
  let children = scene.children;
  if (opt.root) {
    const found = findNode(scene, opt.root);
    if (!found) throw new Error(`No node named ${opt.root}`);
    const [node, chain] = found;
    // Keep the ancestors as bare groups so their transforms still apply.
    let sub = node;
    for (let i = chain.length - 1; i >= 1; i--) {
      const a = chain[i];
      const keep = { ...a, children: [sub] };
      delete keep.material;
      delete keep.geometry;
      sub = keep;
    }
    children = [sub];
  }
  const drop = new Set(opt.drop);
  const dropped = new Set();
  const prune = (list) =>
    (list || [])
      .filter((n) => {
        if (drop.has(n.name)) {
          walk(n, (d) => dropped.add(d.name));
          return false;
        }
        return true;
      })
      .map((n) => ({ ...n, children: prune(n.children) }));
  children = prune(children);
  const missing = [...drop].filter((n) => !dropped.has(n));
  if (missing.length) console.warn("warning: --drop names not found:", missing.join(", "));

  const hide = new Set(opt.hide);
  const show = new Set(opt.show);
  const root = { children };
  walk(root, (n) => {
    if (hide.has(n.name)) n.visible = false;
    if (show.has(n.name)) n.visible = true;
    delete n.uuid;
  });

  // 2. Collect what the subtree uses.
  const geometries = {};
  const materialIds = new Set();
  const images = new Set();
  const rigs = new Set();
  walk(root, (n) => {
    if (n.geometry && n.geometry.id && all.geometries[n.geometry.id]) {
      geometries[n.geometry.id] = all.geometries[n.geometry.id];
    }
    for (const m of n.material || []) {
      materialIds.add(m.id);
      // Textures the node sets, plus the shader's defaults it does not override
      // (e.g. NOISE_CONTAINER's noiseMap "common_noise").
      const merged = {};
      for (const u of (all.shaderMap[m.id] && all.shaderMap[m.id].uniforms) || []) merged[u.key] = u;
      for (const u of m.uniforms || []) merged[u.key] = u;
      for (const u of Object.values(merged)) {
        if (u.type === "t" && u.value && typeof u.value === "string") images.add(u.value);
      }
    }
    if (n.type === 3 && n.spine && n.spine.id) rigs.add(n.spine.id);
  });
  const materials = {};
  for (const id of materialIds) if (all.shaderMap[id]) materials[id] = all.shaderMap[id];

  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(path.join(outDir, "tex"), { recursive: true });
  fs.mkdirSync(path.join(outDir, "rigs"), { recursive: true });

  const sharp = opt.png ? null : loadSharp();
  const ext = opt.png ? "png" : "webp";
  const writeImage = async (src, dest) => {
    if (opt.png) {
      fs.copyFileSync(src, dest);
      return;
    }
    // exact keeps the colour under transparent pixels, so straight-alpha
    // filtering fringes match the original PNGs.
    await sharp(src)
      .webp({ quality: opt.quality, alphaQuality: 100, exact: true, effort: 6 })
      .toFile(dest);
  };

  // 3. Plane and particle textures.
  const textures = {};
  for (const id of images) {
    const file = ["png", "jpg", "webp"].map((e) => path.join(ev, "img", `${id}.${e}`)).find((f) => fs.existsSync(f));
    if (!file) {
      console.warn(`warning: no image for texture "${id}"`);
      continue;
    }
    const rel = `tex/${id}.${ext}`;
    await writeImage(file, path.join(outDir, rel));
    textures[id] = rel;
  }

  // 4. Rigs: json as is, atlas with page names pointing at the converted pages.
  const rigMap = {};
  for (const name of rigs) {
    const dir = path.join(ev, "rigs", name);
    if (!fs.existsSync(dir)) {
      console.warn(`warning: no rig "${name}"`);
      continue;
    }
    let atlas = fs.readFileSync(path.join(dir, `${name}.atlas`), "utf8");
    const pages = atlas
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => /\.(png|jpg|webp)$/i.test(l));
    for (const page of pages) {
      const base = page.replace(/\.(png|jpg|webp)$/i, "");
      const outPage = `${base}.${ext}`;
      await writeImage(path.join(dir, page), path.join(outDir, "rigs", outPage));
      atlas = atlas.split(/\r?\n/).map((l) => (l.trim() === page ? outPage : l)).join("\n");
    }
    fs.writeFileSync(path.join(outDir, "rigs", `${name}.atlas`), atlas);
    // Minify the json; the rigs ship pretty-printed.
    const json = JSON.parse(fs.readFileSync(path.join(dir, `${name}.json`), "utf8"));
    fs.writeFileSync(path.join(outDir, "rigs", `${name}.json`), JSON.stringify(json));
    rigMap[name] = `rigs/${name}`;
  }

  // movieclip modifiers play a named timeline on their node; inline it so the
  // player does not need the whole timeline file (their getTimeline(node, trackName)).
  if (opt.timeline) {
    const tlAll = JSON.parse(fs.readFileSync(path.join(ev, "scenes", opt.timeline), "utf8"));
    walk(root, (n) => {
      for (const m of n.modifier || []) {
        if (m.id !== "movieclip" || !m.data || !m.data.trackName) continue;
        if (tlAll[m.data.trackName]) m.data = { ...m.data, timeline: tlAll[m.data.trackName] };
        else console.warn(`warning: movieclip ${n.name}: no timeline "${m.data.trackName}"`);
      }
    });
  }

  const outScene = {
    id: scene.id,
    sceneConfig: scene.sceneConfig,
    camera: scene.camera,
    children: root.children,
    geometries,
    materials,
    textures,
    rigs: rigMap,
  };
  fs.writeFileSync(path.join(outDir, "scene.json"), JSON.stringify(outScene));

  // 5. Timeline.
  if (opt.timeline) {
    const tl = JSON.parse(fs.readFileSync(path.join(ev, "scenes", opt.timeline), "utf8"));
    const keep = (clip) => {
      if (clip.type === 1) {
        clip.clips = (clip.clips || []).filter(keep);
        return true;
      }
      const target = String(clip.name || "").split(".")[0];
      return !UI_CLIPS.has(target) && !dropped.has(target);
    };
    for (const k of Object.keys(tl)) keep(tl[k]);
    fs.writeFileSync(path.join(outDir, "timeline.json"), JSON.stringify(tl));
  }

  // 6. Sounds.
  for (const s of opt.sound) {
    const name = path.basename(s).replace(/\.[0-9a-f]{8}\.\.?/, ".");
    const local = path.join(ev, s);
    let buf;
    if (fs.existsSync(local)) buf = fs.readFileSync(local);
    else {
      const res = await fetch(EVENT_BASE + s);
      if (!res.ok) throw new Error(`fetch ${s}: ${res.status}`);
      buf = Buffer.from(await res.arrayBuffer());
      fs.mkdirSync(path.dirname(local), { recursive: true });
      fs.writeFileSync(local, buf);
    }
    fs.writeFileSync(path.join(outDir, name), buf);
  }

  // Report.
  let total = 0;
  const sizes = [];
  const list = (d) => {
    for (const f of fs.readdirSync(d)) {
      const p = path.join(d, f);
      if (fs.statSync(p).isDirectory()) list(p);
      else {
        const sz = fs.statSync(p).size;
        total += sz;
        sizes.push([path.relative(outDir, p), sz]);
      }
    }
  };
  list(outDir);
  sizes.sort((a, b) => b[1] - a[1]);
  console.log(`wrote ${outDir}`);
  for (const [f, sz] of sizes.slice(0, 12)) console.log(`  ${(sz / 1024).toFixed(1).padStart(8)} KB  ${f}`);
  console.log(`  total ${(total / 1024).toFixed(1)} KB in ${sizes.length} files`);
  console.log(`  rigs: ${[...rigs].join(", ")}`);
  console.log(`  materials: ${[...materialIds].join(", ")}`);
}

main().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});

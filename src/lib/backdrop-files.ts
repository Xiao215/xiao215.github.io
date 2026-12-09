// Build-time list of every file the shrine backdrop's player will fetch, read
// from its exported scene (scene.json, and each rig's atlas for the atlas page
// images). The backdrop downloads them all at once as soon as the page
// hydrates, instead of one step after another once the page is idle.

import { readFileSync } from "node:fs";
import path from "node:path";
import { BACKDROP_SRC } from "@/components/hoyo-backdrop-frame";

type SceneFiles = { textures: Record<string, string>; rigs: Record<string, string> };

export function backdropFiles(src = BACKDROP_SRC): string[] {
  try {
    const dir = path.join(process.cwd(), "public", src);
    const scene = JSON.parse(readFileSync(path.join(dir, "scene.json"), "utf8")) as SceneFiles;
    const files = ["scene.json", "timeline.json", ...Object.values(scene.textures)];
    for (const rig of Object.values(scene.rigs)) {
      files.push(`${rig}.json`, `${rig}.atlas`);
      // Atlas page names are the lines that name an image file.
      const atlas = readFileSync(path.join(dir, `${rig}.atlas`), "utf8");
      const folder = path.posix.dirname(rig);
      for (const line of atlas.split(/\r?\n/)) {
        const name = line.trim();
        if (/^[^:]+\.(webp|png|jpe?g)$/i.test(name)) files.push(path.posix.join(folder, name));
      }
    }
    return files.map((f) => `${src}${f}`);
  } catch {
    // Without the list the player still loads everything itself, just later.
    return [];
  }
}

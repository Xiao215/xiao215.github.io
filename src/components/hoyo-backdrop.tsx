"use client";

// Site-wide backdrop: the sakura tree, torii, lanterns and falling petals from
// the shrine scene of the Genshin Impact 2026 review event, drawn behind every
// page. A still of the scene (a ~40 KB WebP) is in the page's HTML, so it shows
// as soon as the page does, even on a slow connection. On hydration the
// backdrop starts downloading the player and every scene file at once; the
// live scene mounts once the page is idle and fades in over the still, framed
// to match it. It never takes pointer events, pauses while the tab is hidden,
// shows a still frame under reduced motion, and keeps just the poster for data
// savers, when WebGL is missing or when the scene fails. Pages under
// /scenes/<slug>/ and the book draw their own scene, so it renders nothing
// there: one WebGL scene at a time.

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { HoyoScene } from "@/components/hoyo/hoyo-scene";
import { BACKDROP_POSTER, BACKDROP_SRC, backdropFrame } from "@/components/hoyo-backdrop-frame";

/** The live scene starts on the settled frame, the one the poster shows, so the fade is seamless. */
const SETTLED = { start: 91, end: 91 };
const STILL = { frame: 91, time: 2 };
/** Deep indigo between the art's night sky and the site's own background (also in globals.css). */
const CLEAR: [number, number, number] = [0x1d / 255, 0x1e / 255, 0x36 / 255];

/**
 * Pages that cover the whole screen with their own scene: /scenes/<slug>/
 * and the book's room. Drawing the backdrop under them would be wasted work.
 */
function coversBackdrop(pathname: string | null) {
  const path = (pathname ?? "/").replace(/\/+$/, "");
  return path.startsWith("/scenes/") || path === "/book";
}

function hasWebGL() {
  try {
    const c = document.createElement("canvas");
    const gl = c.getContext("webgl2") ?? c.getContext("webgl");
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return !!gl;
  } catch {
    return false;
  }
}

function saveData() {
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return !!conn?.saveData;
}

/** Requests kept alive so the browser's image cache holds them until the player asks. */
let warmed: HTMLImageElement[] | null = null;

/**
 * Fetch the player's code and every scene file in parallel, so that by the
 * time the scene mounts, its loads (scene.json, then textures and atlases,
 * then the atlas images) come from cache instead of a chain of round trips.
 * Images go through an <img> with the same CORS mode as spine's loader.
 */
function warmBackdrop(files: string[]) {
  if (warmed) return;
  warmed = [];
  void import("@/components/hoyo/player").catch(() => {});
  for (const url of files) {
    if (/\.(webp|png|jpe?g)$/i.test(url)) {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.decoding = "async";
      img.fetchPriority = "low";
      img.src = url;
      warmed.push(img);
    } else {
      void fetch(url, { priority: "low" } as RequestInit).catch(() => {});
    }
  }
}

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

export function HoyoBackdrop({ files = [] }: { files?: string[] }) {
  const pathname = usePathname();
  const off = coversBackdrop(pathname);
  const hostRef = useRef<HTMLDivElement>(null);
  const [live, setLive] = useState(false);
  const [state, setState] = useState<"poster" | "ready" | "failed">("poster");

  // Frame the poster and the side melt from the backdrop's real box (the
  // inline script in layout.tsx only had the window to go on).
  useIsoLayoutEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const apply = () => {
      const { width, height } = host.getBoundingClientRect();
      if (!width || !height) return;
      const f = backdropFrame(width, height);
      host.style.setProperty("--backdrop-view", f.vh.toFixed(2));
      host.style.setProperty("--backdrop-edge", `${f.edge.toFixed(1)}px`);
    };
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(host);
    return () => ro.disconnect();
  }, [off]);

  // Start the downloads now; mount the scene once the page is idle. Data
  // savers and browsers without WebGL keep the poster.
  useEffect(() => {
    if (live || off || saveData() || !hasWebGL()) return;
    warmBackdrop(files);
    const go = () => setLive(true);
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(go, { timeout: 2500 });
      return () => window.cancelIdleCallback(id);
    }
    const id = window.setTimeout(go, 600);
    return () => window.clearTimeout(id);
  }, [live, off, files]);

  if (off) return null;
  return (
    <div ref={hostRef} aria-hidden="true" className="hoyo-backdrop" data-state={state}>
      {/* A plain <img> so the browser finds it in the HTML; next/image adds nothing in a static export. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="hoyo-backdrop__poster" src={BACKDROP_POSTER} alt="" decoding="async" fetchPriority="high" />
      {live && state !== "failed" && (
        <LiveScene onReady={() => setState("ready")} onError={() => setState("failed")} />
      )}
      <div className="hoyo-backdrop__edges" />
      <div className="hoyo-backdrop__scrim" />
    </div>
  );
}

function LiveScene({ onReady, onError }: { onReady: () => void; onError: () => void }) {
  // Phones keep to 30fps so scrolling stays smooth; elsewhere the petals and
  // lanterns move at 60, where 30 reads as stutter next to the scroll.
  const [fps] = useState(() => (matchMedia("(pointer: coarse)").matches ? 30 : 60));
  const focus = useCallback((w: number, h: number) => backdropFrame(w, h).focus, []);

  return (
    <HoyoScene
      src={BACKDROP_SRC}
      className="hoyo-backdrop__live"
      fit="cover"
      focus={focus}
      sway="idle"
      maxPixelRatio={1.5}
      // No multisampling: it looks the same under the scrim and leaves the
      // GPU free for scrolling.
      maxFps={fps}
      antialias={false}
      background={CLEAR}
      autoplay={SETTLED}
      stillFrame={STILL}
      style={{ position: "absolute", inset: 0 }}
      onReady={onReady}
      onError={onError}
    />
  );
}

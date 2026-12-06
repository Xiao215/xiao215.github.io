"use client";

// Site-wide backdrop: the sakura tree, torii, lanterns and falling petals from
// the shrine scene of the Genshin Impact 2026 review event, drawn behind every
// page. It mounts once the page is idle and fades in after its first frame;
// until then the site's own dark background shows. It never takes pointer
// events, pauses while the tab is hidden, shows a still frame under reduced
// motion, and renders nothing if WebGL is missing. Pages under /scenes/<slug>/
// and the book draw their own scene, so it unmounts there: one WebGL scene at
// a time.

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { HoyoScene } from "@/components/hoyo/hoyo-scene";

const SRC = "/hoyo/shrine-backdrop/";
/** The event's camera settles from frame 0 to 91; start partway so the arrival is a gentle drift. */
const INTRO = { start: 40, end: 91 };
const STILL = { frame: 91, time: 2 };
/** Deep indigo between the art's night sky and the site's own background (also in globals.css). */
const CLEAR: [number, number, number] = [0x1d / 255, 0x1e / 255, 0x36 / 255];
/** The event's design frame, in world units at z = 0. */
const FRAME = { w: 750, h: 1668 };
/** Half the width of the painted backdrop, in world units. Past it is only the clear colour. */
const ART_HALF = 440;
/** World y at the top of the screen: just above the canopy, below the empty top of the sky. */
const TOP = 790;

/**
 * How much of the art's height to show, by width / height. Phones see the tree,
 * the torii and the path; wide screens see the canopy, the torii and the steps,
 * with the art as a tall panel whose sides melt into the clear colour.
 */
function visibleHeight(aspect: number) {
  const t = Math.min(1, Math.max(0, (aspect - 0.5) / 0.8));
  return 1250 + (920 - 1250) * t;
}

/** Framing for the player, plus where the art's left edge lands in CSS px. */
function frame(w: number, h: number) {
  const vh = visibleHeight(w / h);
  const k = h / vh;
  const cover = Math.max(w / FRAME.w, h / FRAME.h);
  const edge = Math.max(0, w / 2 - ART_HALF * k);
  return { focus: { x: 0, y: TOP - vh / 2, zoom: k / cover }, edge };
}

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

export function HoyoBackdrop() {
  const pathname = usePathname();
  const off = coversBackdrop(pathname);
  const [idle, setIdle] = useState(false);

  // Wait until the page is interactive, and skip it for data savers and when WebGL is missing.
  useEffect(() => {
    if (idle || off) return;
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (conn?.saveData) return;
    const go = () => {
      if (hasWebGL()) setIdle(true);
    };
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(go, { timeout: 2500 });
      return () => window.cancelIdleCallback(id);
    }
    const id = window.setTimeout(go, 600);
    return () => window.clearTimeout(id);
  }, [idle, off]);

  if (!idle || off) return null;
  return <ShrineBackdrop />;
}

function ShrineBackdrop() {
  const hostRef = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  // Phones keep to 30fps so scrolling stays smooth; elsewhere the petals and
  // lanterns move at 60, where 30 reads as stutter next to the scroll.
  const [fps] = useState(() => (matchMedia("(pointer: coarse)").matches ? 30 : 60));

  // The player asks for its framing on every resize; keep the side melt in step.
  const focus = useCallback((w: number, h: number) => {
    const f = frame(w, h);
    hostRef.current?.style.setProperty("--backdrop-edge", `${f.edge.toFixed(1)}px`);
    return f.focus;
  }, []);

  if (state === "failed") return null;
  return (
    <div ref={hostRef} aria-hidden="true" className="hoyo-backdrop" data-state={state}>
      <HoyoScene
        src={SRC}
        fit="cover"
        focus={focus}
        sway="idle"
        maxPixelRatio={1.5}
        // No multisampling: it looks the same under the scrim and leaves the
        // GPU free for scrolling.
        maxFps={fps}
        antialias={false}
        background={CLEAR}
        autoplay={INTRO}
        stillFrame={STILL}
        style={{ position: "absolute", inset: 0 }}
        onReady={() => setState("ready")}
        onError={() => setState("failed")}
      />
      <div className="hoyo-backdrop__edges" />
      <div className="hoyo-backdrop__scrim" />
    </div>
  );
}

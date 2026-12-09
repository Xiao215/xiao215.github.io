// Framing for the site-wide shrine backdrop, shared by the live scene
// (hoyo-backdrop.tsx), its still poster, and the inline script in layout.tsx
// that sizes the poster before any bundle has loaded. Plain values only, so a
// server component can import it.

export const BACKDROP_SRC = "/hoyo/shrine-backdrop/";

/**
 * A still of the scene's settled frame (timeline frame 91, 2 s of Spine idle),
 * covering the art panel: world x -ART_HALF..ART_HALF, y TOP-MAX_VIEW..TOP.
 * It shows with the page and the live scene fades in over it. Re-render it if
 * the scene or the framing below changes (see the memory note on the backdrop).
 */
export const BACKDROP_POSTER = `${BACKDROP_SRC}poster.webp`;

/** The event's design frame, in world units at z = 0. */
export const FRAME = { w: 750, h: 1668 };
/** Half the width of the painted backdrop, in world units. Past it is only the clear colour. */
export const ART_HALF = 440;
/** World y at the top of the screen: just above the canopy, below the empty top of the sky. */
export const TOP = 790;
/** Visible world height on the narrowest screens, and on the widest. */
const MAX_VIEW = 1250;
const MIN_VIEW = 920;

/**
 * How much of the art's height to show, by width / height. Phones see the tree,
 * the torii and the path; wide screens see the canopy, the torii and the steps,
 * with the art as a tall panel whose sides melt into the clear colour.
 */
export function visibleHeight(aspect: number) {
  const t = Math.min(1, Math.max(0, (aspect - 0.5) / 0.8));
  return MAX_VIEW + (MIN_VIEW - MAX_VIEW) * t;
}

/** Framing for the player, plus where the art's left edge lands in CSS px. */
export function backdropFrame(w: number, h: number) {
  const vh = visibleHeight(w / h);
  const k = h / vh;
  const cover = Math.max(w / FRAME.w, h / FRAME.h);
  const edge = Math.max(0, w / 2 - ART_HALF * k);
  return { focus: { x: 0, y: TOP - vh / 2, zoom: k / cover }, edge, vh };
}

/**
 * Runs in <head> before first paint: sets --backdrop-view-root (the visible
 * world height, as visibleHeight gives it) on <html>, so the poster and the
 * side melt are framed right before React hydrates. The component then
 * measures the real backdrop box and sets --backdrop-view on it.
 */
export const BACKDROP_FRAME_SCRIPT = `(function(){var d=document.documentElement;function f(){var t=Math.min(1,Math.max(0,(innerWidth/innerHeight-.5)/.8));d.style.setProperty("--backdrop-view-root",String(${MAX_VIEW}+${MIN_VIEW - MAX_VIEW}*t))}f();addEventListener("resize",f)})()`;

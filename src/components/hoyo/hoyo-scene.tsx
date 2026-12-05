"use client";

// React wrapper for mountHoyoScene. Lazy-loads the player (and spine-webgl) on
// the client, caps the pixel ratio, pauses while the tab is hidden or the
// canvas is off screen, shows a still frame under prefers-reduced-motion, and
// disposes the GL context on unmount. Children render on top of the canvas
// (put buttons and captions there).

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import type { HoyoOptions, HoyoPlayer } from "./player";

export type HoyoSceneProps = Omit<HoyoOptions, "still"> & {
  className?: string;
  /** Inline styles for the wrapper. It is position: relative unless style.position says otherwise. */
  style?: CSSProperties;
  /** Short description of the picture for screen readers. */
  label?: string;
  /** Still frame for reduced motion: timeline frame and seconds of Spine idle. Default: the first hold. */
  stillFrame?: { frame?: number; time?: number };
  /** Called once the scene is loaded and drawn. */
  onReady?: (player: HoyoPlayer, info: { reducedMotion: boolean }) => void;
  onError?: (err: unknown) => void;
  children?: ReactNode;
};

export function HoyoScene({
  className,
  style,
  label,
  stillFrame,
  onReady,
  onError,
  children,
  ...options
}: HoyoSceneProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  // The scene mounts once per src; later option changes are ignored on purpose
  // (remount with a key to change them).
  const latest = useRef({ options, stillFrame, onReady, onError });
  useEffect(() => {
    latest.current = { options, stillFrame, onReady, onError };
  });

  const src = options.src;
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let player: HoyoPlayer | null = null;
    let cancelled = false;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const { options: opts, stillFrame: still } = latest.current;

    import("./player")
      .then(({ mountHoyoScene }) => {
        if (cancelled) return;
        player = mountHoyoScene(host, {
          maxPixelRatio: 2,
          autoPause: true,
          ...opts,
          src,
          still: reduce ? (still ?? true) : undefined,
        });
        const p = player;
        p.ready.then(
          () => {
            if (!cancelled) latest.current.onReady?.(p, { reducedMotion: reduce });
          },
          (err) => {
            if (!cancelled) latest.current.onError?.(err);
          },
        );
      })
      .catch((err) => latest.current.onError?.(err));

    return () => {
      cancelled = true;
      player?.dispose();
      player = null;
    };
  }, [src]);

  return (
    <div className={className} style={{ position: "relative", overflow: "hidden", ...style }}>
      <div ref={hostRef} role="img" aria-label={label} style={{ position: "absolute", inset: 0 }} />
      {children}
    </div>
  );
}

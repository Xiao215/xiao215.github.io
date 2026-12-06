"use client";

// What every /scenes/<slug>/ page shares: the tap target that follows a node
// in the scene, the event's sound effect, the nav over the top and the caption
// with the HoYoverse credit along the bottom.

import { useCallback, useEffect, useMemo, useRef, type ReactNode } from "react";
import type { HoyoPlayer } from "@/components/hoyo/player";
import { SiteNav } from "@/components/site-nav";

/** Smallest tap target, in CSS px. */
export const MIN_TAP = 56;

type BoundsOptions = Parameters<HoyoPlayer["screenBounds"]>[1];

/**
 * A button that sits over `node` (or just some of its slots) and follows it
 * every frame and on resize. Pass `attach` the player from onReady. Pass
 * module-level constants: `place` is rebuilt when they change.
 */
export function useTapTarget(node: string, opts?: BoundsOptions) {
  const playerRef = useRef<HoyoPlayer | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const lastRef = useRef("");

  const place = useCallback(() => {
    const p = playerRef.current;
    const b = buttonRef.current;
    if (!p || !b) return;
    const r = p.screenBounds(node, opts);
    if (!r) return;
    const w = Math.max(MIN_TAP, r.width);
    const h = Math.max(MIN_TAP, r.height);
    const x = r.x + r.width / 2 - w / 2;
    const y = r.y + r.height / 2 - h / 2;
    // This runs every frame; only touch the DOM when the box actually moved,
    // since a size change makes the browser lay the page out again.
    const key = `${x.toFixed(1)} ${y.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}`;
    if (key === lastRef.current) return;
    lastRef.current = key;
    b.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    b.style.width = `${w.toFixed(1)}px`;
    b.style.height = `${h.toFixed(1)}px`;
  }, [node, opts]);

  const attach = useCallback(
    (player: HoyoPlayer) => {
      playerRef.current = player;
      player.on("frame", place);
      place();
    },
    [place],
  );

  useEffect(() => {
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [place]);

  return { playerRef, buttonRef, place, attach };
}

/**
 * The scene's sound effect. play() starts it from the top; unlock() primes it
 * inside a tap, for a sound that plays later from a timer (iOS only lets
 * audio start from a gesture). It stops when the scene unmounts.
 */
export function useSceneSound(src: string) {
  const soundRef = useRef<HTMLAudioElement | null>(null);
  useEffect(
    () => () => {
      soundRef.current?.pause();
      soundRef.current = null;
    },
    [],
  );
  return useMemo(() => {
    const get = () => (soundRef.current ??= new Audio(src));
    return {
      play() {
        const sound = get();
        sound.currentTime = 0;
        void sound.play().catch(() => {});
      },
      unlock() {
        const sound = get();
        sound.muted = true;
        void sound.play().then(
          () => {
            sound.pause();
            sound.muted = false;
            sound.currentTime = 0;
          },
          () => {},
        );
      },
    };
  }, [src]);
}

/** The site nav, floating over the scene. */
export function SceneNav() {
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-40">
      <div className="pointer-events-auto mx-auto w-[calc(100%_-_2rem)] max-w-6xl pt-4 sm:w-[calc(100%_-_5rem)] sm:pt-8">
        <SiteNav />
      </div>
    </div>
  );
}

export const SCENE_CREDIT =
  "Art and animation © HoYoverse, from the Genshin Impact 2026 review event. Fan page, non-commercial.";

/** The title, the scene's line of text (children) and the credit, over a dark fade at the bottom. */
export function SceneCaption({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 bg-gradient-to-t from-black/70 via-black/30 to-transparent px-5 pb-5 pt-16 sm:px-10 sm:pb-8">
      <div className="mx-auto max-w-6xl">
        <h1 className="text-2xl font-semibold sm:text-3xl">{title}</h1>
        {children}
        <p className="mt-3 text-xs text-white/60">{SCENE_CREDIT}</p>
      </div>
    </div>
  );
}

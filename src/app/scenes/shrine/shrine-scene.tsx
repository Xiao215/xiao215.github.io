"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { HoyoScene } from "@/components/hoyo/hoyo-scene";
import type { HoyoPlayer } from "@/components/hoyo/player";
import { SiteNav } from "@/components/site-nav";

const SRC = "/hoyo/shrine/";
const SOUND = `${SRC}effect_fortune_draw.mp3`;
/** The event stops at frame 80 and plays 81-232 when the shrine is tapped. */
const HOLD = 80;
const DRAW = { start: 81, end: 232 };
/** Lumine's fortune box and the slip that pops out of it. */
const TARGET = { node: "p3_ying", slots: ["y_抽签盒", "y_签"] };
/** Smallest tap target, in CSS px. */
const MIN_TAP = 56;

/**
 * Keep the characters in frame when cover-fit crops a wide window. The art is
 * only as wide as the event's 750px frame, so wide windows cannot zoom out.
 */
function focus(width: number, height: number) {
  return width > height ? { x: 0, y: -40 } : { x: 0, y: 0 };
}

export function ShrineScene() {
  const playerRef = useRef<HoyoPlayer | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const soundRef = useRef<HTMLAudioElement | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "drawing" | "drawn">("loading");

  const place = useCallback(() => {
    const p = playerRef.current;
    const b = buttonRef.current;
    if (!p || !b) return;
    const r = p.screenBounds(TARGET.node, { slots: TARGET.slots });
    if (!r) return;
    const w = Math.max(MIN_TAP, r.width);
    const h = Math.max(MIN_TAP, r.height);
    const x = r.x + r.width / 2 - w / 2;
    const y = r.y + r.height / 2 - h / 2;
    b.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    b.style.width = `${w.toFixed(1)}px`;
    b.style.height = `${h.toFixed(1)}px`;
  }, []);

  const onReady = useCallback(
    (player: HoyoPlayer) => {
      playerRef.current = player;
      player.on("frame", place);
      place();
      setState("ready");
    },
    [place],
  );

  useEffect(() => {
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [place]);

  const draw = useCallback(() => {
    const p = playerRef.current;
    if (!p || state === "drawing" || state === "loading") return;
    if (!soundRef.current) soundRef.current = new Audio(SOUND);
    const sound = soundRef.current;
    sound.currentTime = 0;
    void sound.play().catch(() => {});
    setState("drawing");
    void p.play(DRAW).then(() => {
      place();
      setState("drawn");
    });
  }, [place, state]);

  return (
    <main className="fixed inset-0 overflow-hidden bg-[#0b0d1f] text-white">
      <HoyoScene
        src={SRC}
        fit="cover"
        focus={focus}
        sway="pointer"
        autoplay={{ start: 0, end: HOLD }}
        stillFrame={{ frame: HOLD, time: 1 }}
        background={[0.04, 0.05, 0.12]}
        label="Lumine and Paimon at a night shrine under a cherry tree, with a fox, lanterns and fireworks."
        style={{ position: "absolute", inset: 0 }}
        onReady={onReady}
      >
        <button
          ref={buttonRef}
          type="button"
          onClick={draw}
          disabled={state === "loading" || state === "drawing"}
          aria-label={state === "drawn" ? "Draw another fortune" : "Draw a fortune"}
          className="group absolute left-0 top-0 z-10 cursor-pointer rounded-full outline-none focus-visible:ring-2 focus-visible:ring-amber-200 disabled:cursor-default"
          style={{ width: MIN_TAP, height: MIN_TAP, opacity: state === "loading" ? 0 : 1 }}
        >
          {state === "ready" && (
            <span
              aria-hidden
              className="pointer-events-none absolute inset-0 m-auto size-12 animate-ping rounded-full border-2 border-amber-100/70 motion-reduce:animate-none"
            />
          )}
        </button>
      </HoyoScene>

      <div className="pointer-events-none fixed inset-x-0 top-0 z-40">
        <div className="pointer-events-auto mx-auto w-[calc(100%_-_2rem)] max-w-6xl pt-4 sm:w-[calc(100%_-_5rem)] sm:pt-8">
          <SiteNav />
        </div>
      </div>

      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 bg-gradient-to-t from-black/70 via-black/30 to-transparent px-5 pb-5 pt-16 sm:px-10 sm:pb-8">
        <div className="mx-auto max-w-6xl">
          <h1 className="text-2xl font-semibold sm:text-3xl">Fortune at the shrine</h1>
          <p className="mt-1 text-sm text-white/85 sm:text-base">
            {state === "drawn"
              ? "A great blessing! Tap the box again to draw another."
              : "Tap the red box in Lumine's hand to draw a fortune."}
          </p>
          <p className="mt-3 text-xs text-white/60">
            Art and animation © HoYoverse, from the Genshin Impact 2026 review event. Fan page,
            non-commercial.
          </p>
        </div>
      </div>
    </main>
  );
}

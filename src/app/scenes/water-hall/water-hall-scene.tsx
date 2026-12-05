"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { HoyoScene } from "@/components/hoyo/hoyo-scene";
import type { HoyoPlayer } from "@/components/hoyo/player";
import { SiteNav } from "@/components/site-nav";

const SRC = "/hoyo/water-hall/";
/** The event stops at frame 80 and plays 81-175 when Paimon is tapped. It has no sound here. */
const HOLD = 80;
const READ = { start: 81, end: 175 };
/** Paimon and her book. */
const TARGET = { node: "p13_paimeng", slots: ["pm_书", "pm_身体", "pm_脸", "pm_后发", "pm_手a", "pm_手b"] };
/** Smallest tap target, in CSS px. */
const MIN_TAP = 56;

/** On wide windows, keep Lumine, Paimon and the bubble above them in view. */
function focus(width: number, height: number) {
  return width > height ? { x: 0, y: 290, zoom: 0.92 } : { x: 0, y: 0 };
}

export function WaterHallScene() {
  const playerRef = useRef<HoyoPlayer | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "playing" | "done">("loading");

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

  const read = useCallback(() => {
    const p = playerRef.current;
    if (!p || state !== "ready") return;
    setState("playing");
    void p.play(READ).then(() => {
      place();
      setState("done");
    });
  }, [place, state]);

  return (
    <main className="fixed inset-0 overflow-hidden bg-[#0f2a26] text-white">
      <HoyoScene
        src={SRC}
        fit="cover"
        focus={focus}
        sway="pointer"
        autoplay={{ start: 0, end: HOLD }}
        stillFrame={{ frame: HOLD, time: 1 }}
        background={[0.06, 0.16, 0.15]}
        label="A green stone hall full of floating water bubbles. Lumine holds up a golden sword and Paimon floats beside her reading a book."
        style={{ position: "absolute", inset: 0 }}
        onReady={onReady}
      >
        <button
          ref={buttonRef}
          type="button"
          onClick={read}
          disabled={state !== "ready"}
          aria-label="Ask Paimon what she is reading"
          className="group absolute left-0 top-0 z-10 cursor-pointer rounded-full outline-none focus-visible:ring-2 focus-visible:ring-teal-200 disabled:cursor-default"
          style={{ width: MIN_TAP, height: MIN_TAP, opacity: state === "loading" ? 0 : 1 }}
        >
          {state === "ready" && (
            <span
              aria-hidden
              className="pointer-events-none absolute inset-0 m-auto size-12 animate-ping rounded-full border-2 border-teal-100/70 motion-reduce:animate-none"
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
          <h1 className="text-2xl font-semibold sm:text-3xl">The hall of water</h1>
          <p className="mt-1 text-sm text-white/85 sm:text-base">
            {state === "done"
              ? "Paimon found a picture in her book, and Lumine's sword lights up."
              : "Tap Paimon to see what she is reading."}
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

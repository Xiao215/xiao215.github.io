"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { HoyoScene } from "@/components/hoyo/hoyo-scene";
import type { HoyoPlayer } from "@/components/hoyo/player";
import { SiteNav } from "@/components/site-nav";

const SRC = "/hoyo/undersea/";
const SOUND = `${SRC}effect_chest_open.mp3`;
/** The event plays the sound straight away. */
const SOUND_DELAY = 0;
/** The event stops at frame 80 and plays 81-130 when the chest is tapped. */
const HOLD = 80;
const OPEN = { start: 81, end: 130 };
/** The little chest on the sea floor. */
const TARGET = { node: "p12_box", slots: ["箱", "盖关", "盖开"] };
/** Smallest tap target, in CSS px. */
const MIN_TAP = 56;

/**
 * The whole sea is drawn through one wobbling water plane exactly the size of
 * the event's frame, so the view must never run past it. Wide windows get a
 * portrait panel (see the wrapper) whose sides fade into the sea colour.
 */
function focus() {
  return { x: 0, y: 0 };
}

export function UnderseaScene() {
  const playerRef = useRef<HoyoPlayer | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const soundRef = useRef<HTMLAudioElement | null>(null);
  const timerRef = useRef<number | undefined>(undefined);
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
    return () => {
      window.removeEventListener("resize", place);
      window.clearTimeout(timerRef.current);
    };
  }, [place]);

  const open = useCallback(() => {
    const p = playerRef.current;
    if (!p || state === "playing" || state === "loading") return;
    if (!soundRef.current) soundRef.current = new Audio(SOUND);
    const sound = soundRef.current;
    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      sound.currentTime = 0;
      void sound.play().catch(() => {});
    }, SOUND_DELAY);
    setState("playing");
    void p.play(OPEN).then(() => {
      place();
      setState("done");
    });
  }, [place, state]);

  return (
    <main className="fixed inset-0 overflow-hidden bg-gradient-to-b from-[#3f8fb3] via-[#2b6f93] to-[#123a55] text-white">
      <div className="absolute inset-y-0 left-1/2 w-[min(100vw,72vh)] -translate-x-1/2 [@media(min-aspect-ratio:72/100)]:[mask-image:linear-gradient(to_right,transparent,black_7%,black_93%,transparent)]">
        <HoyoScene
          src={SRC}
          fit="cover"
          focus={focus}
          sway="pointer"
          autoplay={{ start: 0, end: HOLD }}
          stillFrame={{ frame: HOLD, time: 1 }}
          background={[0.04, 0.14, 0.2]}
          label="Lumine and Paimon swim through a sunlit sea with fish, seaweed, a round seal-like creature, a seahorse and a hermit crab. A small chest rests on the sea floor."
          style={{ position: "absolute", inset: 0 }}
          onReady={onReady}
        >
          <button
            ref={buttonRef}
            type="button"
            onClick={open}
            disabled={state === "loading" || state === "playing"}
            aria-label={state === "done" ? "Shut the chest and open it again" : "Open the chest"}
            className="group absolute left-0 top-0 z-10 cursor-pointer rounded-full outline-none focus-visible:ring-2 focus-visible:ring-cyan-200 disabled:cursor-default"
            style={{ width: MIN_TAP, height: MIN_TAP, opacity: state === "loading" ? 0 : 1 }}
          >
            {state === "ready" && (
              <span
                aria-hidden
                className="pointer-events-none absolute inset-0 m-auto size-12 animate-ping rounded-full border-2 border-cyan-100/70 motion-reduce:animate-none"
              />
            )}
          </button>
        </HoyoScene>
      </div>

      <div className="pointer-events-none fixed inset-x-0 top-0 z-40">
        <div className="pointer-events-auto mx-auto w-[calc(100%_-_2rem)] max-w-6xl pt-4 sm:w-[calc(100%_-_5rem)] sm:pt-8">
          <SiteNav />
        </div>
      </div>

      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 bg-gradient-to-t from-black/70 via-black/30 to-transparent px-5 pb-5 pt-16 sm:px-10 sm:pb-8">
        <div className="mx-auto max-w-6xl">
          <h1 className="text-2xl font-semibold sm:text-3xl">Treasure under the sea</h1>
          <p className="mt-1 text-sm text-white/85 sm:text-base">
            {state === "done"
              ? "A glowing fish dinner! Tap the chest to open it again."
              : "Tap the little chest on the sea floor to open it."}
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

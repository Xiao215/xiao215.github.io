"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { HoyoScene } from "@/components/hoyo/hoyo-scene";
import type { HoyoPlayer } from "@/components/hoyo/player";
import { SiteNav } from "@/components/site-nav";

const SRC = "/hoyo/aranara/";
const SOUND = `${SRC}effect_paimon_question.mp3`;
/** The event waits 1.5 s before the sound, to land on Paimon's puzzled taste. */
const SOUND_DELAY = 1500;
/** The event stops at frame 80 and plays 81-220 when the pot is tapped. */
const HOLD = 80;
const TASTE = { start: 81, end: 220 };
/** The pot in front of Lumine. */
const TARGET = { node: "p11_ying", slots: ["锅_锅"] };
/** Smallest tap target, in CSS px. */
const MIN_TAP = 56;

/** On wide windows, centre on the pot, Lumine, Paimon and the nearest Aranara. */
function focus(width: number, height: number) {
  return width > height ? { x: -10, y: -50, zoom: 0.84 } : { x: 0, y: 0 };
}

export function AranaraScene() {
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

  const taste = useCallback(() => {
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
    void p.play(TASTE).then(() => {
      place();
      setState("done");
    });
  }, [place, state]);

  return (
    <main className="fixed inset-0 overflow-hidden bg-[#10251c] text-white">
      <HoyoScene
        src={SRC}
        fit="cover"
        focus={focus}
        sway="pointer"
        autoplay={{ start: 0, end: HOLD }}
        stillFrame={{ frame: HOLD, time: 1 }}
        background={[0.06, 0.15, 0.11]}
        label="Lumine stirs a stone pot over a fire in a forest clearing. Paimon floats beside her and four Aranara gather round."
        style={{ position: "absolute", inset: 0 }}
        onReady={onReady}
      >
        <button
          ref={buttonRef}
          type="button"
          onClick={taste}
          disabled={state === "loading" || state === "playing"}
          aria-label={state === "done" ? "Stir the pot again" : "Stir the pot"}
          className="group absolute left-0 top-0 z-10 cursor-pointer rounded-full outline-none focus-visible:ring-2 focus-visible:ring-emerald-200 disabled:cursor-default"
          style={{ width: MIN_TAP, height: MIN_TAP, opacity: state === "loading" ? 0 : 1 }}
        >
          {state === "ready" && (
            <span
              aria-hidden
              className="pointer-events-none absolute inset-0 m-auto size-12 animate-ping rounded-full border-2 border-emerald-100/70 motion-reduce:animate-none"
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
          <h1 className="text-2xl font-semibold sm:text-3xl">Soup with the Aranara</h1>
          <p className="mt-1 text-sm text-white/85 sm:text-base">
            {state === "done"
              ? "Paimon isn't sure about the taste. Tap the pot to stir again."
              : "Tap the pot to stir the soup and give everyone a taste."}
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

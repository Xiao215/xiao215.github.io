"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { HoyoScene } from "@/components/hoyo/hoyo-scene";
import type { HoyoPlayer } from "@/components/hoyo/player";
import { SiteNav } from "@/components/site-nav";

const SRC = "/hoyo/fountain/";
const SOUND = `${SRC}effect_fountain_upgrade.mp3`;
/** The event holds at frame 80 and plays 81-231 when Paimon is tapped. */
const HOLD = 80;
const TAP = { start: 81, end: 231 };
/** The fountain sound waits for the big splash, as in the event. */
const SOUND_DELAY_MS = 3500;
/** The event's hotspot sits on Paimon. */
const TARGET = "p5_paimeng";
/** Smallest tap target, in CSS px. */
const MIN_TAP = 56;
/** World units to keep in view on wide screens: Paimon and Lumine up to the fountain's top. */
const VIEW_HEIGHT = 1150;
const VIEW_CENTER_Y = 60;

/** Phones show the portrait frame; wider boxes zoom out to keep everyone in view. */
function focus(width: number, height: number) {
  const cover = Math.max(width / 750, height / 1668);
  const fit = height / VIEW_HEIGHT;
  if (fit >= cover) return { x: 0, y: 0 };
  return { x: 0, y: VIEW_CENTER_Y, zoom: fit / cover };
}

type Phase = "loading" | "ready" | "playing" | "done" | "rewinding";

export function FountainScene() {
  const playerRef = useRef<HoyoPlayer | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const soundRef = useRef<HTMLAudioElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const [phase, setPhase] = useState<Phase>("loading");

  const place = useCallback(() => {
    const p = playerRef.current;
    const b = buttonRef.current;
    if (!p || !b) return;
    const r = p.screenBounds(TARGET);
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
      setPhase("ready");
    },
    [place],
  );

  useEffect(() => {
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("resize", place);
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, [place]);

  const tap = useCallback(() => {
    const p = playerRef.current;
    if (!p || phase !== "ready") return;
    if (!soundRef.current) soundRef.current = new Audio(SOUND);
    const sound = soundRef.current;
    // Unlock audio inside the tap, then play it when the water goes up.
    sound.muted = true;
    void sound.play().then(
      () => {
        sound.pause();
        sound.muted = false;
        sound.currentTime = 0;
      },
      () => {},
    );
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      sound.currentTime = 0;
      void sound.play().catch(() => {});
    }, SOUND_DELAY_MS);
    setPhase("playing");
    void p.play(TAP).then(() => setPhase("done"));
  }, [phase]);

  const replay = useCallback(() => {
    const p = playerRef.current;
    if (!p || phase !== "done") return;
    setPhase("rewinding");
    void p.play({ start: 0, end: HOLD }).then(() => {
      place();
      setPhase("ready");
    });
  }, [phase, place]);

  return (
    <main className="fixed inset-0 overflow-hidden bg-gradient-to-b from-[#9fd3f0] via-[#e8e2c8] to-[#b9c7a4] text-white">
      <div className="absolute inset-y-0 left-1/2 w-[min(100vw,72vh)] -translate-x-1/2 [@media(min-aspect-ratio:72/100)]:[mask-image:linear-gradient(to_right,transparent,black_7%,black_93%,transparent)]">
        <HoyoScene
          src={SRC}
          fit="cover"
          focus={focus}
          sway="pointer"
          autoplay={{ start: 0, end: HOLD }}
          stillFrame={{ frame: HOLD, time: 1 }}
          background={[0.62, 0.83, 0.94]}
          label="Lumine carries sacks and a basket across a sunny square with a big fountain, while Paimon floats beside her and pigeons fly up."
          style={{ position: "absolute", inset: 0 }}
          onReady={onReady}
        >
          {(phase === "loading" || phase === "ready") && (
            <button
              ref={buttonRef}
              type="button"
              onClick={tap}
              disabled={phase !== "ready"}
              aria-label="Tap Paimon"
              className="group absolute left-0 top-0 z-10 cursor-pointer rounded-full outline-none focus-visible:ring-2 focus-visible:ring-amber-100 disabled:cursor-default"
              style={{ width: MIN_TAP, height: MIN_TAP, opacity: phase === "loading" ? 0 : 1 }}
            >
              {phase === "ready" && (
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-0 m-auto size-12 animate-ping rounded-full border-2 border-amber-50/80 motion-reduce:animate-none"
                />
              )}
            </button>
          )}
        </HoyoScene>
      </div>

      <div className="pointer-events-none fixed inset-x-0 top-0 z-40">
        <div className="pointer-events-auto mx-auto w-[calc(100%_-_2rem)] max-w-6xl pt-4 sm:w-[calc(100%_-_5rem)] sm:pt-8">
          <SiteNav />
        </div>
      </div>

      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 bg-gradient-to-t from-black/70 via-black/30 to-transparent px-5 pb-5 pt-16 sm:px-10 sm:pb-8">
        <div className="mx-auto max-w-6xl">
          <h1 className="text-2xl font-semibold sm:text-3xl">Fountain square</h1>
          <p className="mt-1 text-sm text-white/85 sm:text-base" aria-live="polite">
            {phase === "playing" || phase === "done" ? (
              <>
                Paimon cheers, and the fountain bursts into a shower of sparkles.{" "}
                {phase === "done" && (
                  <button
                    type="button"
                    onClick={replay}
                    className="pointer-events-auto cursor-pointer underline decoration-white/50 underline-offset-4 hover:decoration-white"
                  >
                    Play again
                  </button>
                )}
              </>
            ) : (
              "Tap Paimon to see what happens."
            )}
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

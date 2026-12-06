"use client";

import { useCallback, useState } from "react";
import { HoyoScene } from "@/components/hoyo/hoyo-scene";
import type { HoyoPlayer } from "@/components/hoyo/player";
import { MIN_TAP, SceneCaption, SceneNav, useTapTarget, useSceneSound } from "../scene-kit";

const SRC = "/hoyo/dragons/";
const SOUND = `${SRC}effect_natlan_dragon.mp3`;
/** The event stops at frame 80 and plays 81-152 when Lumine is tapped. */
const HOLD = 80;
const TAP = { start: 81, end: 152 };
/** The event's hotspot sits on Lumine, who vanishes in a puff of smoke. */
const TARGET = "p6_ying";
/**
 * World units that must stay in view: Paimon's head (clear of the nav) down
 * to the leaf dragon's feet (clear of the caption).
 */
const VIEW_HEIGHT = 1200;
const VIEW_CENTER_Y = 20;

/**
 * Phones show the event's portrait frame as is. Wider boxes zoom out until
 * Lumine, Paimon and all six dragons fit; the box itself is capped at a
 * portrait-ish width (see the wrapper) so the view never runs past the art.
 */
function focus(width: number, height: number) {
  const cover = Math.max(width / 750, height / 1668);
  const fit = height / VIEW_HEIGHT;
  if (fit >= cover) return { x: 0, y: 0 };
  return { x: 0, y: VIEW_CENTER_Y, zoom: fit / cover };
}

type Phase = "loading" | "ready" | "playing" | "done" | "rewinding";

export function DragonsScene() {
  const { playerRef, buttonRef, place, attach } = useTapTarget(TARGET);
  const sound = useSceneSound(SOUND);
  const [phase, setPhase] = useState<Phase>("loading");

  const onReady = useCallback(
    (player: HoyoPlayer) => {
      attach(player);
      setPhase("ready");
    },
    [attach],
  );

  const tap = useCallback(() => {
    const p = playerRef.current;
    if (!p || phase !== "ready") return;
    sound.play();
    setPhase("playing");
    void p.play(TAP).then(() => setPhase("done"));
  }, [phase, playerRef, sound]);

  const replay = useCallback(() => {
    const p = playerRef.current;
    if (!p || phase !== "done") return;
    setPhase("rewinding");
    void p.play({ start: 0, end: HOLD }).then(() => {
      place();
      setPhase("ready");
    });
  }, [phase, place, playerRef]);

  return (
    <main className="fixed inset-0 overflow-hidden bg-gradient-to-b from-[#8fcbe8] via-[#c9e6b0] to-[#7fb85e] text-white">
      <div className="absolute inset-y-0 left-1/2 w-[min(100vw,72vh)] -translate-x-1/2 [@media(min-aspect-ratio:72/100)]:[mask-image:linear-gradient(to_right,transparent,black_7%,black_93%,transparent)]">
        <HoyoScene
          src={SRC}
          fit="cover"
          focus={focus}
          sway="pointer"
          autoplay={{ start: 0, end: HOLD }}
          stillFrame={{ frame: HOLD, time: 1 }}
          background={[0.56, 0.8, 0.91]}
          label="Lumine and Paimon on a sunny clifftop in Natlan, with six little dragons around them."
          style={{ position: "absolute", inset: 0 }}
          onReady={onReady}
        >
          {(phase === "loading" || phase === "ready") && (
            <button
              ref={buttonRef}
              type="button"
              onClick={tap}
              disabled={phase !== "ready"}
              aria-label="Tap Lumine"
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

      <SceneNav />

      <SceneCaption title="Little dragons of Natlan">
        <p className="mt-1 text-sm text-white/85 sm:text-base" aria-live="polite">
          {phase === "playing" || phase === "done" ? (
            <>
              Poof! Lumine vanished in a cloud of smoke, and the little dragons are delighted.{" "}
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
            "Tap Lumine to see what happens."
          )}
        </p>
      </SceneCaption>
    </main>
  );
}

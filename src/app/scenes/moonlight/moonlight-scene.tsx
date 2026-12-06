"use client";

import { useCallback, useState } from "react";
import { HoyoScene } from "@/components/hoyo/hoyo-scene";
import type { HoyoPlayer } from "@/components/hoyo/player";
import { MIN_TAP, SceneCaption, SceneNav, useTapTarget, useSceneSound } from "../scene-kit";

const SRC = "/hoyo/moonlight/";
const SOUND = `${SRC}effect_moonlight_girl.mp3`;
/** The event holds at frame 80 and plays 81-191 when the moon spirit is tapped. */
const HOLD = 80;
const TAP = { start: 81, end: 191 };
/** The event's hotspot sits on the moon spirit: its body, head, hand and the moon it holds (not its trail of flowers). */
const TARGET = {
  node: "p7_yueling",
  slots: ["L_月亮", "L_身子", "L_头", "L_手", "L_袖子后", "L_耳朵长1", "L_耳朵长2"],
};
/** World units to keep in view on wide screens: the moon down to the spirit and Lumine. */
const VIEW_HEIGHT = 1250;
const VIEW_CENTER_Y = 40;

/** Phones show the portrait frame; wider boxes zoom out to keep everyone in view. */
function focus(width: number, height: number) {
  const cover = Math.max(width / 750, height / 1668);
  const fit = height / VIEW_HEIGHT;
  if (fit >= cover) return { x: 0, y: 0 };
  return { x: 0, y: VIEW_CENTER_Y, zoom: fit / cover };
}

type Phase = "loading" | "ready" | "playing" | "done" | "rewinding";

export function MoonlightScene() {
  const { playerRef, buttonRef, place, attach } = useTapTarget(TARGET.node, TARGET);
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
    <main className="fixed inset-0 overflow-hidden bg-gradient-to-b from-[#3a3f8f] via-[#5a63b8] to-[#2b3a6e] text-white">
      <div className="absolute inset-y-0 left-1/2 w-[min(100vw,72vh)] -translate-x-1/2 [@media(min-aspect-ratio:72/100)]:[mask-image:linear-gradient(to_right,transparent,black_7%,black_93%,transparent)]">
        <HoyoScene
          src={SRC}
          fit="cover"
          focus={focus}
          sway="pointer"
          autoplay={{ start: 0, end: HOLD }}
          stillFrame={{ frame: HOLD, time: 1 }}
          background={[0.23, 0.25, 0.56]}
          label="Lumine walks a glowing path by the sea under a full moon, with Paimon in a propeller hat and a little blue moon spirit holding a tiny moon."
          style={{ position: "absolute", inset: 0 }}
          onReady={onReady}
        >
          {(phase === "loading" || phase === "ready") && (
            <button
              ref={buttonRef}
              type="button"
              onClick={tap}
              disabled={phase !== "ready"}
              aria-label="Tap the moon spirit"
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

      <SceneCaption title="Moonlit night">
        <p className="mt-1 text-sm text-white/85 sm:text-base" aria-live="polite">
          {phase === "playing" || phase === "done" ? (
            <>
              The moon spirit lifts its orb, and the night lights up.{" "}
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
            "Tap the little moon spirit."
          )}
        </p>
      </SceneCaption>
    </main>
  );
}

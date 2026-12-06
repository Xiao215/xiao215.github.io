"use client";

import { useCallback, useState } from "react";
import { HoyoScene } from "@/components/hoyo/hoyo-scene";
import type { HoyoPlayer } from "@/components/hoyo/player";
import { MIN_TAP, SceneCaption, SceneNav, useTapTarget, useSceneSound } from "../scene-kit";

const SRC = "/hoyo/shrine/";
const SOUND = `${SRC}effect_fortune_draw.mp3`;
/** The event stops at frame 80 and plays 81-232 when the shrine is tapped. */
const HOLD = 80;
const DRAW = { start: 81, end: 232 };
/** Lumine's fortune box and the slip that pops out of it. */
const TARGET = { node: "p3_ying", slots: ["y_抽签盒", "y_签"] };

/**
 * Keep the characters in frame when cover-fit crops a wide window. The art is
 * only as wide as the event's 750px frame, so wide windows cannot zoom out.
 */
function focus(width: number, height: number) {
  return width > height ? { x: 0, y: -40 } : { x: 0, y: 0 };
}

export function ShrineScene() {
  const { playerRef, buttonRef, place, attach } = useTapTarget(TARGET.node, TARGET);
  const sound = useSceneSound(SOUND);
  const [state, setState] = useState<"loading" | "ready" | "drawing" | "drawn">("loading");

  const onReady = useCallback(
    (player: HoyoPlayer) => {
      attach(player);
      setState("ready");
    },
    [attach],
  );

  const draw = useCallback(() => {
    const p = playerRef.current;
    if (!p || state === "drawing" || state === "loading") return;
    sound.play();
    setState("drawing");
    void p.play(DRAW).then(() => {
      place();
      setState("drawn");
    });
  }, [place, state, playerRef, sound]);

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

      <SceneNav />

      <SceneCaption title="Fortune at the shrine">
        <p className="mt-1 text-sm text-white/85 sm:text-base">
          {state === "drawn"
            ? "A great blessing! Tap the box again to draw another."
            : "Tap the red box in Lumine's hand to draw a fortune."}
        </p>
      </SceneCaption>
    </main>
  );
}

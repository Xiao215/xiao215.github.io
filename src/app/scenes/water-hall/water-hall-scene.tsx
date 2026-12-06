"use client";

import { useCallback, useState } from "react";
import { HoyoScene } from "@/components/hoyo/hoyo-scene";
import type { HoyoPlayer } from "@/components/hoyo/player";
import { MIN_TAP, SceneCaption, SceneNav, useTapTarget } from "../scene-kit";

const SRC = "/hoyo/water-hall/";
/** The event stops at frame 80 and plays 81-175 when Paimon is tapped. It has no sound here. */
const HOLD = 80;
const READ = { start: 81, end: 175 };
/** Paimon and her book. */
const TARGET = { node: "p13_paimeng", slots: ["pm_书", "pm_身体", "pm_脸", "pm_后发", "pm_手a", "pm_手b"] };

/** On wide windows, keep Lumine, Paimon and the bubble above them in view. */
function focus(width: number, height: number) {
  return width > height ? { x: 0, y: 290, zoom: 0.92 } : { x: 0, y: 0 };
}

export function WaterHallScene() {
  const { playerRef, buttonRef, place, attach } = useTapTarget(TARGET.node, TARGET);
  const [state, setState] = useState<"loading" | "ready" | "playing" | "done">("loading");

  const onReady = useCallback(
    (player: HoyoPlayer) => {
      attach(player);
      setState("ready");
    },
    [attach],
  );

  const read = useCallback(() => {
    const p = playerRef.current;
    if (!p || state !== "ready") return;
    setState("playing");
    void p.play(READ).then(() => {
      place();
      setState("done");
    });
  }, [place, state, playerRef]);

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

      <SceneNav />

      <SceneCaption title="The hall of water">
        <p className="mt-1 text-sm text-white/85 sm:text-base">
          {state === "done"
            ? "Paimon found a picture in her book, and Lumine's sword lights up."
            : "Tap Paimon to see what she is reading."}
        </p>
      </SceneCaption>
    </main>
  );
}

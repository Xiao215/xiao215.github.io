"use client";

import { useCallback, useState } from "react";
import { HoyoScene } from "@/components/hoyo/hoyo-scene";
import type { HoyoPlayer } from "@/components/hoyo/player";
import { MIN_TAP, SceneCaption, SceneNav, useTapTarget } from "../scene-kit";

const SRC = "/hoyo/moon-sword/";
/** The event stops at frame 81 and plays 82-138 when Paimon is tapped. It has no sound here. */
const HOLD = 81;
const SPILL = { start: 82, end: 138 };
/** Paimon and the bundle she is hugging. */
const TARGET = { node: "p17_paimeng", slots: ["A_包裹", "身体", "发 _01", "发 _02", "披风"] };

/** On wide windows, keep Paimon, Lumine and the spirit bird in view. */
function focus(width: number, height: number) {
  return width > height ? { x: 0, y: 0, zoom: 0.92 } : { x: 0, y: 0 };
}

export function MoonSwordScene() {
  const { playerRef, buttonRef, place, attach } = useTapTarget(TARGET.node, TARGET);
  const [state, setState] = useState<"loading" | "ready" | "playing" | "done">("loading");

  const onReady = useCallback(
    (player: HoyoPlayer) => {
      attach(player);
      setState("ready");
    },
    [attach],
  );

  const spill = useCallback(() => {
    const p = playerRef.current;
    if (!p || state !== "ready") return;
    setState("playing");
    void p.play(SPILL).then(() => {
      place();
      setState("done");
    });
  }, [place, state, playerRef]);

  return (
    <main className="fixed inset-0 overflow-hidden bg-[#0d1a2c] text-white">
      <HoyoScene
        src={SRC}
        fit="cover"
        focus={focus}
        sway="pointer"
        autoplay={{ start: 0, end: HOLD }}
        stillFrame={{ frame: HOLD, time: 1 }}
        background={[0.05, 0.1, 0.17]}
        label="A glowing moon spirit, like a bird with a long veil of a tail, circles a giant stone sword under a pale moon. Lumine and Paimon stand on the ground below."
        style={{ position: "absolute", inset: 0 }}
        onReady={onReady}
      >
        <button
          ref={buttonRef}
          type="button"
          onClick={spill}
          disabled={state !== "ready"}
          aria-label="Surprise Paimon"
          className="group absolute left-0 top-0 z-10 cursor-pointer rounded-full outline-none focus-visible:ring-2 focus-visible:ring-sky-200 disabled:cursor-default"
          style={{ width: MIN_TAP, height: MIN_TAP, opacity: state === "loading" ? 0 : 1 }}
        >
          {state === "ready" && (
            <span
              aria-hidden
              className="pointer-events-none absolute inset-0 m-auto size-12 animate-ping rounded-full border-2 border-sky-100/70 motion-reduce:animate-none"
            />
          )}
        </button>
      </HoyoScene>

      <SceneNav />

      <SceneCaption title="Under the moon sword">
        <p className="mt-1 text-sm text-white/85 sm:text-base">
          {state === "done"
            ? "Oops, there go Paimon's snacks."
            : "Tap Paimon to see what she is hiding in her bundle."}
        </p>
      </SceneCaption>
    </main>
  );
}

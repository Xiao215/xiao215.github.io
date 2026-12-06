"use client";

import { useCallback, useState } from "react";
import { HoyoScene } from "@/components/hoyo/hoyo-scene";
import type { HoyoPlayer } from "@/components/hoyo/player";
import { MIN_TAP, SceneCaption, SceneNav, useTapTarget } from "../scene-kit";

const SRC = "/hoyo/sky-fairy/";
/** The event stops at frame 80 and plays 81-210 when the picture is tapped. It has no sound here. */
const HOLD = 80;
const SUMMON = { start: 81, end: 210 };
/** The little picture of a statue and a purple pouch, next to Paimon. */
const TARGET = { node: "p15_hua_b" };

/** On wide windows, keep Lumine, Paimon and the spot where the fairy appears in view. */
function focus(width: number, height: number) {
  return width > height ? { x: 20, y: 10, zoom: 0.78 } : { x: 0, y: 0 };
}

export function SkyFairyScene() {
  const { playerRef, buttonRef, place, attach } = useTapTarget(TARGET.node);
  const [state, setState] = useState<"loading" | "ready" | "playing" | "done">("loading");

  const onReady = useCallback(
    (player: HoyoPlayer) => {
      attach(player);
      setState("ready");
    },
    [attach],
  );

  const summon = useCallback(() => {
    const p = playerRef.current;
    if (!p || state !== "ready") return;
    setState("playing");
    void p.play(SUMMON).then(() => {
      place();
      setState("done");
    });
  }, [place, state, playerRef]);

  return (
    <main className="fixed inset-0 overflow-hidden bg-[#1c1d3f] text-white">
      <HoyoScene
        src={SRC}
        fit="cover"
        focus={focus}
        sway="pointer"
        autoplay={{ start: 0, end: HOLD }}
        stillFrame={{ frame: HOLD, time: 1 }}
        background={[0.11, 0.11, 0.25]}
        label="A walkway above the clouds lined with glowing pictures of past journeys. Paimon sits with her eyes closed and Lumine kneels beside her."
        style={{ position: "absolute", inset: 0 }}
        onReady={onReady}
      >
        <button
          ref={buttonRef}
          type="button"
          onClick={summon}
          disabled={state !== "ready"}
          aria-label="Touch the picture beside Paimon"
          className="group absolute left-0 top-0 z-10 cursor-pointer rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-violet-200 disabled:cursor-default"
          style={{ width: MIN_TAP, height: MIN_TAP, opacity: state === "loading" ? 0 : 1 }}
        >
          {state === "ready" && (
            <span
              aria-hidden
              className="pointer-events-none absolute inset-0 m-auto size-12 animate-ping rounded-full border-2 border-violet-100/70 motion-reduce:animate-none"
            />
          )}
        </button>
      </HoyoScene>

      <SceneNav />

      <SceneCaption title="A fairy in the sky temple">
        <p className="mt-1 text-sm text-white/85 sm:text-base">
          {state === "done"
            ? "A little fairy flutters out between the pictures."
            : "Tap the picture beside Paimon to see who is hiding here."}
        </p>
      </SceneCaption>
    </main>
  );
}

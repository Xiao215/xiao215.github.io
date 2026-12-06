"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { HoyoScene } from "@/components/hoyo/hoyo-scene";
import type { HoyoPlayer } from "@/components/hoyo/player";
import { MIN_TAP, SceneCaption, SceneNav, useTapTarget, useSceneSound } from "../scene-kit";

const SRC = "/hoyo/aranara/";
const SOUND = `${SRC}effect_paimon_question.mp3`;
/** The event waits 1.5 s before the sound, to land on Paimon's puzzled taste. */
const SOUND_DELAY = 1500;
/** The event stops at frame 80 and plays 81-220 when the pot is tapped. */
const HOLD = 80;
const TASTE = { start: 81, end: 220 };
/** The pot in front of Lumine. */
const TARGET = { node: "p11_ying", slots: ["锅_锅"] };

/** On wide windows, centre on the pot, Lumine, Paimon and the nearest Aranara. */
function focus(width: number, height: number) {
  return width > height ? { x: -10, y: -50, zoom: 0.84 } : { x: 0, y: 0 };
}

export function AranaraScene() {
  const { playerRef, buttonRef, place, attach } = useTapTarget(TARGET.node, TARGET);
  const sound = useSceneSound(SOUND);
  const timerRef = useRef<number | undefined>(undefined);
  const [state, setState] = useState<"loading" | "ready" | "playing" | "done">("loading");

  const onReady = useCallback(
    (player: HoyoPlayer) => {
      attach(player);
      setState("ready");
    },
    [attach],
  );

  useEffect(() => {
    return () => {
      window.clearTimeout(timerRef.current);
    };
  }, []);

  const taste = useCallback(() => {
    const p = playerRef.current;
    if (!p || state === "playing" || state === "loading") return;
    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      sound.play();
    }, SOUND_DELAY);
    setState("playing");
    void p.play(TASTE).then(() => {
      place();
      setState("done");
    });
  }, [place, state, playerRef, sound]);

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

      <SceneNav />

      <SceneCaption title="Soup with the Aranara">
        <p className="mt-1 text-sm text-white/85 sm:text-base">
          {state === "done"
            ? "Paimon isn't sure about the taste. Tap the pot to stir again."
            : "Tap the pot to stir the soup and give everyone a taste."}
        </p>
      </SceneCaption>
    </main>
  );
}

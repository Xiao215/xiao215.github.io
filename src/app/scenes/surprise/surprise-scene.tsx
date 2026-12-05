"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { HoyoScene } from "@/components/hoyo/hoyo-scene";
import type { HoyoPlayer } from "@/components/hoyo/player";
import { SiteNav } from "@/components/site-nav";

const SRC = "/hoyo/surprise/";
const SOUND = `${SRC}effect_quiz_option.mp3`;
/**
 * The event's quiz scene ("QA" timeline). By frame 100 the stage is in place;
 * 100-169 slide Paimon in to her spot, where she holds. The quiz book, its
 * title card and the first fly-past Paimon are left out of the export.
 */
const INTRO = { start: 100, end: 169 };
const PAIMON = "QA_paimeng";
/** Smallest tap target, in CSS px. */
const MIN_TAP = 56;
/**
 * Without the quiz book the stage is mostly sky, so frame Paimon: she sits
 * low and left, where the event leaves room for the cards. Zoom in on her
 * and the flowers in front of the stage.
 */
function focus(width: number, height: number) {
  return { x: -70, y: -230, zoom: width / height > 0.6 ? 1.25 : 1.5 };
}

type Track = { track: number; steps: { anim: string; loop?: boolean }[] };

/**
 * The event's "peimeng_dongzhuo" timeline as Spine tracks. Frames 0-20 are
 * the talk pose (the startled "!!!" and a pointing hand), 40-105 the clap.
 */
const SHOCKED: Track[] = [
  { track: 0, steps: [{ anim: "动作_指in" }, { anim: "动作_指", loop: true }] },
  { track: 1, steps: [{ anim: "表情_正常张嘴b", loop: true }] },
  { track: 3, steps: [{ anim: "icon_惊吓", loop: true }] },
];
const CLAP: Track[] = [
  { track: 0, steps: [{ anim: "动作_鼓掌_play" }, { anim: "动作_鼓掌out" }, { anim: "动作_待机", loop: true }] },
  { track: 1, steps: [{ anim: "表情_小嘴", loop: true }] },
  { track: 3, steps: [{ anim: "icon_拍手", loop: true }] },
];
/** How long the clap plays before Paimon is startled by the next question. */
const CLAP_MS = 2600;

function pose(player: HoyoPlayer, tracks: Track[]) {
  const sp = player.node(PAIMON)?.spine;
  if (!sp) return;
  sp.state.data.defaultMix = 0.15;
  for (const t of tracks) {
    const [first, ...rest] = t.steps;
    if (!sp.data.findAnimation(first.anim)) continue;
    sp.state.setAnimation(t.track, first.anim, !!first.loop);
    for (const s of rest) if (sp.data.findAnimation(s.anim)) sp.state.addAnimation(t.track, s.anim, !!s.loop, 0);
  }
}

type Phase = "loading" | "ready" | "clapping";

export function SurpriseScene() {
  const playerRef = useRef<HoyoPlayer | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const soundRef = useRef<HTMLAudioElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const [phase, setPhase] = useState<Phase>("loading");

  const place = useCallback(() => {
    const p = playerRef.current;
    const b = buttonRef.current;
    if (!p || !b) return;
    const r = p.screenBounds(PAIMON);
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
    (player: HoyoPlayer, info: { reducedMotion: boolean }) => {
      playerRef.current = player;
      player.on("frame", place);
      const settle = () => {
        pose(player, SHOCKED);
        place();
        setPhase("ready");
      };
      if (info.reducedMotion) settle();
      else void player.play(INTRO).then(settle);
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
    sound.currentTime = 0;
    void sound.play().catch(() => {});
    pose(p, CLAP);
    setPhase("clapping");
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      pose(p, SHOCKED);
      setPhase("ready");
    }, CLAP_MS);
  }, [phase]);

  return (
    <main className="fixed inset-0 overflow-hidden bg-gradient-to-b from-[#2a2350] via-[#5a4a8a] to-[#d9a7c7] text-white">
      <div className="absolute inset-y-0 left-1/2 w-[min(100vw,72vh)] -translate-x-1/2 [@media(min-aspect-ratio:72/100)]:[mask-image:linear-gradient(to_right,transparent,black_7%,black_93%,transparent)]">
        <HoyoScene
          src={SRC}
          fit="cover"
          focus={focus}
          sway="pointer"
          autoplay={false}
          stillFrame={{ frame: INTRO.end, time: 1 }}
          background={[0.16, 0.14, 0.31]}
          label="Paimon floats on a little theatre stage strewn with flowers, startled, with yellow lines of surprise around her head."
          style={{ position: "absolute", inset: 0 }}
          onReady={onReady}
        >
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
        </HoyoScene>
      </div>

      <div className="pointer-events-none fixed inset-x-0 top-0 z-40">
        <div className="pointer-events-auto mx-auto w-[calc(100%_-_2rem)] max-w-6xl pt-4 sm:w-[calc(100%_-_5rem)] sm:pt-8">
          <SiteNav />
        </div>
      </div>

      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 bg-gradient-to-t from-black/70 via-black/30 to-transparent px-5 pb-5 pt-16 sm:px-10 sm:pb-8">
        <div className="mx-auto max-w-6xl">
          <h1 className="text-2xl font-semibold sm:text-3xl">Paimon&apos;s surprise</h1>
          <p className="mt-1 text-sm text-white/85 sm:text-base" aria-live="polite">
            {phase === "clapping"
              ? "Good answer! Paimon claps for you."
              : "Paimon has a question for you. Tap her to answer."}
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

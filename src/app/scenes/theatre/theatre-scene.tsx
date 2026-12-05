"use client";

import { HoyoScene } from "@/components/hoyo/hoyo-scene";
import { SiteNav } from "@/components/site-nav";

const SRC = "/hoyo/theatre/";
/**
 * The event dollies in over frames 0-70 and stops there. Frames 71-91 pull
 * back out as it leaves the page, so they are never played here.
 */
const HOLD = 70;

/**
 * Lumine and Paimon sit low in the frame, with the stage light above them.
 * A wide window would crop them to two heads, so it pulls back to 75% and
 * shows a little past the art on each side; WIDE_MASK fades those edges out.
 */
function focus(width: number, height: number) {
  return width > height ? { x: 0, y: -385, zoom: 0.75 } : { x: 0, y: 0 };
}

/** With zoom 0.75 on a wide window the art spans 75vw, so 12.5vw is bare on each side. */
const WIDE_MASK = "linear-gradient(to right, transparent 12.5vw, black 18vw, black 82vw, transparent 87.5vw)";

export function TheatreScene() {
  return (
    <main className="fixed inset-0 overflow-hidden bg-[#1c2440] text-white">
      <HoyoScene
        src={SRC}
        fit="cover"
        focus={focus}
        sway="pointer"
        autoplay={{ start: 0, end: HOLD }}
        stillFrame={{ frame: HOLD, time: 1 }}
        background={[0.11, 0.14, 0.25]}
        label="Lumine and Paimon, seen from behind on two pink stools, watching a glowing stage under a starry sky."
        className="landscape:[mask-image:var(--wide-mask)]"
        style={{ position: "absolute", inset: 0, ["--wide-mask" as string]: WIDE_MASK }}
      />

      <div className="pointer-events-none fixed inset-x-0 top-0 z-40">
        <div className="pointer-events-auto mx-auto w-[calc(100%_-_2rem)] max-w-6xl pt-4 sm:w-[calc(100%_-_5rem)] sm:pt-8">
          <SiteNav />
        </div>
      </div>

      {/*
        The event shows its yearly report book in the glow above the two of
        them. The book is gone, so the caption takes its place on the stage.
      */}
      <div className="pointer-events-none fixed inset-x-0 top-[22%] z-30 px-8 text-center sm:top-[16%]">
        <div className="mx-auto max-w-xl [text-shadow:0_1px_12px_rgb(10_12_40/0.8)]">
          <h1 className="text-2xl font-semibold sm:text-4xl">A night at the theatre</h1>
          <p className="mt-2 text-sm text-white/85 sm:text-lg">
            Lumine and Paimon pull up two stools and wait for the show to begin.
          </p>
        </div>
      </div>

      <p className="pointer-events-none fixed inset-x-0 bottom-0 z-30 px-5 pb-3 text-center text-[11px] text-white/70 [text-shadow:0_1px_6px_rgb(0_0_0/0.8)] sm:pb-4 sm:text-xs">
        Art and animation © HoYoverse, from the Genshin Impact 2026 review event. Fan page,
        non-commercial.
      </p>
    </main>
  );
}

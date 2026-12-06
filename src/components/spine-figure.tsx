"use client";

// One Spine rig in a small transparent canvas: the Paimon and slime figures
// around the site. Rigs come from HoYoverse's web events (see public/figures).
// The drawing lives in spine-stage.ts, which shares one WebGL context between
// every figure and is only loaded once a figure comes near the screen. The
// canvas only animates while it is on screen; with reduced motion it draws a
// single still frame.

import { useEffect, useRef, type CSSProperties } from "react";
import type { Box, Figure, Tracks } from "./spine-stage";

export type { Tracks };

let stageModule: Promise<typeof import("./spine-stage")> | null = null;
const loadStage = () => (stageModule ??= import("./spine-stage"));

export type SpineFigureProps = {
  /** Path to the rig without an extension, e.g. "/figures/anemo_slime". */
  rig: string;
  /** Animations to loop, by track. Changing them crossfades. */
  tracks: Tracks;
  /** Other track sets the figure will switch to, so the frame fits them all. */
  poses?: Tracks[];
  /** A fixed frame in skeleton units, instead of measuring the poses. */
  box?: Box;
  skin?: string;
  /** Slots to keep empty, e.g. a ground patch. */
  hide?: string[];
  /** Slots to empty for now, switched without reloading (they still count for the frame). */
  mute?: string[];
  timeScale?: number;
  align?: "bottom" | "center";
  className?: string;
  style?: CSSProperties;
};

export function SpineFigure({
  rig,
  tracks,
  poses = [],
  box,
  skin,
  hide,
  mute,
  timeScale = 1,
  align = "bottom",
  className,
  style,
}: SpineFigureProps) {
  const boxRef = useRef<HTMLSpanElement>(null);
  const figureRef = useRef<Figure | null>(null);
  const tracksRef = useRef(tracks);
  const key = JSON.stringify(tracks);
  const muteKey = JSON.stringify(mute ?? []);
  const muteRef = useRef<string[]>([]);
  // Mount once per rig and its options; tracks are handled below.
  const optsKey = JSON.stringify({ rig, poses, box, skin, hide, timeScale, align });

  useEffect(() => {
    tracksRef.current = tracks;
    figureRef.current?.setTracks(tracks);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    muteRef.current = JSON.parse(muteKey);
    figureRef.current?.setMuted(muteRef.current);
  }, [muteKey]);

  useEffect(() => {
    const holder = boxRef.current;
    if (!holder) return;
    const opts = JSON.parse(optsKey);
    let live: { figure: Figure; canvas: HTMLCanvasElement; ro: ResizeObserver } | null = null;
    let cancel: (() => void) | null = null;
    let stopped = false;
    let onScreen = false;

    const mount = ({ Figure }: typeof import("./spine-stage")) => {
      cancel = null;
      if (stopped || live) return;
      const canvas = document.createElement("canvas");
      canvas.style.cssText = "display:block;width:100%;height:100%";
      holder.appendChild(canvas);
      let figure: Figure;
      try {
        figure = new Figure(canvas, opts);
      } catch {
        canvas.remove(); // no WebGL: the figure just stays empty
        return;
      }
      figure.setMuted(muteRef.current);
      figure.load(opts.rig, tracksRef.current).catch(() => {});
      figure.setVisible(onScreen);
      const ro = new ResizeObserver(() => figure.measure());
      ro.observe(canvas);
      figureRef.current = figure;
      live = { figure, canvas, ro };
    };

    // Build once the figure comes within 400px of the screen (in turn, a few
    // per frame); animate only while it is actually on screen. A built figure
    // keeps its canvas: they are cheap 2D canvases, not WebGL contexts.
    const near = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting || live || cancel) return;
        near.disconnect();
        cancel = () => {};
        loadStage().then(
          (mod) => {
            if (!stopped) cancel = mod.enqueue(() => mount(mod));
          },
          () => {
            cancel = null;
          },
        );
      },
      { rootMargin: "400px" },
    );
    const seen = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      live?.figure.setVisible(onScreen);
    });
    near.observe(holder);
    seen.observe(holder);
    const onVisibility = () => live?.figure.resume();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stopped = true;
      near.disconnect();
      seen.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      cancel?.();
      if (live) {
        live.ro.disconnect();
        live.figure.dispose();
        live.canvas.remove();
        live = null;
      }
      figureRef.current = null;
    };
  }, [optsKey]);

  return <span ref={boxRef} className={className} style={{ display: "block", ...style }} aria-hidden="true" />;
}

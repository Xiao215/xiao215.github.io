"use client";

// The animated figures around the site: Paimon, Lumine, Hu Tao,
// the cat, the little dragons and the corner slime. Each is a Spine rig from
// HoYoverse's Genshin Impact web events (public/figures, public/hoyo), drawn
// by SpineFigure. Fan page, non-commercial; the art belongs to HoYoverse.

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { usePathname } from "next/navigation";
import { SpineFigure, type Tracks } from "./spine-figure";

const F = "/figures/";

type Pose = {
  rig: string;
  skin?: string;
  hide?: string[];
  /**
   * Slots blanked when drawn. Unlike `hide`, they still count toward the
   * frame, so the figure keeps its size.
   */
  mute?: string[];
  idle: Tracks;
  hover?: Tracks;
  tap?: Tracks;
  /** How long the tap pose holds, ms. */
  tapMs?: number;
  align?: "bottom" | "center";
  /** Leave the tap pose out of the frame, e.g. when it flies in from afar. */
  fitIdleOnly?: boolean;
};

/**
 * A figure that changes pose when pointed at and when tapped. With a tap
 * pose it is a button (label it); without one it is plain decoration.
 */
function Figure({
  pose,
  className,
  style,
  label,
  forced,
}: {
  pose: Pose;
  className?: string;
  style?: CSSProperties;
  label?: string;
  forced?: Tracks;
}) {
  const [hover, setHover] = useState(false);
  const [tapped, setTapped] = useState(false);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const tracks =
    forced ??
    (tapped && pose.tap
      ? pose.tap
      : hover && pose.hover
        ? pose.hover
        : pose.idle);
  const poses = [pose.hover, pose.fitIdleOnly ? undefined : pose.tap].filter(
    Boolean,
  ) as Tracks[];
  const figure = (
    <SpineFigure
      rig={pose.rig}
      skin={pose.skin}
      hide={pose.hide}
      mute={pose.mute}
      tracks={tracks}
      poses={poses}
      align={pose.align}
      style={{ width: "100%", height: "100%" }}
    />
  );
  if (!pose.tap) {
    return (
      <span
        className={`figure ${className ?? ""}`}
        style={style}
        onPointerEnter={() => setHover(true)}
        onPointerLeave={() => setHover(false)}
        aria-hidden="true"
      >
        {figure}
      </span>
    );
  }
  return (
    <button
      type="button"
      className={`figure figure--tap ${className ?? ""}`}
      style={style}
      aria-label={label}
      onPointerEnter={() => setHover(true)}
      onPointerLeave={() => setHover(false)}
      onClick={() => {
        setTapped(true);
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(
          () => setTapped(false),
          pose.tapMs ?? 2400,
        );
      }}
    >
      {figure}
    </button>
  );
}

/** Home: Paimon on the photo. Tap and she flies in again. */
export function HomePaimon() {
  return (
    <Figure
      className="fig-home-paimon"
      label="Paimon"
      pose={{
        rig: `${F}paimon_index`,
        idle: ["index"],
        tap: ["index_in>index"],
        tapMs: 2600,
      }}
    />
  );
}

/** Home, research: Paimon puzzling over a book. */
export function ReadingPaimon() {
  return (
    <Figure
      className="fig-reader"
      label="Paimon reading"
      pose={{
        rig: "/hoyo/water-hall/rigs/p13_paimeng",
        idle: ["p13_paimeng"],
        tap: ["pop_in>p13_paimeng"],
        tapMs: 1800,
      }}
    />
  );
}

/** Home, little things: the winged cat by the book; tapped, its wings fly off. */
export function ShelfCat() {
  return (
    <Figure
      className="fig-cat"
      label="Cat"
      pose={{
        rig: `${F}winged_cat`,
        idle: ["loop"],
        tap: ["fly>loop"],
        tapMs: 2600,
      }}
    />
  );
}

/**
 * Rig, wake-up move, label, and how far to sink it (percent of its height)
 * so its feet meet the line. Each frame rests on the rig's lowest piece, but
 * that is not always what you see standing: the sea dragon floats and its
 * tail curls below its shadow, the blue one's shadow is too dark to show on
 * the footer, and the green one's tail art has empty space under it.
 */
const DRAGONS: [string, string, string, number][] = [
  ["p6_youjilong", "b", "Little sea dragon", 14],
  ["p6_jifenglong", "a2b>b", "Little brown dragon", 0],
  ["p6_longyilong", "a2b>b", "Little red dragon", 1],
  ["p6_mingshilong", "a2b>b", "Little blue dragon", 2.6],
  ["p6_tujiaolong", "a2b>b", "Little horned dragon", 0],
  ["p6_yelong", "a2b>b", "Little green dragon", 3],
];

/** Home, footer: six little dragons dozing along the edge (tap one to wake it), and Lumine waving goodbye. */
export function FooterParty() {
  return (
    <div className="fig-party">
      <div className="fig-dragons">
        {DRAGONS.map(([rig, wake, label, sink]) => (
          <Figure
            key={rig}
            className="fig-dragon"
            style={sink ? { transform: `translateY(${sink}%)` } : undefined}
            label={label}
            pose={{
              rig: `/hoyo/dragons/rigs/${rig}`,
              idle: ["a"],
              tap: [wake],
              tapMs: 4200,
              mute: ["装饰点"],
            }}
          />
        ))}
      </div>
      <Figure
        className="fig-wave"
        pose={{
          rig: "/hoyo/dragons/rigs/p6_ying",
          idle: ["animation"],
          mute: ["y_lizi"],
        }}
      />
    </div>
  );
}

/** Resume: Hu Tao beside the version cards, handing out the resume like one of her parlour's flyers. */
export function ResumeHuTao() {
  return (
    <Figure
      className="fig-hutao"
      label="Hu Tao"
      pose={{ rig: `${F}hutao`, idle: ["idel"], tap: ["idel2"], tapMs: 3200 }}
    />
  );
}

/**
 * Travel: Paimon by the title with her map, the guide for the page. The rig's
 * other moves enter and leave from below, so she only reads.
 */
export function TravelPaimon() {
  return (
    <Figure
      className="fig-guide"
      pose={{ rig: `${F}paimon_guide`, idle: ["2_loop"] }}
    />
  );
}

/** Travel: Lumine and Paimon on a bench under the globe, watching it turn. */
export function GlobeBench() {
  return (
    <div className="fig-bench" aria-hidden="true">
      <SpineFigure
        rig="/hoyo/theatre/rigs/date_ying"
        skin="ying"
        tracks={["animation"]}
        className="fig-bench__ying"
      />
      <SpineFigure
        rig="/hoyo/theatre/rigs/date_paimeng"
        tracks={["animation"]}
        className="fig-bench__paimon"
      />
    </div>
  );
}

/** 404: Paimon peeking through the torn page, puzzled; cheerful while she talks. */
export function PeekingPaimon({ talking }: { talking: boolean }) {
  return (
    <Figure
      className="fig-peek"
      pose={{ rig: `${F}paimon_side`, hide: ["影子"], idle: ["4_kunhuo"] }}
      forced={talking ? ["5_kaixin"] : undefined}
    />
  );
}

/**
 * The anemo slime in the bottom corner of every page. Tap it and it hops,
 * with a startled mark over its head.
 * The sport page has its own slime, so there is none here.
 */
export function CornerSlime() {
  const pathname = usePathname();
  const [hopping, setHopping] = useState(false);
  const [startled, setStartled] = useState(false);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  if (pathname.startsWith("/sport")) return null;
  return (
    <button
      type="button"
      className="site-slime-companion"
      aria-label="Slime"
      onClick={() => {
        setHopping(true);
        setStartled(true);
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => setStartled(false), 1400);
      }}
    >
      <span
        className={hopping ? "fig-slime is-hopping" : "fig-slime"}
        onAnimationEnd={() => setHopping(false)}
      >
        <SpineFigure
          rig={`${F}anemo_slime`}
          hide={["cao"]}
          mute={startled ? [] : ["d"]}
          tracks={["animation"]}
          style={{ width: "100%", height: "100%" }}
        />
      </span>
    </button>
  );
}

import { useId, type CSSProperties } from "react";
import { CREAM, LAVENDER, PINK } from "@/lib/palette";

// Small pieces of Teyvat-style art, drawn for the site in its own lavender,
// pink and cream.

const LAV = LAVENDER;
const INK = "#232733";

type Art = { className?: string };

function polar(cx: number, cy: number, r: number, deg: number) {
  const a = (deg * Math.PI) / 180;
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as const;
}

function star4(x: number, y: number, r: number, w = 0.28) {
  // A four-point sparkle centred on x, y.
  const k = r * w;
  return `M${x} ${y - r} L${x + k} ${y - k} L${x + r} ${y} L${x + k} ${y + k} L${x} ${y + r} L${x - k} ${y + k} L${x - r} ${y} L${x - k} ${y - k} Z`;
}

// An ornate corner for a frame, drawn for the top left; flip it for the rest.
export function FrameCorner({ className = "" }: Art) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <path
        d="M3 62 V16 Q3 3 16 3 H62"
        fill="none"
        stroke={LAV}
        strokeWidth="1.4"
        opacity="0.85"
      />
      <path
        d="M10 62 V22 Q10 10 22 10 H62"
        fill="none"
        stroke={CREAM}
        strokeWidth="0.8"
        opacity="0.45"
      />
      <path
        d="M3 34 C12 34 16 28 16 22 C16 18 19 16 22 16 C28 16 34 12 34 3"
        fill="none"
        stroke={PINK}
        strokeWidth="1.2"
        opacity="0.8"
      />
      <path d={star4(16, 16, 6)} fill={PINK} />
      <circle cx="3" cy="46" r="1.6" fill={CREAM} opacity="0.7" />
      <circle cx="46" cy="3" r="1.6" fill={CREAM} opacity="0.7" />
    </svg>
  );
}

function Ring({ lit }: { lit?: boolean }) {
  return (
    <>
      <circle
        cx="40"
        cy="40"
        r="34"
        fill={INK}
        stroke={lit ? PINK : LAV}
        strokeWidth="1.6"
      />
      <circle
        cx="40"
        cy="40"
        r="28"
        fill="none"
        stroke={CREAM}
        strokeWidth="0.7"
        strokeDasharray="2 3"
        opacity="0.55"
      />
      {[0, 90, 180, 270].map((d) => {
        const [x, y] = polar(40, 40, 34, d - 90);
        return (
          <path
            key={d}
            d={`M${x} ${y - 4} L${x + 4} ${y} L${x} ${y + 4} L${x - 4} ${y} Z`}
            fill={lit ? PINK : LAV}
          />
        );
      })}
    </>
  );
}

// A version's emblem: a cog for software, an orbiting star for ML.
export function Emblem({
  kind,
  lit,
  className = "",
}: Art & { kind: "software" | "ml"; lit?: boolean }) {
  const fg = lit ? "#ffe3f3" : CREAM;
  let glyph;
  if (kind === "software") {
    const teeth = 8;
    const pts: string[] = [];
    for (let i = 0; i < teeth * 4; i++) {
      const r = i % 4 < 2 ? 17 : 13;
      const [x, y] = polar(40, 40, r, (i * 360) / (teeth * 4) - 90);
      pts.push(`${x.toFixed(2)},${y.toFixed(2)}`);
    }
    glyph = (
      <>
        <polygon
          points={pts.join(" ")}
          fill="none"
          stroke={fg}
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <circle
          cx="40"
          cy="40"
          r="7"
          fill="none"
          stroke={fg}
          strokeWidth="1.6"
        />
        <path d={star4(40, 40, 4)} fill={PINK} />
      </>
    );
  } else {
    glyph = (
      <>
        {[0, 60, 120].map((d) => (
          <ellipse
            key={d}
            cx="40"
            cy="40"
            rx="18"
            ry="7"
            fill="none"
            stroke={fg}
            strokeWidth="1.4"
            transform={`rotate(${d} 40 40)`}
          />
        ))}
        <path d={star4(40, 40, 7, 0.22)} fill={PINK} />
        <circle cx="58" cy="40" r="2" fill={fg} />
        <circle {...{ cx: 31, cy: 24.4 }} r="2" fill={fg} />
        <circle {...{ cx: 31, cy: 55.6 }} r="2" fill={fg} />
      </>
    );
  }
  return (
    <svg viewBox="0 0 80 80" className={className} aria-hidden="true">
      <Ring lit={lit} />
      {glyph}
    </svg>
  );
}

// Region emblems for the travel map: a lantern, a bell tower, a maple leaf.
export function RegionEmblem({
  region,
  share,
  lit,
  className = "",
}: Art & { region: string; share: number; lit?: boolean }) {
  const fg = lit ? "#ffe3f3" : CREAM;
  const r = 34;
  const c = 2 * Math.PI * r;
  let glyph;
  if (region === "Asia") {
    glyph = (
      <g fill="none" stroke={fg} strokeWidth="1.6" strokeLinejoin="round">
        <path d="M33 24 H47 M35 24 V21 H45 V24" />
        <path d="M33 25 C26 30 26 48 33 54 H47 C54 48 54 30 47 25 Z" />
        <path d="M40 25 V54 M33.5 31 H46.5 M33.5 48 H46.5" opacity="0.6" />
        <path d="M35 54 V57 H45 V54 M40 57 V63" />
        <circle cx="40" cy="64.5" r="1.6" fill={PINK} stroke="none" />
      </g>
    );
  } else if (region === "Europe") {
    glyph = (
      <g fill="none" stroke={fg} strokeWidth="1.6" strokeLinejoin="round">
        <path d="M40 16 L46 30 H34 Z" />
        <path d="M35 30 V62 H45 V30" />
        <circle cx="40" cy="39" r="3.6" />
        <path d="M40 37 V39 L41.5 40" strokeWidth="1" />
        <path d="M38 62 V52 Q40 49 42 52 V62" />
        <path d="M29 62 H51" />
        <path d={star4(40, 13, 3)} fill={PINK} stroke="none" />
      </g>
    );
  } else {
    glyph = (
      <g transform="translate(18 18) scale(1.85)">
        <path
          d="M12 2 L13.5 6.5 L16 5.5 L15.2 9.5 L19 7.5 L18.2 10.5 L21 11 L17.5 13.8 L18.5 16 L13 15 L12.6 21 H11.4 L11 15 L5.5 16 L6.5 13.8 L3 11 L5.8 10.5 L5 7.5 L8.8 9.5 L8 5.5 L10.5 6.5 Z"
          fill="none"
          stroke={fg}
          strokeWidth="0.85"
          strokeLinejoin="round"
        />
        <path d="M12 7 V15" stroke={PINK} strokeWidth="0.8" />
      </g>
    );
  }
  return (
    <svg viewBox="0 0 80 80" className={className} aria-hidden="true">
      <circle
        cx="40"
        cy="40"
        r={r}
        fill={INK}
        stroke="#5c526f"
        strokeWidth="3"
      />
      <circle
        cx="40"
        cy="40"
        r={r}
        fill="none"
        stroke={lit ? PINK : LAV}
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray={`${c * share} ${c}`}
        transform="rotate(-90 40 40)"
      />
      <circle
        cx="40"
        cy="40"
        r="29"
        fill="none"
        stroke={CREAM}
        strokeWidth="0.6"
        opacity="0.35"
      />
      {glyph}
    </svg>
  );
}

// The teleport waypoint as the map draws it, traced from the in-game icon: a
// white kite inside a dark ring (heavier at the top, finer down the point), a
// bowed dark roof, and a crystal under it with a cyan edge. The crystal is the
// game's blue; on the city you picked it turns the site's pink.
const WP_OUTER =
  "M37.1 3.12 Q38.1 2.64 39.1 3.12 C48.4 7.56 67.16 21.79 67.16 37.25 C67.16 40.84 66.81 43.18 62.84 49.17 L62.84 49.17 L38.1 86.51 L13.36 49.17 C9.39 43.18 9.05 40.84 9.05 37.25 C9.05 21.79 27.8 7.56 37.1 3.12 Z";
const WP_INNER =
  "M38.1 9.1 C47.51 13.93 62.07 24.47 62.07 37.25 C62.07 40.06 62.07 41.36 59.17 46.73 L38.1 78.1 L17.03 46.73 C14.13 41.36 14.13 40.06 14.13 37.25 C14.13 24.47 28.69 13.93 38.1 9.1 Z";
const WP_ROOF =
  "M38.25 16.3 C39.75 16.3 55.9 27.5 56.25 37.6 Q56.25 38 55.85 38 H20.65 Q20.25 38 20.25 37.6 C20.6 27.5 36.75 16.3 38.25 16.3 Z";
const WP_GEM = "M37.55 24.6 L48.1 37.6 L37.55 50.62 L27 37.6 Z";
const WP_EDGE = "M27 37.6 L37.55 24.6 L48.1 37.6";

export function MapWaypoint({
  lit,
  className = "",
  style,
}: Art & { lit?: boolean; style?: CSSProperties }) {
  const clip = useId();
  const gem = lit ? "#ec8fc9" : "#3594d4";
  const edge = lit ? "#ffd6ef" : "#1ee6f2";
  return (
    <svg
      viewBox="6 1.5 64 87"
      className={className}
      style={style}
      aria-hidden="true"
    >
      <defs>
        <clipPath id={clip}>
          <path d={WP_GEM} />
        </clipPath>
      </defs>
      <path d={WP_INNER} fill="#f7f7f7" />
      <path d={`${WP_OUTER} ${WP_INNER}`} fill="#3b3b3b" fillRule="evenodd" />
      <path d={WP_ROOF} fill="#5f5e58" />
      <path
        d={WP_EDGE}
        fill="none"
        stroke={edge}
        strokeWidth="2.2"
        strokeOpacity="0.45"
        strokeLinejoin="round"
      />
      <path d={WP_GEM} fill={gem} />
      <path
        d={WP_EDGE}
        fill="none"
        stroke={edge}
        strokeWidth="5.9"
        strokeLinejoin="round"
        clipPath={`url(#${clip})`}
      />
    </svg>
  );
}

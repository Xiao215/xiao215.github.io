// A small teleport waypoint in the site's colours: a horseshoe crown holding a
// pink crystal, a ringed stem and a spindle bob, hovering over a sigil ring.
// Drawn in SVG so it stays crisp at nav size.

import { PINK } from "@/lib/palette";

export function Totem({ className = "" }: { className?: string }) {
  // Chunky on purpose: at nav size thin strokes vanish.
  return (
    <svg
      viewBox="0 0 24 36"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      {/* crown: a horseshoe with flared tips */}
      <path
        d="M3.4 2.2 C2.6 9.4 6.8 13.4 12 13.8 C17.2 13.4 21.4 9.4 20.6 2.2"
        fill="none"
        stroke="#f6edf7"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <path
        d="M3.4 2.2 L1.4 3.6 M20.6 2.2 L22.6 3.6"
        stroke="#f6edf7"
        strokeWidth="2"
        strokeLinecap="round"
      />
      {/* crystal held in the crown */}
      <path d="M12 2 L16.2 7.6 L12 12.6 L7.8 7.6 Z" fill={PINK} />
      <path d="M12 2 L12 12.6 L7.8 7.6 Z" fill="#ffd9f0" />
      {/* stem with a ring */}
      <rect x="10.4" y="13.2" width="3.2" height="5.4" rx="0.8" fill="#d9cdea" />
      <rect x="7.8" y="15" width="8.4" height="2.2" rx="1.1" fill="#f6edf7" />
      {/* spindle bob */}
      <path
        d="M12 18.4 L17.6 23.6 L12 34.4 L6.4 23.6 Z"
        fill="#3a3550"
        stroke="#c9c9f7"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      <path d="M12 21 L12 31" stroke={PINK} strokeWidth="1.6" />
      <circle cx="12" cy="23.6" r="1.9" fill={PINK} />
    </svg>
  );
}

// The active nav link's marker: the totem bobbing over its sigil ring, with a
// few motes rising. It sits in a relatively positioned link and plays its
// arrival each time it mounts, so it lands on whichever tab you open.
export function Waypoint() {
  return (
    <span className="wp" aria-hidden="true">
      <span className="wp-float">
        <Totem />
      </span>
      <i className="wp-ring" />
      <i className="wp-mote m1" />
      <i className="wp-mote m2" />
      <i className="wp-mote m3" />
    </span>
  );
}

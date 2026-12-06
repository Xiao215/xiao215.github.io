"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { GlobeBench } from "@/components/figures";
import {
  antipodeOf,
  codeFor,
  createGlobe,
  headingBetween,
  localTimeAt,
  travelLegs,
  travelStats,
  utcOffsetHours,
  type GlobeHandle,
  type GlobeLeg,
  type GlobeTheme,
} from "@/lib/globe-canvas";
import { travelPlaces } from "@/lib/travel-data";
import { MapWaypoint } from "@/components/teyvat-art";
import { TravelExploration } from "@/components/travel-exploration";
import { CREAM, LAVENDER, PINK } from "@/lib/palette";

const THEME: GlobeTheme = {
  shadow: "#181848",
  sphere: ["#2b3042", "#1b1e2a"],
  rim: "rgba(169,169,239,0.3)",
  atmosphere: LAVENDER,
  atmosphereAlpha: 0.17,
  atmosphereSize: 1.16,
  graticule: { color: "#5c526f", alpha: 0.26, width: 1 },
  equator: { color: PINK, alpha: 0.2, width: 1 },
  // Solid land lit like the sphere; the countries a city sits in are tinted pink.
  land: { light: "#4a4a68", dark: "#2e3044", visited: PINK, visitedAlpha: 0.2 },
  coast: { color: CREAM, alpha: 0.75, width: 1.1 },
  // Solid (the overland routes are the dashed cream lines) and a touch fainter
  // than the coast, so the land still reads as one shape.
  borders: { color: CREAM, alpha: 0.4, width: 0.85 },
  arc: {
    color: LAVENDER,
    activeColor: PINK,
    width: 0.85,
    activeScale: 1.45,
    alpha: 0.95,
    dimAlpha: 0.26,
    glow: 3.5,
  },
  ground: {
    color: CREAM,
    activeColor: "#ffeed8",
    width: 1,
    activeScale: 1.55,
    alpha: 0.72,
    dimAlpha: 0.22,
    dash: [2, 2.6],
  },
  marker: {
    color: CREAM,
    activeColor: PINK,
    size: 2.6,
    alpha: 0.85,
    ring: "rgba(240,216,192,0.5)",
    pulse: true,
    glow: true,
  },
  label: {
    font: "600 12px Arial, sans-serif",
    activeFont: "600 14px Arial, sans-serif",
    color: "#c9bed8",
    activeColor: "#181848",
    background: "rgba(24,26,36,0.88)",
    activeBackground: PINK,
    border: "rgba(92,82,111,0.8)",
    activeBorder: PINK,
    leader: PINK,
  },
};

const START = Math.max(
  0,
  travelPlaces.findIndex((place) => place.id === "san-francisco"),
);

const ranks = (() => {
  const table = new Map<string, { rank: number; total: number }>();
  (["flight", "ground"] as const).forEach((kind) => {
    const legs = travelLegs.filter((leg) => leg.kind === kind).sort((a, b) => b.km - a.km);
    legs.forEach((leg, index) => table.set(leg.id, { rank: index + 1, total: legs.length }));
  });
  return table;
})();

const facts = (() => {
  const ends = new Map<number, number>();
  travelLegs.forEach((leg) => {
    if (leg.kind === "ground") return;
    ends.set(leg.fromIndex, (ends.get(leg.fromIndex) ?? 0) + 1);
    ends.set(leg.toIndex, (ends.get(leg.toIndex) ?? 0) + 1);
  });
  let hub = 0;
  ends.forEach((count, index) => {
    if (count > (ends.get(hub) ?? 0)) hub = index;
  });
  const south = travelPlaces.reduce((lowest, place) =>
    place.lat < lowest.lat ? place : lowest,
  );
  return { hub, hubCount: ends.get(hub) ?? 0, south };
})();

function number(value: number) {
  return value.toLocaleString("en-US");
}

function clockShift(from: number, to: number) {
  const hours = utcOffsetHours(travelPlaces[to]) - utcOffsetHours(travelPlaces[from]);
  if (hours === 0) return "Same clock";
  return `${hours > 0 ? "+" : "−"}${Math.abs(hours)}h`;
}

function legsTouching(index: number) {
  return travelLegs
    .filter((leg) => leg.fromIndex === index || leg.toIndex === index)
    .sort((a, b) => {
      if ((a.kind === "ground") !== (b.kind === "ground")) {
        return a.kind === "ground" ? 1 : -1;
      }
      return b.km - a.km;
    });
}

/** Clocks only show minutes, so a tick every 20s is plenty. */
function everyTwentySeconds(onTick: () => void) {
  const timer = window.setInterval(onTick, 20000);
  return () => window.clearInterval(timer);
}

/**
 * The local time owns its own clock, so the tick re-renders this text and not
 * the whole explorer. The server has no "now", so it renders a dash.
 */
function LocalTime({ place }: { place: (typeof travelPlaces)[number] }) {
  const time = useSyncExternalStore(
    everyTwentySeconds,
    () => localTimeAt(place),
    () => "—",
  );
  return <>{time}</>;
}

function GuildSeal() {
  return (
    <svg viewBox="0 0 100 100" className="permit__seal" aria-hidden="true">
      <circle cx="50" cy="50" r="46" fill="#c45a91" />
      <circle cx="50" cy="50" r="40" fill="none" stroke="#f7d3e7" strokeWidth="2" />
      <circle cx="50" cy="50" r="27" fill="none" stroke="#f7d3e7" strokeWidth="1.5" strokeDasharray="3 3" />
      <path d="M50 28 L62 50 L50 72 L38 50 Z" fill="#f7d3e7" />
      <path d="M50 37 L56 50 L50 63 L44 50 Z" fill="#c45a91" />
    </svg>
  );
}

export function TravelExplorer() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const globeRef = useRef<GlobeHandle | null>(null);

  const [selected, setSelected] = useState(START);
  const [ticket, setTicket] = useState<GlobeLeg | null>(() => legsTouching(START)[0] ?? null);
  // The ticket reads as arriving at the city you have selected.
  const [ticketTo, setTicketTo] = useState(START);
  const [query, setQuery] = useState("");
  // Set for a moment when someone scrolls over the globe without a modifier key.
  // The text stays put after it hides, so it can fade out rather than vanish.
  const [zoomHint, setZoomHint] = useState("");
  const [hintOn, setHintOn] = useState(false);
  const hintTimer = useRef(0);

  const place = travelPlaces[selected];
  const connections = useMemo(() => legsTouching(selected), [selected]);
  const groundCount = connections.filter((leg) => leg.kind === "ground").length;
  const flightCount = connections.length - groundCount;
  // "3 flights · 2 overland", dropping whichever kind this city has none of.
  const routeSummary =
    [
      flightCount ? `${flightCount} ${flightCount === 1 ? "flight" : "flights"}` : "",
      groundCount ? `${groundCount} overland` : "",
    ]
      .filter(Boolean)
      .join(" · ") || "None yet";
  // Scans every land dot, so only redo it when the city changes.
  const antipode = useMemo(() => antipodeOf(travelPlaces[selected]), [selected]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const globe = createGlobe(canvas, {
      theme: THEME,
      selected: START,
      fill: 0.88,
      focus: true,
      // The state setters are stable, so this closure never goes stale.
      onSelect: (_place, index) => {
        setSelected(index);
        setTicket(legsTouching(index)[0] ?? null);
        setTicketTo(index);
      },
      onZoomHint: () => {
        const mac = /Mac|iPhone|iPad/.test(navigator.userAgent);
        setZoomHint(`Hold ${mac ? "⌘" : "Ctrl"} or Shift and scroll to zoom`);
        setHintOn(true);
        window.clearTimeout(hintTimer.current);
        hintTimer.current = window.setTimeout(() => setHintOn(false), 1600);
      },
    });
    globeRef.current = globe;
    return () => {
      window.clearTimeout(hintTimer.current);
      globe.destroy();
      globeRef.current = null;
    };
  }, []);

  function goTo(index: number, leg?: GlobeLeg) {
    globeRef.current?.select(index);
    setSelected(index);
    setTicket(leg ?? legsTouching(index)[0] ?? null);
    setTicketTo(index);
  }

  const grouped = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const groups = new Map<string, { place: (typeof travelPlaces)[number]; index: number }[]>();
    travelPlaces.forEach((item, index) => {
      if (needle && !`${item.place} ${item.country}`.toLowerCase().includes(needle)) return;
      const list = groups.get(item.continent) ?? [];
      list.push({ place: item, index });
      groups.set(item.continent, list);
    });
    return [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [query]);

  const arrivalIndex = ticket
    ? ticket.fromIndex === ticketTo || ticket.toIndex === ticketTo
      ? ticketTo
      : ticket.toIndex
    : -1;
  const toPlace = ticket ? travelPlaces[arrivalIndex] : null;
  const fromPlace = ticket
    ? travelPlaces[ticket.fromIndex === arrivalIndex ? ticket.toIndex : ticket.fromIndex]
    : null;
  const ticketRank = ticket ? ranks.get(ticket.id) : undefined;
  const ground = ticket?.kind === "ground";

  return (
    <section className="min-w-0 space-y-4">
      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(300px,0.7fr)]">
        <div className="globe-card">
          <div className="globe-card__bar">
            <div>
              <p className="font-mono text-xs uppercase text-accent-strong">Travel map</p>
            </div>
            <div className="globe-zoom">
              <button type="button" aria-label="Zoom in" onClick={() => globeRef.current?.zoomBy(1.6)}>
                +
              </button>
              <button type="button" aria-label="Zoom out" onClick={() => globeRef.current?.zoomBy(1 / 1.6)}>
                &minus;
              </button>
            </div>
          </div>

          <div className="globe-stage">
            <canvas
              ref={canvasRef}
              className="globe-canvas"
              aria-label="Interactive travel globe"
            />
            <p className={`globe-hint${hintOn ? " is-on" : ""}`} aria-hidden="true">
              {zoomHint}
            </p>
            {/* The place name fades in as you arrive, as it does when you walk
                into a new area in the game. */}
            <div key={selected} className="area-banner" aria-hidden="true">
              <p className="area-banner__top">{place.continent}</p>
              <div className="area-banner__row">
                <i />
                <b>{place.place}</b>
                <i />
              </div>
              <p className="area-banner__sub">{place.country}</p>
            </div>
            <GlobeBench />
          </div>

        </div>

        <aside className="travel-rail">
          {ticket && fromPlace && toPlace ? (
            <div className={`permit${ground ? " permit--ground" : ""}`}>
              <div className="permit__art" aria-hidden="true">
                <MapWaypoint lit className="permit__pin" />
              </div>
              <div className="permit__main">
                <div className="permit__brand">
                  <span>Adventurers&apos; Guild</span>
                  <b>{ground ? "Overland permit" : "Travel permit"}</b>
                </div>
                <div className="permit__route">
                  <div>
                    <b>{codeFor(fromPlace)}</b>
                    <span>{fromPlace.place}</span>
                  </div>
                  <div className="permit__line" aria-hidden="true">
                    <i />
                    <svg viewBox="0 0 16 16">
                      <path d="M8 1.5 L13 8 L8 14.5 L3 8 Z" />
                    </svg>
                    <i />
                  </div>
                  <div>
                    <b>{codeFor(toPlace)}</b>
                    <span>{toPlace.place}</span>
                  </div>
                </div>
                <dl className="permit__meta">
                  <div>
                    <dt>Distance</dt>
                    <dd>{number(ticket.km)} km</dd>
                  </div>
                  <div>
                    <dt>Heading</dt>
                    <dd>{headingBetween(fromPlace, toPlace)}</dd>
                  </div>
                  <div>
                    <dt>Clocks move</dt>
                    <dd>{clockShift(travelPlaces.indexOf(fromPlace), arrivalIndex)}</dd>
                  </div>
                </dl>
              </div>
              <div className="permit__stub">
                <small>Longest</small>
                <span className="permit__rank">#{ticketRank?.rank ?? 1}</span>
                <small>of {ticketRank?.total ?? 0}</small>
                {/* Pressed again each time a new permit is issued. */}
                <GuildSeal key={`${ticket.id}-${arrivalIndex}`} />
              </div>
            </div>
          ) : null}

          <div className="travel-card">
            <p className="font-mono text-xs uppercase text-accent-strong">Selected</p>
            <h3 className="mt-2 font-[family-name:var(--font-display-serif)] text-2xl font-bold text-foreground">{place.place}</h3>
            <p className="text-sm text-muted">
              {place.country} · {place.continent}
            </p>
            <dl className="travel-meta">
              <div>
                <dt>Coordinates</dt>
                <dd>
                  {Math.abs(place.lat).toFixed(1)}&deg;{place.lat >= 0 ? "N" : "S"}{" "}
                  {Math.abs(place.lng).toFixed(1)}&deg;{place.lng >= 0 ? "E" : "W"}
                </dd>
              </div>
              <div>
                <dt>Time there now</dt>
                <dd>
                  <LocalTime place={place} />
                </dd>
              </div>
              <div>
                <dt>Routes</dt>
                <dd className="travel-meta__wrap">{routeSummary}</dd>
              </div>
              <div>
                <dt>Other side</dt>
                <dd>{antipode}</dd>
              </div>
            </dl>
          </div>

          <div className="travel-card">
            <p className="font-mono text-xs uppercase text-accent-strong">Routes from here</p>
            <div className="travel-legs">
              {connections.map((leg) => {
                const otherIndex = leg.fromIndex === selected ? leg.toIndex : leg.fromIndex;
                return (
                  <button
                    key={leg.id}
                    type="button"
                    onClick={() => goTo(otherIndex, leg)}
                  >
                    <span>
                      {travelPlaces[otherIndex].place}
                      <i>{leg.kind === "ground" ? "overland" : "flight"}</i>
                    </span>
                    <span className="km">{number(leg.km)} km</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="travel-card">
            <label>
              <span className="sr-only">Find a city</span>
              <input
                type="search"
                className="travel-search"
                placeholder="Find a city"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
            <div className="travel-index">
              {grouped.map(([continent, items]) => (
                <div key={continent}>
                  <h4>{continent}</h4>
                  {items.map(({ place: item, index }) => (
                    <button
                      key={item.id}
                      type="button"
                      aria-current={index === selected}
                      onClick={() => goTo(index)}
                    >
                      <span>{item.place}</span>
                      <small>{item.country}</small>
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </aside>
      </div>

      <TravelExploration />

      <div className="travel-facts">
        <p>
          <b>{number(travelStats.km)} km</b> of flights, or{" "}
          <b>{(travelStats.km / 40075).toFixed(1)}</b> laps of the equator.
        </p>
        <p>
          <b>{travelPlaces[facts.hub].place}</b> is the hub. <b>{facts.hubCount}</b> of the{" "}
          {travelStats.flights} flights start or end there.
        </p>
        <p>
          {facts.south.lat >= 0 ? (
            <>
              Every city is north of the equator. The closest is{" "}
              <b>{facts.south.place}</b>, at <b>{facts.south.lat.toFixed(1)}&deg; N</b>.
            </>
          ) : (
            <>
              The furthest south is <b>{facts.south.place}</b>, at{" "}
              <b>{Math.abs(facts.south.lat).toFixed(1)}&deg; S</b>.
            </>
          )}
        </p>
      </div>
    </section>
  );
}

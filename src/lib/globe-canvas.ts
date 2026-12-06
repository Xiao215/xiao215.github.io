/**
 * An orthographic globe drawn on a 2D canvas: no 3D library, no WebGL.
 *
 * Everything is a unit sphere that gets rotated, projected and drawn back to
 * front. That buys exact control over something a generic globe gets wrong:
 * arcs fading as they pass behind the planet. The one exception is the filled
 * land: d3-geo draws that, because cutting polygons off cleanly at the horizon
 * is exactly the fiddly part it gets right.
 */
import { geoContains, geoOrthographic, geoPath } from "d3-geo";
import type { MultiPolygon } from "geojson";
import geometry from "@/lib/globe-geometry.json";
import {
  travelGroundLegs,
  travelPlaceCodes,
  travelPlaces,
  travelRoutes,
} from "@/lib/travel-data";

const DEG = Math.PI / 180;

export type GlobePlace = (typeof travelPlaces)[number];
export type LegKind = "flight" | "ground";

export type GlobeLeg = {
  id: string;
  kind: LegKind;
  fromIndex: number;
  toIndex: number;
  km: number;
  points: Float32Array;
  seed: number;
};

type Vec = [number, number, number];
/** A [lng, lat] pair, as the generated geometry stores them. */
type Point = readonly number[];

/** Land filled solid, lit from the same corner as the sphere. */
export type LandStyle = {
  light: string;
  dark: string;
  /** Tint for the countries a travel city sits in. */
  visited?: string;
  visitedAlpha?: number;
};

export type LineStyle = { color: string; alpha: number; width: number };

export type ArcStyle = {
  color: string;
  activeColor: string;
  width: number;
  alpha: number;
  activeScale?: number;
  dimAlpha?: number;
  glow?: number;
  dash?: number[];
};

export type MarkerStyle = {
  color: string;
  activeColor: string;
  size: number;
  alpha?: number;
  ring?: string;
  pulse?: boolean;
  glow?: boolean;
};

export type LabelStyle = {
  font: string;
  activeFont: string;
  color: string;
  activeColor: string;
  background: string;
  activeBackground: string;
  border: string;
  activeBorder: string;
  leader: string;
};

export type GlobeTheme = {
  sphere: [string, string];
  rim?: string;
  shadow?: string;
  atmosphere?: string;
  atmosphereAlpha?: number;
  atmosphereSize?: number;
  graticule?: LineStyle;
  equator?: LineStyle;
  land?: LandStyle;
  coast?: LineStyle;
  borders?: LineStyle;
  arc: ArcStyle;
  ground?: ArcStyle;
  marker: MarkerStyle;
  label?: LabelStyle;
};

export type GlobeOptions = {
  theme: GlobeTheme;
  selected: number;
  fill?: number;
  focus?: boolean;
  onSelect?: (place: GlobePlace, index: number, fromCanvas: boolean) => void;
  /** A plain scroll over the globe: the page scrolls, so say how to zoom instead. */
  onZoomHint?: () => void;
};

export type GlobeHandle = {
  select: (index: number) => void;
  /** Zoom by a factor about the middle of the globe, as the +/- buttons do. */
  zoomBy: (factor: number) => void;
  destroy: () => void;
};

const MIN_ZOOM = 1;
const MAX_ZOOM = 5;

function toVec(lat: number, lng: number): Vec {
  const phi = (90 - lat) * DEG;
  const theta = (lng + 180) * DEG;
  const sin = Math.sin(phi);
  return [-sin * Math.cos(theta), Math.cos(phi), sin * Math.sin(theta)];
}

function slerp(a: Vec, b: Vec, t: number): Vec {
  const dot = Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
  const angle = Math.acos(dot);
  if (angle < 1e-6) return [a[0], a[1], a[2]];
  const sin = Math.sin(angle);
  const wa = Math.sin((1 - t) * angle) / sin;
  const wb = Math.sin(t * angle) / sin;
  return [a[0] * wa + b[0] * wb, a[1] * wa + b[1] * wb, a[2] * wa + b[2] * wb];
}

function packPoints(pairs: readonly Point[]) {
  const out = new Float32Array(pairs.length * 3);
  pairs.forEach((pair, index) => {
    const v = toVec(pair[1], pair[0]);
    out[index * 3] = v[0];
    out[index * 3 + 1] = v[1];
    out[index * 3 + 2] = v[2];
  });
  return out;
}

/** Split long segments so a polyline hugs the sphere instead of cutting through it. */
function packLine(coords: readonly Point[]) {
  const points: Vec[] = [];
  for (let i = 0; i < coords.length; i += 1) {
    const a = toVec(coords[i][1], coords[i][0]);
    const next = coords[i + 1];
    if (!next) {
      points.push(a);
      break;
    }
    const b = toVec(next[1], next[0]);
    const dot = Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
    const steps = Math.max(1, Math.ceil(Math.acos(dot) / 0.035));
    for (let s = 0; s < steps; s += 1) points.push(slerp(a, b, s / steps));
  }
  const out = new Float32Array(points.length * 3);
  points.forEach((p, i) => {
    out[i * 3] = p[0];
    out[i * 3 + 1] = p[1];
    out[i * 3 + 2] = p[2];
  });
  return out;
}

function packLines(lines: readonly (readonly Point[])[]) {
  return lines.map(packLine);
}

function ringOfLines(stepDeg: number) {
  const lines: Point[][] = [];
  for (let lat = -60; lat <= 60; lat += stepDeg) {
    const coords: Point[] = [];
    for (let i = 0; i <= 180; i += 1) coords.push([-180 + i * 2, lat]);
    lines.push(coords);
  }
  for (let lng = -180; lng < 180; lng += stepDeg) {
    const coords: Point[] = [];
    for (let i = 0; i <= 90; i += 1) coords.push([lng, -90 + i * 2]);
    lines.push(coords);
  }
  return packLines(lines);
}

export function greatCircleKm(a: GlobePlace, b: GlobePlace) {
  const dLat = (b.lat - a.lat) * DEG;
  const dLng = (b.lng - a.lng) * DEG;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * DEG) * Math.cos(b.lat * DEG) * Math.sin(dLng / 2) ** 2;
  return Math.round(6371 * 2 * Math.asin(Math.min(1, Math.sqrt(h))));
}

export function headingBetween(a: GlobePlace, b: GlobePlace) {
  const p1 = a.lat * DEG;
  const p2 = b.lat * DEG;
  const dl = (b.lng - a.lng) * DEG;
  const y = Math.sin(dl) * Math.cos(p2);
  const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
  const degrees = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  const compass = "N NNE NE ENE E ESE SE SSE S SSW SW WSW W WNW NW NNW".split(" ");
  return `${Math.round(degrees)}° ${compass[Math.round(degrees / 22.5) % 16]}`;
}

/** Offsets come from longitude: right to the hour nearly everywhere, and no table to keep. */
export function utcOffsetHours(place: GlobePlace) {
  return Math.round(place.lng / 15);
}

export function localTimeAt(place: GlobePlace) {
  const now = new Date();
  const utc = now.getTime() + now.getTimezoneOffset() * 60000;
  return new Date(utc + utcOffsetHours(place) * 3600000)
    .toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })
    .toLowerCase();
}

/** The point on the exact opposite side of the planet, and whether anything is there. */
export function antipodeOf(place: GlobePlace) {
  const lat = -place.lat;
  const lng = place.lng > 0 ? place.lng - 180 : place.lng + 180;
  const land = countryAt(lng, lat) >= 0;
  const north = lat >= 0 ? "N" : "S";
  const east = lng >= 0 ? "E" : "W";
  return `${land ? "Land" : "Ocean"} \u00b7 ${Math.abs(lat).toFixed(0)}${north} ${Math.abs(lng).toFixed(0)}${east}`;
}

export function codeFor(place: GlobePlace) {
  return travelPlaceCodes[place.id];
}

const placeIndex = new Map(travelPlaces.map((place, index) => [place.id, index]));

function buildLeg(
  leg: { id: string; from: GlobePlace; to: GlobePlace },
  kind: LegKind,
): GlobeLeg {
  const a = toVec(leg.from.lat, leg.from.lng);
  const b = toVec(leg.to.lat, leg.to.lng);
  const dot = Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
  const angle = Math.acos(dot);
  const lift =
    kind === "ground"
      ? Math.min(0.02, angle * 0.02)
      : Math.max(0.035, Math.min(0.17, angle * 0.075));
  const count = 64;
  const points = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    const t = i / (count - 1);
    const p = slerp(a, b, t);
    const length = Math.hypot(p[0], p[1], p[2]);
    const scale = (1 + Math.sin(Math.PI * t) * lift) / length;
    points[i * 3] = p[0] * scale;
    points[i * 3 + 1] = p[1] * scale;
    points[i * 3 + 2] = p[2] * scale;
  }
  return {
    id: leg.id,
    kind,
    fromIndex: placeIndex.get(leg.from.id) ?? 0,
    toIndex: placeIndex.get(leg.to.id) ?? 0,
    km: greatCircleKm(leg.from, leg.to),
    points,
    seed: (placeIndex.get(leg.from.id) ?? 0) / travelPlaces.length,
  };
}

export const travelLegs: GlobeLeg[] = [
  ...travelRoutes.map((leg) => buildLeg(leg, "flight")),
  ...travelGroundLegs.map((leg) => buildLeg(leg, "ground")),
];

/** The land as one shape, for the fill. */
const landShape: MultiPolygon = { type: "MultiPolygon", coordinates: geometry.land };

/**
 * The coastline is the land's outline, less the straight edges world-atlas
 * adds along the date line where it cuts Russia, Fiji and Antarctica in two.
 */
function coastLines() {
  const lines: Point[][] = [];
  for (const ring of geometry.land.flat()) {
    let line: Point[] = [];
    for (const point of ring) {
      const last = line[line.length - 1];
      if (last && Math.abs(last[0]) === 180 && Math.abs(point[0]) === 180) {
        if (line.length > 1) lines.push(line);
        line = [];
      }
      line.push(point);
    }
    if (line.length > 1) lines.push(line);
  }
  return lines;
}

/**
 * Each country with a rough longitude/latitude box. A point test against every
 * country costs ~90ms (more on a phone); the box rules out all but one or two.
 * A box wider than half the planet means the country crosses the date line, so
 * only its latitudes count.
 */
const countryBoxes = geometry.countries.map((polygons) => {
  let west = 180;
  let east = -180;
  let south = 90;
  let north = -90;
  for (const ring of polygons.flat()) {
    for (const [lng, lat] of ring) {
      west = Math.min(west, lng);
      east = Math.max(east, lng);
      south = Math.min(south, lat);
      north = Math.max(north, lat);
    }
  }
  const shape: MultiPolygon = { type: "MultiPolygon", coordinates: polygons };
  return { shape, west, east, south, north, wraps: east - west > 180 };
});

/** The index of the country at a point, or -1 for the sea. */
function countryAt(lng: number, lat: number) {
  return countryBoxes.findIndex(
    (box) =>
      lat >= box.south &&
      lat <= box.north &&
      (box.wraps || (lng >= box.west && lng <= box.east)) &&
      geoContains(box.shape, [lng, lat]),
  );
}

/**
 * The countries the travel cities sit in, worked out once when the first globe
 * is made: a few dozen point-in-polygon tests, done while the page is loading
 * anyway, so the tint never arrives later and forces a redraw mid-scroll.
 */
let visitedShape: MultiPolygon | null = null;
function findVisitedCountries() {
  if (!visitedShape) {
    const visited = new Set(travelPlaces.map((place) => countryAt(place.lng, place.lat)));
    visitedShape = {
      type: "MultiPolygon",
      coordinates: geometry.countries.filter((_, index) => visited.has(index)).flat(),
    };
  }
  return visitedShape;
}

const shared = {
  coast: packLines(coastLines()),
  borders: packLines(geometry.borders),
  graticule: ringOfLines(30),
  equator: packLines([
    Array.from({ length: 181 }, (_, i) => [-180 + i * 2, 0] as Point),
  ]),
  markers: packPoints(travelPlaces.map((p) => [p.lng, p.lat] as Point)),
};

export const travelStats = (() => {
  const flights = travelLegs.filter((leg) => leg.kind === "flight");
  const countries = new Set(travelPlaces.map((p) => p.country));
  return {
    cities: travelPlaces.length,
    countries: countries.size,
    flights: flights.length,
    km: flights.reduce((sum, leg) => sum + leg.km, 0),
  };
})();

function rotationFor(lat: number, lng: number) {
  const v = toVec(lat, lng);
  return {
    yaw: Math.atan2(-v[0], v[2]),
    pitch: Math.atan2(v[1], Math.hypot(v[0], v[2])),
  };
}

function rgba(hex: string, alpha: number) {
  let value = hex.replace("#", "");
  if (value.length === 3) {
    value = value[0] + value[0] + value[1] + value[1] + value[2] + value[2];
  }
  const n = parseInt(value, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

export function createGlobe(
  canvas: HTMLCanvasElement,
  options: GlobeOptions,
): GlobeHandle {
  const context = canvas.getContext("2d");
  if (!context) {
    return { select: () => {}, zoomBy: () => {}, destroy: () => {} };
  }
  /** Where the draw functions paint: the canvas, or the cached layer below. */
  const main = context;
  let ctx = main;
  /**
   * Once the globe has stopped turning, everything but the selected marker
   * (whose ring pulses) and the labels is painted once into this layer and
   * copied each frame, instead of redrawing ~13k dots and every glow.
   */
  const layer = document.createElement("canvas");
  const layerCtx = layer.getContext("2d");
  let layerKey = "";
  let shownKey = "";
  /**
   * Under that, the planet alone (sphere, land, lines), which only changes when
   * the globe turns or zooms. Hovering or picking a city then redraws just the
   * routes and markers instead of refilling every country.
   */
  const ground = document.createElement("canvas");
  const groundCtx = ground.getContext("2d");
  let groundKey = "";
  const theme = options.theme;
  const reduceMotion =
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  let width = 0;
  let height = 0;
  /** The globe's radius at zoom 1; `radius` is that times the current zoom. */
  let baseRadius = 0;
  let radius = 0;
  let zoom = 1;
  let zoomTarget = 1;
  let centerX = 0;
  let centerY = 0;

  let selected = options.selected;
  let hovered = -1;

  const start = rotationFor(travelPlaces[selected].lat, travelPlaces[selected].lng);
  const rotation = { yaw: start.yaw, pitch: start.pitch };
  const target = { yaw: start.yaw, pitch: start.pitch };
  const projected = new Float32Array(travelPlaces.length * 3);

  let dragging = false;
  let moved = false;
  let lastX = 0;
  let lastY = 0;
  let frameId = 0;
  let dead = false;
  let cosYaw = 1;
  let sinYaw = 0;
  let cosPitch = 1;
  let sinPitch = 0;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    width = Math.max(1, rect.width);
    height = Math.max(1, rect.height);
    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    layer.width = canvas.width;
    layer.height = canvas.height;
    layerCtx?.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    ground.width = canvas.width;
    ground.height = canvas.height;
    groundCtx?.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    layerKey = shownKey = groundKey = "";
    baseRadius = (Math.min(width, height) / 2) * (options.fill ?? 0.9);
    radius = baseRadius * zoom;
    centerX = width / 2;
    centerY = height / 2;
  }

  /** The last projected point: screen x, y and depth (> 0 faces the viewer). */
  let px = 0;
  let py = 0;
  let pz = 0;
  /** Rotate and project one point into px, py, pz (no array per point: this runs ~20k times a frame). */
  function project(index: number, source: Float32Array) {
    const x = source[index];
    const y = source[index + 1];
    const z = source[index + 2];
    const x1 = x * cosYaw + z * sinYaw;
    const z1 = -x * sinYaw + z * cosYaw;
    px = centerX + x1 * radius;
    py = centerY - (y * cosPitch - z1 * sinPitch) * radius;
    pz = y * sinPitch + z1 * cosPitch;
  }

  function drawSphere() {
    if (theme.shadow) {
      const shade = ctx.createRadialGradient(
        centerX,
        centerY,
        radius * 0.85,
        centerX,
        centerY,
        radius * 1.55,
      );
      shade.addColorStop(0, rgba(theme.shadow, 0.5));
      shade.addColorStop(1, rgba(theme.shadow, 0));
      ctx.fillStyle = shade;
      ctx.beginPath();
      ctx.arc(centerX, centerY, radius * 1.55, 0, Math.PI * 2);
      ctx.fill();
    }
    const fill = ctx.createRadialGradient(
      centerX - radius * 0.35,
      centerY - radius * 0.4,
      radius * 0.1,
      centerX,
      centerY,
      radius * 1.02,
    );
    fill.addColorStop(0, theme.sphere[0]);
    fill.addColorStop(1, theme.sphere[1]);
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
    ctx.fill();
    if (theme.rim) {
      ctx.strokeStyle = theme.rim;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawAtmosphere() {
    if (!theme.atmosphere) return;
    const size = radius * (theme.atmosphereSize ?? 1.2);
    const glow = ctx.createRadialGradient(
      centerX,
      centerY,
      radius * 0.97,
      centerX,
      centerY,
      size,
    );
    glow.addColorStop(0, rgba(theme.atmosphere, theme.atmosphereAlpha ?? 0.2));
    glow.addColorStop(1, rgba(theme.atmosphere, 0));
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(centerX, centerY, size, 0, Math.PI * 2);
    ctx.fill();
  }

  /**
   * d3's orthographic projection set to match project(): our yaw is its
   * longitude turn less a quarter (the two frames start 90 degrees apart), and
   * our pitch is its tilt with the sign flipped.
   */
  const landProjection = geoOrthographic().clipAngle(90).precision(1);
  if (theme.land?.visited) findVisitedCountries();

  function drawLand(style: LandStyle) {
    landProjection
      .translate([centerX, centerY])
      .scale(radius)
      .rotate([rotation.yaw / DEG + 90, -rotation.pitch / DEG]);
    const path = geoPath(landProjection, ctx);
    const fill = ctx.createRadialGradient(
      centerX - radius * 0.4,
      centerY - radius * 0.45,
      radius * 0.05,
      centerX,
      centerY,
      radius * 1.05,
    );
    fill.addColorStop(0, style.light);
    fill.addColorStop(1, style.dark);
    ctx.fillStyle = fill;
    ctx.beginPath();
    path(landShape);
    ctx.fill();
    if (style.visited && visitedShape) {
      ctx.fillStyle = rgba(style.visited, style.visitedAlpha ?? 0.2);
      ctx.beginPath();
      path(visitedShape);
      ctx.fill();
    }
  }

  function drawLines(lines: Float32Array[], style: LineStyle) {
    ctx.strokeStyle = style.color;
    ctx.lineWidth = style.width;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.globalAlpha = style.alpha;
    for (const source of lines) {
      let open = false;
      ctx.beginPath();
      for (let i = 0; i < source.length; i += 3) {
        project(i, source);
        if (pz <= 0.01) {
          open = false;
          continue;
        }
        if (open) {
          ctx.lineTo(px, py);
        } else {
          ctx.moveTo(px, py);
          open = true;
        }
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /** With focus on, legs that touch the selected city are lit and the rest dim. */
  function legWeight(leg: GlobeLeg) {
    if (!options.focus) return 1;
    if (leg.fromIndex === selected || leg.toIndex === selected) return 1;
    return theme.arc.dimAlpha ?? 0.16;
  }

  /** Weights and draw order (dim first, lit on top) only change with the selection. */
  let weights: number[] = [];
  let order: number[] = [];
  function weigh() {
    weights = travelLegs.map(legWeight);
    order = travelLegs.map((_, index) => index);
    order.sort((a, b) => weights[a] - weights[b]);
  }
  weigh();

  /**
   * An arc rides above the surface, so part of it clears the limb even when its
   * midpoint is on the far side. Hide only what the sphere actually covers, and
   * fade the rest in four depth bands so one arc still costs one stroke each.
   */
  const DEPTH = [0.12, 0.42, 0.72, 1];

  function drawArcs() {
    for (const index of order) {
      const leg = travelLegs[index];
      const style = leg.kind === "ground" ? theme.ground : theme.arc;
      if (!style) continue;
      const weight = weights[index];
      const lit = weight > 0.9;
      ctx.lineWidth = lit ? style.width * (style.activeScale ?? 1.5) : style.width;
      ctx.strokeStyle = lit ? style.activeColor : style.color;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.setLineDash(style.dash ?? []);
      ctx.shadowBlur = style.glow && lit ? style.glow : 0;
      if (ctx.shadowBlur) ctx.shadowColor = rgba(style.activeColor, 0.85);

      let open = false;
      let band = -1;
      let hasPrevious = false;
      let previousX = 0;
      let previousY = 0;
      for (let i = 0; i < leg.points.length; i += 3) {
        project(i, leg.points);
        const rx = (px - centerX) / radius;
        const ry = (py - centerY) / radius;
        if (pz < 0 && rx * rx + ry * ry < 1) {
          if (open) {
            ctx.stroke();
            open = false;
          }
          hasPrevious = false;
          continue;
        }
        const next = pz > 0.55 ? 3 : pz > 0.22 ? 2 : pz > 0 ? 1 : 0;
        if (!open || next !== band) {
          if (open) ctx.stroke();
          band = next;
          ctx.globalAlpha = Math.min(1, style.alpha * weight * DEPTH[band]);
          ctx.beginPath();
          if (hasPrevious) ctx.moveTo(previousX, previousY);
          else ctx.moveTo(px, py);
          ctx.lineTo(px, py);
          open = true;
        } else {
          ctx.lineTo(px, py);
        }
        previousX = px;
        previousY = py;
        hasPrevious = true;
      }
      if (open) ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.setLineDash([]);
    }
    ctx.globalAlpha = 1;
  }

  /** Markers in order, leaving out `skip` (-1 for none). */
  function drawMarkers(now: number, skip: number) {
    for (let i = 0; i < travelPlaces.length; i += 1) if (i !== skip) drawMarker(i, now);
    ctx.globalAlpha = 1;
  }

  const glowIdle = rgba(theme.marker.color, 0.95);
  const glowActive = rgba(theme.marker.activeColor, 0.95);

  function drawMarker(i: number, now: number) {
    const style = theme.marker;
    project(i * 3, shared.markers);
    projected[i * 3] = px;
    projected[i * 3 + 1] = py;
    projected[i * 3 + 2] = pz;
    if (pz <= 0.02) return;
    const active = i === selected;
    const warm = i === hovered;
    const depth = 0.35 + 0.65 * pz;
    const size = (active ? style.size * 1.5 : style.size) * (0.7 + 0.3 * pz);

    if (active && style.pulse && !reduceMotion) {
      const phase = (now % 2200) / 2200;
      ctx.globalAlpha = (1 - phase) * 0.5;
      ctx.strokeStyle = style.activeColor;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(px, py, size + phase * 22, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (active || warm) {
      ctx.globalAlpha = active ? 0.42 : 0.26;
      ctx.fillStyle = active ? style.activeColor : style.color;
      ctx.beginPath();
      ctx.arc(px, py, size * 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    const tone = active ? style.activeColor : style.color;
    ctx.globalAlpha = active ? 1 : depth * (style.alpha ?? 1) * 0.9;
    ctx.fillStyle = tone;
    if (style.glow) {
      ctx.shadowColor = active ? glowActive : glowIdle;
      ctx.shadowBlur = active ? 14 : 6;
    }
    ctx.beginPath();
    ctx.arc(px, py, size, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    if (style.ring) {
      ctx.globalAlpha = active ? 0.95 : depth * 0.45;
      ctx.strokeStyle = style.ring;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(px, py, size + 3.5, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawLabel(index: number, emphatic: boolean) {
    const style = theme.label;
    if (!style) return;
    const x = projected[index * 3];
    const y = projected[index * 3 + 1];
    if (projected[index * 3 + 2] <= 0.05) return;
    const text = travelPlaces[index].place;
    ctx.font = emphatic ? style.activeFont : style.font;
    const textWidth = ctx.measureText(text).width;
    const padX = 9;
    const padY = 6;
    const boxWidth = textWidth + padX * 2;
    const boxHeight = 14 + padY * 2;
    const toRight = x < width - textWidth - 60;
    const boxX = toRight ? x + 14 : x - 14 - boxWidth;
    const boxY = y - 22 - (14 + padY);

    ctx.globalAlpha = 1;
    ctx.strokeStyle = rgba(style.leader, emphatic ? 0.6 : 0.3);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (toRight ? 10 : -10), y - 16);
    ctx.lineTo(toRight ? boxX : boxX + boxWidth, y - 16);
    ctx.stroke();

    ctx.fillStyle = emphatic ? style.activeBackground : style.background;
    ctx.beginPath();
    ctx.roundRect(boxX, boxY, boxWidth, boxHeight, 7);
    ctx.fill();
    ctx.strokeStyle = emphatic ? style.activeBorder : style.border;
    ctx.stroke();

    ctx.fillStyle = emphatic ? style.activeColor : style.color;
    ctx.textBaseline = "middle";
    ctx.fillText(text, boxX + padX, boxY + boxHeight / 2 + 0.5);
  }

  /** The globe itself and the routes: everything under the markers. */
  /** The planet itself: everything that depends only on the turn and zoom. */
  function drawGround() {
    drawAtmosphere();
    drawSphere();
    if (theme.graticule) drawLines(shared.graticule, theme.graticule);
    if (theme.land) drawLand(theme.land);
    if (theme.borders) drawLines(shared.borders, theme.borders);
    if (theme.coast) drawLines(shared.coast, theme.coast);
    if (theme.equator) drawLines(shared.equator, theme.equator);
  }

  const pulsing = !!theme.marker.pulse && !reduceMotion;

  function frame(now: number) {
    if (dead) return;
    const settled =
      !dragging &&
      Math.abs(target.yaw - rotation.yaw) < 1e-4 &&
      Math.abs(target.pitch - rotation.pitch) < 1e-4 &&
      Math.abs(zoomTarget - zoom) < 1e-3;
    if (settled) {
      rotation.yaw = target.yaw;
      rotation.pitch = target.pitch;
      zoom = zoomTarget;
    } else {
      rotation.yaw += (target.yaw - rotation.yaw) * 0.09;
      rotation.pitch += (target.pitch - rotation.pitch) * 0.09;
      // Zoom eases faster than the turn, so it feels attached to the wheel.
      zoom += (zoomTarget - zoom) * (reduceMotion ? 1 : 0.2);
    }
    radius = baseRadius * zoom;
    cosYaw = Math.cos(rotation.yaw);
    sinYaw = Math.sin(rotation.yaw);
    cosPitch = Math.cos(rotation.pitch);
    sinPitch = Math.sin(rotation.pitch);

    if (settled && layerCtx) {
      const cached = layerCtx;
      const key = `${rotation.yaw} ${rotation.pitch} ${zoom} ${selected} ${hovered}`;
      // Nothing moves and nothing pulses: the canvas already shows this.
      if (key === shownKey && !pulsing) {
        frameId = onScreen ? requestAnimationFrame(frame) : 0;
        return;
      }
      if (key !== layerKey) {
        const turn = `${rotation.yaw} ${rotation.pitch} ${zoom}`;
        if (turn !== groundKey && groundCtx) {
          groundCtx.clearRect(0, 0, width, height);
          ctx = groundCtx;
          drawGround();
          groundKey = turn;
        }
        cached.clearRect(0, 0, width, height);
        cached.drawImage(ground, 0, 0, width, height);
        ctx = cached;
        drawArcs();
        drawMarkers(now, selected);
        ctx = main;
        layerKey = key;
      }
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(layer, 0, 0, width, height);
      drawMarker(selected, now);
      ctx.globalAlpha = 1;
      shownKey = key;
    } else {
      ctx.clearRect(0, 0, width, height);
      drawGround();
      drawArcs();
      drawMarkers(now, -1);
      shownKey = "";
    }
    if (hovered >= 0 && hovered !== selected) drawLabel(hovered, false);
    drawLabel(selected, true);
    // Stop drawing once the globe is scrolled away; the observer restarts it.
    frameId = onScreen ? requestAnimationFrame(frame) : 0;
  }

  function nearestMarker(x: number, y: number) {
    let best = -1;
    let bestDistance = 17 * 17;
    for (let i = 0; i < travelPlaces.length; i += 1) {
      if (projected[i * 3 + 2] <= 0.04) continue;
      const dx = projected[i * 3] - x;
      const dy = projected[i * 3 + 1] - y;
      const distance = dx * dx + dy * dy;
      if (distance < bestDistance) {
        bestDistance = distance;
        best = i;
      }
    }
    return best;
  }

  /**
   * The point on the sphere under a canvas position, in world space, as the
   * globe will stand once it finishes moving (target turn and zoom). Null off
   * the globe.
   */
  function worldAt(x: number, y: number): Vec | null {
    const r = baseRadius * zoomTarget;
    const sx = (x - centerX) / r;
    const sy = (centerY - y) / r;
    const d = sx * sx + sy * sy;
    if (d >= 1) return null;
    const sz = Math.sqrt(1 - d);
    const cy = Math.cos(target.yaw);
    const sY = Math.sin(target.yaw);
    const cp = Math.cos(target.pitch);
    const sp = Math.sin(target.pitch);
    // Undo the pitch, then the yaw (the transpose of project()'s rotation).
    const wy = cp * sy + sp * sz;
    const z1 = -sp * sy + cp * sz;
    return [cy * sx - sY * z1, wy, sY * sx + cy * z1];
  }

  /**
   * Turn the globe so world point `v` lands at canvas position (x, y) at the
   * target zoom: what keeps the spot under the cursor still while zooming.
   */
  function aimAt(v: Vec, x: number, y: number) {
    const r = baseRadius * zoomTarget;
    const rho = Math.hypot(v[0], v[2]);
    const a = Math.max(-rho, Math.min(rho, (x - centerX) / r));
    const b = (centerY - y) / r;
    const phi = Math.atan2(v[2], v[0]);
    const spread = rho > 1e-6 ? Math.acos(a / rho) : 0;
    let best: { yaw: number; pitch: number } | null = null;
    let bestCost = Infinity;
    for (const yaw of [phi + spread, phi - spread]) {
      const z1 = rho * Math.sin(phi - yaw);
      const m = Math.hypot(v[1], z1);
      const bb = Math.max(-m, Math.min(m, b));
      const pitch = Math.atan2(Math.sqrt(Math.max(0, m * m - bb * bb)), bb) - Math.atan2(z1, v[1]);
      const twoPi = Math.PI * 2;
      const dyaw = ((((yaw - target.yaw + Math.PI) % twoPi) + twoPi) % twoPi) - Math.PI;
      const dpitch = ((((pitch - target.pitch + Math.PI) % twoPi) + twoPi) % twoPi) - Math.PI;
      const cost = Math.abs(dyaw) + Math.abs(dpitch);
      if (cost < bestCost) {
        bestCost = cost;
        best = { yaw: target.yaw + dyaw, pitch: target.pitch + dpitch };
      }
    }
    if (!best) return;
    target.yaw = best.yaw;
    target.pitch = Math.max(-1.05, Math.min(1.05, best.pitch));
  }

  /** Zoom by `factor`, keeping whatever is under (x, y) where it is. */
  function zoomAround(factor: number, x: number, y: number) {
    const next = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoomTarget * factor));
    if (next === zoomTarget) return;
    const anchor = worldAt(x, y);
    zoomTarget = next;
    if (anchor) aimAt(anchor, x, y);
    if (!frameId && !dead) frameId = requestAnimationFrame(frame);
  }

  /** Touch points currently down, for the two-finger pinch. */
  const touches = new Map<number, { x: number; y: number }>();
  let pinchDistance = 0;

  function pinchState() {
    const [a, b] = [...touches.values()];
    return { distance: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  }

  function onPointerDown(event: PointerEvent) {
    const rect = canvas.getBoundingClientRect();
    touches.set(event.pointerId, { x: event.clientX - rect.left, y: event.clientY - rect.top });
    if (touches.size === 2) {
      // A second finger turns the drag into a pinch.
      pinchDistance = pinchState().distance;
      moved = true;
    }
    dragging = true;
    if (touches.size === 1) moved = false;
    lastX = event.clientX;
    lastY = event.clientY;
    canvas.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event: PointerEvent) {
    const rect = canvas.getBoundingClientRect();
    if (touches.has(event.pointerId)) {
      touches.set(event.pointerId, { x: event.clientX - rect.left, y: event.clientY - rect.top });
    }
    if (touches.size >= 2) {
      const pinch = pinchState();
      if (pinchDistance > 0) zoomAround(pinch.distance / pinchDistance, pinch.x, pinch.y);
      pinchDistance = pinch.distance;
      return;
    }
    if (!dragging) {
      const hit = nearestMarker(event.clientX - rect.left, event.clientY - rect.top);
      if (hit !== hovered) {
        hovered = hit;
        canvas.style.cursor = hit >= 0 ? "pointer" : "grab";
      }
      return;
    }
    const dx = event.clientX - lastX;
    const dy = event.clientY - lastY;
    if (Math.abs(dx) + Math.abs(dy) > 3) moved = true;
    lastX = event.clientX;
    lastY = event.clientY;
    // Zoomed in, a pixel covers less of the planet, so the drag slows to match.
    const speed = 0.006 / zoomTarget;
    target.yaw += dx * speed;
    target.pitch = Math.max(-1.05, Math.min(1.05, target.pitch + dy * speed));
  }

  function onPointerUp(event: PointerEvent) {
    if (canvas.hasPointerCapture(event.pointerId)) {
      canvas.releasePointerCapture(event.pointerId);
    }
    touches.delete(event.pointerId);
    if (touches.size === 1) {
      // One finger lifted from a pinch: carry on dragging with the other.
      const [rest] = [...touches.values()];
      const rect = canvas.getBoundingClientRect();
      lastX = rest.x + rect.left;
      lastY = rest.y + rect.top;
      return;
    }
    dragging = false;
    if (moved) return;
    const rect = canvas.getBoundingClientRect();
    const hit = nearestMarker(event.clientX - rect.left, event.clientY - rect.top);
    if (hit >= 0) {
      handle.select(hit);
      options.onSelect?.(travelPlaces[hit], hit, true);
    }
  }

  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerUp);
  canvas.addEventListener("wheel", onWheel, { passive: false });
  canvas.style.cursor = "grab";
  canvas.style.touchAction = "none";

  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  let onScreen = true;
  const seen = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    if (onScreen && !frameId && !dead) frameId = requestAnimationFrame(frame);
  });
  seen.observe(canvas);
  resize();
  frameId = requestAnimationFrame(frame);

  /**
   * Like a map: a plain scroll still scrolls the page, and holding Cmd, Ctrl
   * or Shift turns it into zoom. A trackpad pinch arrives as a Ctrl-scroll.
   */
  function onWheel(event: WheelEvent) {
    if (!event.metaKey && !event.ctrlKey && !event.shiftKey) {
      options.onZoomHint?.();
      return;
    }
    event.preventDefault();
    // Shift turns a vertical wheel into a horizontal one on some systems.
    let delta = event.deltaY || event.deltaX;
    if (event.deltaMode === 1) delta *= 16;
    else if (event.deltaMode === 2) delta *= height;
    // Pinches send small, frequent deltas; wheels send big steps. Both scale well here.
    const factor = Math.exp(-Math.max(-60, Math.min(60, delta)) * (event.ctrlKey ? 0.012 : 0.004));
    const rect = canvas.getBoundingClientRect();
    zoomAround(factor, event.clientX - rect.left, event.clientY - rect.top);
  }

  const handle: GlobeHandle = {
    zoomBy(factor) {
      zoomAround(factor, centerX, centerY);
    },
    select(index) {
      selected = index;
      weigh();
      const next = rotationFor(travelPlaces[index].lat, travelPlaces[index].lng);
      const twoPi = Math.PI * 2;
      const delta =
        (((next.yaw - target.yaw + Math.PI) % twoPi) + twoPi) % twoPi - Math.PI;
      target.yaw += delta;
      target.pitch = Math.max(-0.85, Math.min(0.85, next.pitch));
    },
    destroy() {
      dead = true;
      cancelAnimationFrame(frameId);
      observer.disconnect();
      seen.disconnect();
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
      canvas.removeEventListener("wheel", onWheel);
    },
  };

  return handle;
}

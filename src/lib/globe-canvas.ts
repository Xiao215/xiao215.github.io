/**
 * An orthographic globe drawn on a 2D canvas: no 3D library, no WebGL.
 *
 * Everything is a unit sphere that gets rotated, projected and drawn back to
 * front. That buys exact control over something a generic globe gets wrong:
 * arcs fading as they pass behind the planet.
 */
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

export type PointStyle = {
  color: string;
  alpha: number;
  size: number;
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
  stipple?: PointStyle;
  coast?: LineStyle;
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
};

export type GlobeHandle = {
  select: (index: number) => void;
  destroy: () => void;
};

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
  const span = 1.3 / Math.max(0.25, Math.cos((lat * Math.PI) / 180));
  const dots: Point[] = geometry.stipple;
  let land = false;
  for (const dot of dots) {
    if (Math.abs(dot[1] - lat) < 1.3 && Math.abs(dot[0] - lng) < span) {
      land = true;
      break;
    }
  }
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

const shared = {
  stipple: packPoints(geometry.stipple),
  coast: packLines(geometry.coast),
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
    return { select: () => {}, destroy: () => {} };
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
  const theme = options.theme;
  const reduceMotion =
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  let width = 0;
  let height = 0;
  let radius = 0;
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
    layerKey = shownKey = "";
    radius = (Math.min(width, height) / 2) * (options.fill ?? 0.9);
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
   * The grid is even on the sphere, so in screen space it crowds toward the limb.
   * Scaling each dot with the globe's size and with how square-on its patch of
   * surface is keeps the ink per square pixel even.
   */
  function drawPoints(source: Float32Array, style: PointStyle) {
    const zoom = Math.max(0.7, radius / 240);
    ctx.fillStyle = style.color;
    for (let i = 0; i < source.length; i += 3) {
      project(i, source);
      if (pz <= 0.04) continue;
      ctx.globalAlpha = style.alpha * (0.3 + 0.7 * pz);
      const size = style.size * zoom * Math.sqrt(pz);
      ctx.fillRect(px - size / 2, py - size / 2, size, size);
    }
    ctx.globalAlpha = 1;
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
  function drawBase() {
    drawAtmosphere();
    drawSphere();
    if (theme.graticule) drawLines(shared.graticule, theme.graticule);
    if (theme.stipple) drawPoints(shared.stipple, theme.stipple);
    if (theme.coast) drawLines(shared.coast, theme.coast);
    if (theme.equator) drawLines(shared.equator, theme.equator);
    drawArcs();
  }

  const pulsing = !!theme.marker.pulse && !reduceMotion;

  function frame(now: number) {
    if (dead) return;
    const settled =
      !dragging &&
      Math.abs(target.yaw - rotation.yaw) < 1e-4 &&
      Math.abs(target.pitch - rotation.pitch) < 1e-4;
    if (settled) {
      rotation.yaw = target.yaw;
      rotation.pitch = target.pitch;
    } else {
      rotation.yaw += (target.yaw - rotation.yaw) * 0.09;
      rotation.pitch += (target.pitch - rotation.pitch) * 0.09;
    }
    cosYaw = Math.cos(rotation.yaw);
    sinYaw = Math.sin(rotation.yaw);
    cosPitch = Math.cos(rotation.pitch);
    sinPitch = Math.sin(rotation.pitch);

    if (settled && layerCtx) {
      const cached = layerCtx;
      const key = `${rotation.yaw} ${rotation.pitch} ${selected} ${hovered}`;
      // Nothing moves and nothing pulses: the canvas already shows this.
      if (key === shownKey && !pulsing) {
        frameId = onScreen ? requestAnimationFrame(frame) : 0;
        return;
      }
      if (key !== layerKey) {
        cached.clearRect(0, 0, width, height);
        ctx = cached;
        drawBase();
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
      drawBase();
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

  function onPointerDown(event: PointerEvent) {
    dragging = true;
    moved = false;
    lastX = event.clientX;
    lastY = event.clientY;
    canvas.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event: PointerEvent) {
    const rect = canvas.getBoundingClientRect();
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
    target.yaw += dx * 0.006;
    target.pitch = Math.max(-1.05, Math.min(1.05, target.pitch + dy * 0.006));
  }

  function onPointerUp(event: PointerEvent) {
    if (canvas.hasPointerCapture(event.pointerId)) {
      canvas.releasePointerCapture(event.pointerId);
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

  const handle: GlobeHandle = {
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
    },
  };

  return handle;
}

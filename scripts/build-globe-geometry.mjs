/**
 * Builds src/lib/globe-geometry.json from world-atlas.
 *
 * Run with `npm run globe-geometry`. The output is committed, so the browser
 * never parses topojson: it only reads plain arrays of coordinates.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { geoArea } from "d3-geo";
import { feature, merge, mesh } from "topojson-client";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const topology = JSON.parse(
  fs.readFileSync(
    path.join(root, "node_modules/world-atlas/countries-110m.json"),
    "utf8",
  ),
);

/** 0.1 degrees is about 11 km: finer than one pixel at any globe size we draw. */
const round = (n) => Math.round(n * 10) / 10;

/** Round a line's points and drop the repeats rounding leaves behind. */
function tidy(line) {
  const out = [];
  for (const [lng, lat] of line) {
    const point = [round(lng), round(lat)];
    const last = out[out.length - 1];
    if (!last || last[0] !== point[0] || last[1] !== point[1]) out.push(point);
  }
  return out;
}

const simplify = (lines) => lines.map(tidy).filter((line) => line.length > 1);

/** Lines shared by two different countries: the land borders, not the coast. */
const borders = simplify(
  mesh(topology, topology.objects.countries, (a, b) => a !== b).coordinates,
);

/**
 * Land and countries as lists of polygons (rings of [lng, lat]). The land
 * fills the globe and doubles as its coastline; the countries only say which
 * ones the travel cities sit in, so they are tinted.
 *
 * d3 reads ring direction on the sphere: a ring that winds the wrong way means
 * "everything except this", and one small island would flood the whole globe.
 * Rounding can flip or flatten a tiny ring, so drop rings too small to draw and
 * turn any polygon whose area comes out over half the planet back around.
 */
function polygonsOf(geometry) {
  const polygons =
    geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
  const out = [];
  for (const rings of polygons) {
    const kept = rings.map(tidy).filter((ring) => ring.length >= 4);
    if (!kept.length) continue;
    if (geoArea({ type: "Polygon", coordinates: kept }) > 2 * Math.PI) {
      kept.forEach((ring) => ring.reverse());
    }
    out.push(kept);
  }
  return out;
}

const land = polygonsOf(
  merge(topology, topology.objects.land.geometries ?? [topology.objects.land]),
);

const countries = feature(topology, topology.objects.countries)
  .features.filter((country) => country.geometry)
  .map((country) => polygonsOf(country.geometry))
  .filter((polygons) => polygons.length);

const output = { land, borders, countries };
const file = path.join(root, "src/lib/globe-geometry.json");
fs.writeFileSync(file, JSON.stringify(output));

console.log(
  `globe-geometry.json · ${land.length} land polygons · ${borders.length} borders · ` +
    `${countries.length} countries · ${(fs.statSync(file).size / 1024).toFixed(0)}KB`,
);

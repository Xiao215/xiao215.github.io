"use client";

import { useMemo, useState } from "react";
import { travelPlaces } from "@/lib/travel-data";
import { RegionEmblem } from "@/components/teyvat-art";

// Countries in each continent, to turn "countries seen" into the game's
// exploration percentage.
const COUNTRY_TOTALS: Record<string, number> = { Asia: 48, Europe: 44, "North America": 23 };

const regions = Object.keys(COUNTRY_TOTALS).map((name) => {
  const places = travelPlaces.filter((place) => place.continent === name);
  const countries = [...new Set(places.map((place) => place.country))]
    .map((country) => ({
      name: country,
      cities: places.filter((place) => place.country === country).length,
    }))
    .sort((a, b) => b.cities - a.cities || a.name.localeCompare(b.name));
  return {
    name,
    cities: places.length,
    countries,
    pct: Math.round((countries.length / COUNTRY_TOTALS[name]) * 100),
  };
});

export function TravelExploration() {
  const [active, setActive] = useState(regions[0].name);
  const here = useMemo(() => regions.find((region) => region.name === active) ?? regions[0], [active]);
  const most = here.countries[0]?.cities ?? 1;

  return (
    <div className="explore">
      <div className="explore__tabs" role="tablist" aria-label="Region">
        <p className="font-mono text-xs uppercase text-accent-strong">Exploration</p>
        {regions.map((region) => (
          <button
            key={region.name}
            type="button"
            role="tab"
            aria-selected={region.name === active}
            onClick={() => setActive(region.name)}
          >
            <RegionEmblem
              region={region.name}
              share={region.pct / 100}
              lit={region.name === active}
              className="explore__emblem"
            />
            <span>
              {region.name}
              <small>{region.pct}%</small>
            </span>
          </button>
        ))}
      </div>

      <div className="explore__panel" role="tabpanel">
        <div className="explore__head">
          <RegionEmblem region={here.name} share={here.pct / 100} lit className="explore__big" />
          <div>
            <p className="explore__label">Exploration progress</p>
            <p className="explore__pct">
              {here.pct}
              <small>%</small>
            </p>
            <p className="explore__sub">
              {here.countries.length} of {COUNTRY_TOTALS[here.name]} countries · {here.cities} cities
            </p>
          </div>
        </div>
        <ul key={here.name} className="explore__list">
          {here.countries.map((country, index) => (
            <li key={country.name} style={{ animationDelay: `${index * 35}ms` }}>
              <span>{country.name}</span>
              <span className="explore__bar" aria-hidden="true">
                <i style={{ width: `${(country.cities / most) * 100}%` }} />
              </span>
              <b>
                {country.cities}
                <span className="sr-only"> {country.cities === 1 ? "city" : "cities"}</span>
              </b>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

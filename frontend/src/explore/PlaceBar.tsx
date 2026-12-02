/**
 * The place bar, flush under the site header on the map page: which region and area the
 * map is exploring, and the weather there.
 *
 *   [Adirondack Park ▾]  Whole region · High Peaks · Giant Mountain · …   38°F Clear · …
 *
 * The region is a native select (a phone opens its own picker). The areas are a row of
 * chips that scrolls sideways; on a phone they collapse into a second select, so the bar
 * stays one line. The current chip follows the map (places.ts), so panning into another
 * wilderness lights its chip without anyone choosing it; choosing one flies there.
 *
 * The region select has two groups (TM05-199): "Available now", the regions with data, and
 * "Coming soon", the roadmap ones from regions.yml `status: planned`. A coming-soon entry is
 * a disabled native option, so neither a click, the arrow keys nor a screen reader can
 * choose it (and it is announced as unavailable). The select's one handler goes through
 * useExplore's select(), which resolves only selectable regions, so a planned id that
 * reached it anyway would still go nowhere.
 */

import type { Explore } from "./useExplore";
import { placeLabel, weatherPoint } from "./places";
import WeatherStrip from "../conditions/WeatherStrip";
import { Chevron } from "../conditions/WeatherIcon";
import "./explore.css";

const WHOLE = "";

export default function PlaceBar({ explore }: { explore: Explore }) {
  const { regions, groups, place, select, status } = explore;
  const region = place?.region ?? regions[0] ?? null;
  const areaId = place?.area?.id ?? WHOLE;

  const pointNote = place
    ? place.area
      ? `a point inside ${place.area.unit}`
      : `the middle of ${place.region.label}`
    : null;

  return (
    <div className="place-bar">
      <nav className="place-nav" aria-label="Explore a region">
        <label className="place-select place-region">
          <span className="sr-only">Region</span>
          <select
            value={region?.id ?? ""}
            disabled={regions.length === 0}
            onChange={(event) => select(event.target.value, null)}
          >
            {regions.length === 0 && <option value="">{status === "loading" ? "Loading regions…" : "No regions"}</option>}
            {groups.map((group) => (
              <optgroup key={group.id} label={group.label}>
                {group.regions.map((option) =>
                  group.selectable ? (
                    <option key={option.id} value={option.id}>
                      {option.label}
                    </option>
                  ) : (
                    <option key={option.id} value={option.id} disabled aria-disabled="true" className="place-option-soon">
                      {option.label} · {group.label}
                    </option>
                  ),
                )}
              </optgroup>
            ))}
          </select>
          <Chevron open={false} />
        </label>

        {region && region.areas.length > 0 && (
          <>
            <div className="place-areas" role="group" aria-label={`Areas in ${region.label}`}>
              <button
                type="button"
                className="place-chip"
                aria-pressed={areaId === WHOLE}
                onClick={() => select(region.id, null)}
              >
                Whole region
              </button>
              {region.areas.map((area) => (
                <button
                  key={area.id}
                  type="button"
                  className="place-chip"
                  aria-pressed={area.id === areaId}
                  title={area.unit}
                  onClick={() => select(region.id, area.id)}
                >
                  {area.label}
                </button>
              ))}
            </div>

            <label className="place-select place-area">
              <span className="sr-only">Area in {region.label}</span>
              <select value={areaId} onChange={(event) => select(region.id, event.target.value || null)}>
                <option value={WHOLE}>Whole region</option>
                {region.areas.map((area) => (
                  <option key={area.id} value={area.id}>
                    {area.label}
                  </option>
                ))}
              </select>
              <Chevron open={false} />
            </label>
          </>
        )}
      </nav>

      <WeatherStrip
        point={place ? weatherPoint(place) : null}
        placeLabel={place ? placeLabel(place) : null}
        pointNote={pointNote}
      />
    </div>
  );
}

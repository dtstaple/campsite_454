import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  AVAILABLE_HEADING,
  COMING_SOON,
  choosePlace,
  pickerGroups,
  placeAt,
  selectableRegions,
} from "../src/explore/places.ts";
import type { Region } from "../src/trails/api.ts";

// TM05-199: the roadmap regions are listed in the map's region picker, disabled, under
// "Coming soon", and no path lets one move the map.

function region(id: string, bbox: Region["bbox"], extra: Partial<Region> = {}): Region {
  const [west, south, east, north] = bbox;
  return {
    id,
    label: id,
    status: "live",
    bbox,
    states: [],
    trails: 10,
    center: [(west + east) / 2, (south + north) / 2],
    loaded: true,
    areas: [],
    ...extra,
  };
}

const HIGH_PEAKS = {
  id: "high-peaks",
  label: "High Peaks",
  unit: "High Peaks Wilderness",
  bbox: [-74.4, 43.95, -73.66, 44.29] as Region["bbox"],
  center: [-74.0, 44.1] as [number, number],
  outline: { type: "Polygon" as const, coordinates: [[[-74.4, 43.95], [-73.66, 43.95], [-73.66, 44.29], [-74.4, 43.95]]] },
};
const ADIRONDACKS = region("adirondacks", [-75.4, 43.0, -73.3, 44.9], { areas: [HIGH_PEAKS] });
const WHITES = region("white-mountains-nh", [-72.0, 43.85, -70.95, 44.55]);
const MAINE = region("maine", [-71.1, 42.97, -66.85, 47.46], { loaded: false, trails: 4 });
const PLANNED = { status: "planned" as const, loaded: false, trails: 0 };
const ROCKIES = region("colorado-rockies", [-108.0, 37.5, -105.8, 39.7], PLANNED);
const WIND_RIVER = region("wind-river-wy", [-110.2, 42.5, -109.2, 43.5], PLANNED);
const CHUGACH = region("chugach-ak", [-150.0, 60.5, -148.5, 61.5], PLANNED);
const HIGHLANDS = region("scottish-highlands", [-6.3, 56.4, -3.0, 58.6], PLANNED);
const ROADMAP = [ROCKIES, WIND_RIVER, CHUGACH, HIGHLANDS];
const ALL = [ADIRONDACKS, WHITES, MAINE, ...ROADMAP];

test("planned regions render in the coming-soon group, after the regions with data", () => {
  const groups = pickerGroups(ALL);
  assert.deepEqual(
    groups.map((g) => [g.label, g.selectable, g.regions.map((r) => r.id)]),
    [
      [AVAILABLE_HEADING, true, ["adirondacks", "white-mountains-nh"]],
      [COMING_SOON, false, ["colorado-rockies", "wind-river-wy", "chugach-ak", "scottish-highlands"]],
    ],
  );
});

test("a planned region is never in the selectable group, even if it were marked loaded", () => {
  const loadedByMistake = { ...ROCKIES, loaded: true, trails: 50 };
  assert.deepEqual(selectableRegions([ADIRONDACKS, loadedByMistake]).map((r) => r.id), ["adirondacks"]);
  const [available, soon] = pickerGroups([ADIRONDACKS, loadedByMistake]);
  assert.deepEqual(available.regions.map((r) => r.id), ["adirondacks"]);
  assert.deepEqual(soon.regions.map((r) => r.id), ["colorado-rockies"]);
});

test("with no roadmap regions the picker is a single group, as before", () => {
  assert.deepEqual(pickerGroups([ADIRONDACKS, WHITES, MAINE]).map((g) => g.label), [AVAILABLE_HEADING]);
});

test("no planned region reaches the region-change handler", () => {
  for (const planned of [...ROADMAP, { ...ROCKIES, loaded: true }]) {
    assert.equal(choosePlace(ALL, planned.id, null), null, planned.id);
    assert.equal(choosePlace(ALL, planned.id, "high-peaks"), null, planned.id);
  }
  // Nor does a configured region with no data, or an id that is not a region at all.
  assert.equal(choosePlace(ALL, "maine", null), null);
  assert.equal(choosePlace(ALL, "nowhere", null), null);
});

test("a live region still selects, whole or by area", () => {
  assert.deepEqual(choosePlace(ALL, "white-mountains-nh", null), { region: WHITES, area: null });
  assert.deepEqual(choosePlace(ALL, "adirondacks", "high-peaks"), { region: ADIRONDACKS, area: HIGH_PEAKS });
});

test("panning over a planned region's box never makes it the place", () => {
  assert.equal(placeAt(ROADMAP, ROCKIES.center, 8, null), null);
  const before = { region: ADIRONDACKS, area: null };
  assert.equal(placeAt(ALL, ROCKIES.center, 8, before)?.region.id, "adirondacks");
});

// The rendering and the config files, read as source (src/regions.ts imports "./api" with
// no extension, which node's test runner cannot resolve; see regions.test.ts).
const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const PLACE_BAR = read("../src/explore/PlaceBar.tsx");
const REGIONS_TS = read("../src/regions.ts");
const REGIONS_YML = read("../../backend/pipeline/regions.yml");

test("the picker renders a non-selectable group's entries as disabled, aria-disabled options", () => {
  const branch = PLACE_BAR.split("group.selectable ?")[1]?.split(") : (")[1]?.split(")")[0] ?? "";
  assert.match(branch, /<option[^>]*\sdisabled\s/);
  assert.match(branch, /aria-disabled="true"/);
  assert.doesNotMatch(branch, /on[A-Z]\w*=/, "no handler on a coming-soon option");
  assert.match(branch, /\{group\.label\}/, "each entry carries the Coming soon tag");
});

test("the picker's styles use theme tokens only", () => {
  const css = read("../src/explore/explore.css");
  const block = css.slice(css.indexOf("TM05-199"), css.indexOf("}", css.lastIndexOf("place-option-soon")));
  assert.doesNotMatch(block, /#[0-9a-f]{3,8}\b|rgba?\(/i);
});

function ymlPlanned(): Map<string, number[]> {
  const out = new Map<string, number[]>();
  for (const block of REGIONS_YML.split(/\n(?= {2}[a-z0-9-]+:\n)/).slice(1)) {
    const id = block.match(/^ {2}([a-z0-9-]+):/)![1];
    const body = block.split(/\n {2}\S/)[0]; // stop at the next top-level line or comment
    if (/\n {4}status: planned\n/.test(body)) {
      out.set(id, body.match(/bbox: \[([^\]]+)\]/)![1].split(",").map(Number));
    }
  }
  return out;
}

test("the fallback list's planned regions are regions.yml's, with the same boxes", () => {
  const fallback = new Map(
    [...REGIONS_TS.matchAll(/\{ id: "([^"]+)", label: "[^"]+", bbox: \[([^\]]+)\], status: "planned" \}/g)].map(
      ([, id, bbox]) => [id, bbox.split(",").map(Number)],
    ),
  );
  assert.deepEqual([...fallback.keys()], ["colorado-rockies", "wind-river-wy", "chugach-ak", "scottish-highlands"]);
  assert.deepEqual(fallback, ymlPlanned());
});

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  AREA_MIN_ZOOM,
  areaAt,
  inOutline,
  placeAt,
  placeKey,
  placeLabel,
  selectableRegions,
  weatherPoint,
  type Place,
} from "../src/explore/places.ts";
import { parseCamera } from "../src/explore/lastCamera.ts";
import type { ExploreArea, Region } from "../src/trails/api.ts";

function square(id: string, west: number, south: number, east: number, north: number): ExploreArea {
  return {
    id,
    label: id,
    unit: `${id} Wilderness`,
    bbox: [west, south, east, north],
    center: [(west + east) / 2, (south + north) / 2],
    outline: {
      type: "Polygon",
      coordinates: [[[west, south], [east, south], [east, north], [west, north], [west, south]]],
    },
  };
}

const HIGH_PEAKS = square("high-peaks", -74.4, 43.95, -73.66, 44.29);
const GIANT = square("giant", -73.78, 44.1, -73.61, 44.21);
const ADIRONDACKS: Region = {
  id: "adirondacks",
  label: "Adirondack Park",
  bbox: [-75.4, 43.0, -73.3, 44.9],
  states: ["NY"],
  trails: 270,
  center: [-74.35, 43.95],
  loaded: true,
  areas: [HIGH_PEAKS, GIANT],
};
const WHITES: Region = {
  ...ADIRONDACKS,
  id: "white-mountains-nh",
  label: "White Mountains",
  bbox: [-72.0, 43.85, -70.95, 44.55],
  center: [-71.475, 44.2],
  areas: [],
};
const MAINE: Region = { ...WHITES, id: "maine", label: "Maine", bbox: [-71.1, 42.97, -66.85, 47.46], loaded: false };
const REGIONS = [ADIRONDACKS, WHITES, MAINE];
const LOCAL = AREA_MIN_ZOOM + 2;

test("the selector offers only regions an ingest has loaded", () => {
  assert.deepEqual(selectableRegions(REGIONS).map((r) => r.id), ["adirondacks", "white-mountains-nh"]);
});

test("a region-wide view is the region; closer in, the area under the centre", () => {
  assert.equal(placeKey(placeAt(REGIONS, [-74.0, 44.1], AREA_MIN_ZOOM - 1, null)), "adirondacks");
  assert.equal(placeKey(placeAt(REGIONS, [-74.0, 44.1], LOCAL, null)), "adirondacks/high-peaks");
  assert.equal(placeKey(placeAt(REGIONS, [-71.3, 44.2], LOCAL, null)), "white-mountains-nh");
  // Outside every area: the region alone.
  assert.equal(placeKey(placeAt(REGIONS, [-75.0, 43.3], LOCAL, null)), "adirondacks");
});

test("overlapping units resolve to the smaller one", () => {
  // Giant Mountain's box sits inside High Peaks' box here.
  assert.equal(areaAt(ADIRONDACKS, [-73.7, 44.15])?.id, "giant");
});

test("a nudge past an area's edge keeps the place; leaving it clearly changes it", () => {
  const inHighPeaks = placeAt(REGIONS, [-74.0, 44.1], LOCAL, null);
  // Just west of the box, within the hysteresis margin: still High Peaks.
  assert.equal(placeKey(placeAt(REGIONS, [-74.45, 44.1], LOCAL, inHighPeaks)), "adirondacks/high-peaks");
  // Well clear of it: the region alone.
  assert.equal(placeKey(placeAt(REGIONS, [-74.9, 44.1], LOCAL, inHighPeaks)), "adirondacks");
});

test("panning out of every region keeps the last one, so the forecast still has a place", () => {
  const last = placeAt(REGIONS, [-74.0, 44.1], LOCAL, null);
  assert.equal(placeAt(REGIONS, [-80, 40], LOCAL, last)?.region.id, "adirondacks");
  assert.equal(placeAt(REGIONS, [-80, 40], LOCAL, null), null);
  // Maine is configured but not loaded: never a place.
  assert.equal(placeAt(REGIONS, [-69, 45.5], LOCAL, null), null);
});

test("the forecast point is inside the area, else the region's centre", () => {
  const area: Place = { region: ADIRONDACKS, area: HIGH_PEAKS };
  assert.deepEqual(weatherPoint(area), { lon: HIGH_PEAKS.center[0], lat: HIGH_PEAKS.center[1] });
  assert.deepEqual(weatherPoint({ region: ADIRONDACKS, area: null }), { lon: -74.35, lat: 43.95 });
  assert.equal(placeLabel(area), "Adirondack Park · high-peaks");
});

test("point-in-outline respects holes and multipolygons", () => {
  const ring = [[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]];
  const hole = [[4, 4], [6, 4], [6, 6], [4, 6], [4, 4]];
  assert.equal(inOutline([2, 2], { type: "Polygon", coordinates: [ring, hole] }), true);
  assert.equal(inOutline([5, 5], { type: "Polygon", coordinates: [ring, hole] }), false);
  const far = [[20, 20], [30, 20], [30, 30], [20, 30], [20, 20]];
  assert.equal(inOutline([25, 25], { type: "MultiPolygon", coordinates: [[ring], [far]] }), true);
});

test("a remembered camera is used only when it is a sane one", () => {
  assert.deepEqual(parseCamera('{"center":[-73.95,44.15],"zoom":12}'), { center: [-73.95, 44.15], zoom: 12 });
  assert.equal(parseCamera(null), null);
  assert.equal(parseCamera("not json"), null);
  assert.equal(parseCamera('{"center":[-73.95],"zoom":12}'), null);
  assert.equal(parseCamera('{"center":[-200,44],"zoom":12}'), null);
  assert.equal(parseCamera('{"center":[-73.95,44.15],"zoom":2}'), null);
});

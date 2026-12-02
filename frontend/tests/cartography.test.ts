import { test } from "node:test";
import assert from "node:assert/strict";
import {
  trailOpacity,
  trailTier,
  trailWidth,
  ZOOM,
  type MapScale,
} from "../src/map/cartography.ts";
import { stackedOverlayFactor } from "../src/terrain/zones.ts";
import { MAJOR_PEAK_MIN_M } from "../src/map/landmarks.ts";

const SCALE: MapScale = {
  trailsWidthRegional: 1,
  trailsWidth: 2,
  trailsWidthLocal: 3,
  trailsOpacityRegional: 0.8,
  trailsOpacity: 1,
  trailsSecondaryWidth: 0.5,
  trailsSecondaryOpacity: 0.5,
  trailsMinorWidth: 0.25,
  trailsMinorOpacity: 0.25,
  waterLineWidthRegional: 0.5,
  waterLineWidth: 1,
  waterLineOpacityRegional: 0.4,
  waterLineOpacity: 1,
  waterFillOpacity: 0.4,
  wetlandFillOpacity: 0.2,
  publicLandFillOpacityRegional: 0.05,
  publicLandFillOpacity: 0.1,
  publicLandLineOpacityRegional: 0.3,
  publicLandLineOpacity: 0.5,
  publicLandLineWidth: 1,
};

test("trail tiers come from OSM's own name and highway tags", () => {
  assert.equal(trailTier({ name: "Van Hoevenberg Trail", trail_type: "path" }), "major");
  assert.equal(trailTier({ name: "Northville-Placid Trail", trail_type: "footway" }), "major");
  assert.equal(trailTier({ name: "Calkins Brook Truck Trail", trail_type: "track" }), "secondary");
  assert.equal(trailTier({ name: "", trail_type: "path" }), "secondary");
  assert.equal(trailTier({ name: "", trail_type: "track" }), "minor");
  assert.equal(trailTier({ name: "", trail_type: "footway" }), "minor");
  assert.equal(trailTier(null), "minor");
});

test("trail width grows with zoom, and each tier is a fraction of a named trail's", () => {
  const width = trailWidth(SCALE) as unknown[];
  assert.equal(width[0], "interpolate");
  const stops = width.slice(3);
  assert.deepEqual([stops[0], stops[2], stops[4]], [ZOOM.regional, ZOOM.local, ZOOM.detail]);
  // ["match", tier, "major", m, "secondary", s, minor]
  const regional = stops[1] as unknown[];
  assert.deepEqual([regional[3], regional[5], regional[6]], [1, 0.5, 0.25]);
  // The satellite casing adds its margin to every tier.
  const cased = (trailWidth(SCALE, 2) as unknown[]).slice(3)[1] as unknown[];
  assert.deepEqual([cased[3], cased[5], cased[6]], [3, 2.5, 2.25]);
});

test("minor trails are faint at a regional zoom and firm up close in", () => {
  const stops = (trailOpacity(SCALE) as unknown[]).slice(3);
  const at = (index: number) => stops[index] as unknown[];
  assert.equal(at(1)[6], 0.8 * 0.25);
  assert.equal(at(3)[6], 0.25);
  assert.ok((at(5)[6] as number) > (at(3)[6] as number));
  assert.ok((at(1)[3] as number) > (at(1)[5] as number));
});

test("analysis overlays dim together only when more than one is on", () => {
  assert.equal(stackedOverlayFactor(0, 0.6), 1);
  assert.equal(stackedOverlayFactor(1, 0.6), 1);
  assert.equal(stackedOverlayFactor(3, 0.6), 0.6);
});

test("the regional peak filter is the 4,000-footers", () => {
  assert.equal(Math.round(MAJOR_PEAK_MIN_M * 3.28084), 4000);
});

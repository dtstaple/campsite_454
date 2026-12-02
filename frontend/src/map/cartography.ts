/**
 * The map's cartographic hierarchy: what each data layer looks like at each zoom.
 *
 * At a regional zoom the Adirondacks hold ~25,000 trail segments and ~75,000 water
 * features. Drawn at one weight they cover the screen, so weight follows importance and
 * zoom instead. Three zoom bands:
 *
 *   regional  z9–11   the named hiking network, lakes, perennial streams, faint land
 *   area      z11–13  connecting paths and named tracks join, thinner and fainter
 *   local     z13+    everything, with the minor network drawn dashed
 *
 * Trail importance is read from the data, never invented. A segment is:
 *
 *   major      named, and a path, footway or bridleway (a named hiking trail)
 *   secondary  a named track (truck trails, old roads used as trails) or an unnamed path
 *   minor      an unnamed track or footway (logging roads, sidewalks, spurs)
 *
 * `trail_type` is OSM's highway=* value and `name` its name tag, both already in the
 * tiles. The tile server (backend/api/tiles.py) leaves the minor tier out below z12 and
 * the secondary tier below z11, so these expressions only have to style what arrives.
 *
 * Pure: every number comes in through `MapScale` (theme.ts reads it from theme.css), so
 * node --test can check the expressions without a browser.
 */

import type { ExpressionSpecification } from "maplibre-gl";

/** The zooms the three bands start at. */
export const ZOOM = { regional: 9, area: 11, local: 13, detail: 15 } as const;

export type TrailTier = "major" | "secondary" | "minor";

/** Everything the expressions below need from theme.css (see mapScale() in theme.ts). */
export interface MapScale {
  trailsWidthRegional: number;
  trailsWidth: number;
  trailsWidthLocal: number;
  trailsOpacityRegional: number;
  trailsOpacity: number;
  /** Secondary and minor trails, as a fraction of a major trail's width and opacity. */
  trailsSecondaryWidth: number;
  trailsSecondaryOpacity: number;
  trailsMinorWidth: number;
  trailsMinorOpacity: number;
  waterLineWidthRegional: number;
  waterLineWidth: number;
  waterLineOpacityRegional: number;
  waterLineOpacity: number;
  waterFillOpacity: number;
  wetlandFillOpacity: number;
  publicLandFillOpacityRegional: number;
  publicLandFillOpacity: number;
  publicLandLineOpacityRegional: number;
  publicLandLineOpacity: number;
  publicLandLineWidth: number;
}

const NAMED: ExpressionSpecification = ["!=", ["coalesce", ["get", "name"], ""], ""];
const TYPE: ExpressionSpecification = ["coalesce", ["get", "trail_type"], ""];

/** The tier of a trail feature, as an expression: "major", "secondary" or "minor". */
export const TRAIL_TIER: ExpressionSpecification = [
  "case",
  ["all", NAMED, ["!=", TYPE, "track"]],
  "major",
  ["any", NAMED, ["in", TYPE, ["literal", ["path", "bridleway"]]]],
  "secondary",
  "minor",
];

/** The same rule in TypeScript, for tests and for anything reading feature properties. */
export function trailTier(properties: { name?: unknown; trail_type?: unknown } | null | undefined): TrailTier {
  const named = typeof properties?.name === "string" && properties.name !== "";
  const type = typeof properties?.trail_type === "string" ? properties.trail_type : "";
  if (named && type !== "track") return "major";
  if (named || type === "path" || type === "bridleway") return "secondary";
  return "minor";
}

/** Filters for the two trail draw layers: solid (major, secondary) and dashed (minor). */
export const TRAILS_SOLID_FILTER: ExpressionSpecification = ["!=", TRAIL_TIER, "minor"];
export const TRAILS_MINOR_FILTER: ExpressionSpecification = ["==", TRAIL_TIER, "minor"];

function byTier(major: number, secondary: number, minor: number): ExpressionSpecification {
  return ["match", TRAIL_TIER, "major", major, "secondary", secondary, minor];
}

/** Trail line width by zoom and tier, plus `extra` px (the satellite casing's margin). */
export function trailWidth(scale: MapScale, extra = 0): ExpressionSpecification {
  const at = (major: number) =>
    byTier(
      major + extra,
      major * scale.trailsSecondaryWidth + extra,
      major * scale.trailsMinorWidth + extra,
    );
  return [
    "interpolate",
    ["linear"],
    ["zoom"],
    ZOOM.regional,
    at(scale.trailsWidthRegional),
    ZOOM.local,
    at(scale.trailsWidth),
    ZOOM.detail,
    at(scale.trailsWidthLocal),
  ];
}

/** Trail opacity by zoom and tier: the minor network fades in as the map closes in. */
export function trailOpacity(scale: MapScale): ExpressionSpecification {
  const regional = scale.trailsOpacityRegional;
  const full = scale.trailsOpacity;
  return [
    "interpolate",
    ["linear"],
    ["zoom"],
    ZOOM.regional,
    byTier(regional, regional * scale.trailsSecondaryOpacity, regional * scale.trailsMinorOpacity),
    ZOOM.local,
    byTier(full, full * scale.trailsSecondaryOpacity, full * scale.trailsMinorOpacity),
    ZOOM.detail,
    byTier(full, Math.min(1, full * (scale.trailsSecondaryOpacity + 0.2)), full * (scale.trailsMinorOpacity + 0.2)),
  ];
}

/** Stream and river lines: hairline and faint at a regional zoom, full from local. */
export function waterLineWidth(scale: MapScale, extra = 0): ExpressionSpecification {
  return [
    "interpolate",
    ["linear"],
    ["zoom"],
    ZOOM.regional,
    scale.waterLineWidthRegional + extra,
    ZOOM.local,
    scale.waterLineWidth + extra,
    ZOOM.detail,
    scale.waterLineWidth * 1.5 + extra,
  ];
}

export function waterLineOpacity(scale: MapScale): ExpressionSpecification {
  return [
    "interpolate",
    ["linear"],
    ["zoom"],
    ZOOM.regional,
    scale.waterLineOpacityRegional,
    ZOOM.local,
    scale.waterLineOpacity,
  ];
}

/** Lakes stay solid enough to navigate by; wetlands are a tint, not open water. */
export function waterFillOpacity(scale: MapScale): ExpressionSpecification {
  return ["match", ["get", "feature_type"], "wetland", scale.wetlandFillOpacity, scale.waterFillOpacity];
}

/** Intermittent streams (`perennial` false, sent from z12) are drawn dashed. */
export const INTERMITTENT: ExpressionSpecification = ["==", ["get", "perennial"], false];

/** Public land: a whisper of tint over the whole region, firmer as the map closes in. */
export function publicLandFillOpacity(scale: MapScale): ExpressionSpecification {
  return [
    "interpolate",
    ["linear"],
    ["zoom"],
    ZOOM.regional,
    scale.publicLandFillOpacityRegional,
    ZOOM.local,
    scale.publicLandFillOpacity,
  ];
}

export function publicLandLineOpacity(scale: MapScale): ExpressionSpecification {
  return [
    "interpolate",
    ["linear"],
    ["zoom"],
    ZOOM.regional,
    scale.publicLandLineOpacityRegional,
    ZOOM.local,
    scale.publicLandLineOpacity,
  ];
}

export function publicLandLineWidth(scale: MapScale): ExpressionSpecification {
  return [
    "interpolate",
    ["linear"],
    ["zoom"],
    ZOOM.regional,
    scale.publicLandLineWidth * 0.6,
    ZOOM.local,
    scale.publicLandLineWidth,
  ];
}

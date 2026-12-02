/**
 * Bridge between the CSS custom properties in theme.css and the places that need a
 * real value in JavaScript -- chiefly MapLibre paint properties, which cannot take a
 * `var(--x)`.
 *
 * Reading them back out of the stylesheet keeps theme.css the single source of truth.
 * Change a colour there and both the chrome and the map follow.
 */

import type { ScoreColors } from "./score/grade";
import type { MapScale } from "./map/cartography";

/** One custom property's computed value, trimmed. */
export function token(name: string): string {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name);
  return value.trim();
}

/**
 * Map layer colours, read once when the map is built.
 *
 * Falls back to the literal v1 values if the stylesheet has not applied yet, so a
 * timing quirk degrades to the right colours rather than to empty strings, which
 * MapLibre would reject.
 */
export function mapColors() {
  return {
    water: token("--map-water") || "#4fc3f7",
    trails: token("--map-trails") || "#f4a261",
    campsites: token("--map-campsites") || "#ff5a68",
    /* Stays light on purpose. Against a #333 basemap an off-white ring reads at
     * 10.25:1 and lifts the marker clear of the terrain; a dark ring manages only
     * 1.47:1 and the marker's edge dissolves into the basemap. */
    campsiteStroke: token("--text-primary") || "#ede7d9",
    publicLand: token("--map-public-land") || "#2d6a4f",
  };
}

/**
 * The score grade colours (TM05-48), for the campsite markers' paint. Same fallback rule
 * as mapColors(): the literal theme.css values, never an empty string.
 */
export function scoreColors(): ScoreColors {
  return {
    A: token("--score-a") || "#2d9e5f",
    B: token("--score-b") || "#f4a261",
    C: token("--score-c") || "#e9c46a",
    D: token("--score-d") || "#e76f51",
    F: token("--score-f") || "#df4962",
    none: token("--score-none") || "#8a8578",
  };
}

/** A numeric token -- opacity or width -- with a fallback if it is unset. */
export function numericToken(name: string, fallback: number): number {
  const parsed = Number.parseFloat(token(name));
  return Number.isFinite(parsed) ? parsed : fallback;
}

/** Every map paint value that is tunable from theme.css. */
export function mapPaint() {
  return {
    waterLineOpacity: numericToken("--map-water-line-opacity", 0.95),
    waterLineWidth: numericToken("--map-water-line-width", 1.2),
    waterFillOpacity: numericToken("--map-water-fill-opacity", 0.42),
    trailsOpacity: numericToken("--map-trails-opacity", 0.95),
    trailsWidth: numericToken("--map-trails-width", 1.6),
    campsitesOpacity: numericToken("--map-campsites-opacity", 1),
    campsitesRadius: numericToken("--map-campsites-radius", 6),
    campsitesStrokeWidth: numericToken("--map-campsites-stroke-width", 1.5),
    hitWidth: numericToken("--map-hit-width", 14),
    publicLandFillOpacity: numericToken("--map-public-land-fill-opacity", 0.12),
    publicLandLineOpacity: numericToken("--map-public-land-line-opacity", 0.5),
    publicLandLineWidth: numericToken("--map-public-land-line-width", 0.8),
  };
}

/** The zoom hierarchy's numbers (map/cartography.ts), from theme.css. */
export function mapScale(): MapScale {
  const paint = mapPaint();
  return {
    trailsWidthRegional: numericToken("--map-trails-width-regional", 1.1),
    trailsWidth: paint.trailsWidth,
    trailsWidthLocal: numericToken("--map-trails-width-local", 2.8),
    trailsOpacityRegional: numericToken("--map-trails-opacity-regional", 0.85),
    trailsOpacity: paint.trailsOpacity,
    trailsSecondaryWidth: numericToken("--map-trails-secondary-width", 0.75),
    trailsSecondaryOpacity: numericToken("--map-trails-secondary-opacity", 0.6),
    trailsMinorWidth: numericToken("--map-trails-minor-width", 0.65),
    trailsMinorOpacity: numericToken("--map-trails-minor-opacity", 0.45),
    waterLineWidthRegional: numericToken("--map-water-line-width-regional", 0.6),
    waterLineWidth: paint.waterLineWidth,
    waterLineOpacityRegional: numericToken("--map-water-line-opacity-regional", 0.4),
    waterLineOpacity: paint.waterLineOpacity,
    waterFillOpacity: paint.waterFillOpacity,
    wetlandFillOpacity: numericToken("--map-wetland-fill-opacity", 0.18),
    publicLandFillOpacityRegional: numericToken("--map-public-land-fill-opacity-regional", 0.035),
    publicLandFillOpacity: paint.publicLandFillOpacity,
    publicLandLineOpacityRegional: numericToken("--map-public-land-line-opacity-regional", 0.28),
    publicLandLineOpacity: paint.publicLandLineOpacity,
    publicLandLineWidth: paint.publicLandLineWidth,
  };
}

/** A dash pattern token ("2.5 1.5") as MapLibre's line-dasharray. */
export function dashToken(name: string, fallback: number[]): number[] {
  const parts = token(name).split(/\s+/).map(Number.parseFloat).filter(Number.isFinite);
  return parts.length >= 2 ? parts : fallback;
}

/** Hillshade colours and strength, from the --map-hillshade-* tokens. */
export function mapHillshade() {
  return {
    shadow: token("--map-hillshade-shadow") || "rgba(0, 0, 0, 0.55)",
    highlight: token("--map-hillshade-highlight") || "rgba(237, 231, 217, 0.16)",
    accent: token("--map-hillshade-accent") || "rgba(0, 0, 0, 0.3)",
    exaggeration: numericToken("--map-hillshade-exaggeration", 0.45),
  };
}

/**
 * Peak and trailhead icon and label colours (TM05-122), for the dark map or for satellite
 * imagery, where the labels take the heavier --map-landmark-*-imagery halo.
 */
export function landmarkColors(basemap: "standard" | "satellite") {
  const suffix = basemap === "satellite" ? "-imagery" : "";
  return {
    peak: token("--map-peaks") || "#f1ead8",
    trailhead: token("--map-trailheads") || "#b48cff",
    ring: token("--map-landmark-ring") || "#15130f",
    label: token(`--map-landmark-label${suffix}`) || "#f1ead8",
    halo: token(`--map-landmark-label-halo${suffix}`) || "rgba(21, 19, 15, 0.85)",
    haloWidth: numericToken(`--map-landmark-label-halo-width${suffix}`, 1.4),
  };
}

/**
 * Region shortcuts -- the places the ingest actually put data.
 *
 * The map's place bar now reads regions (and their areas) from GET /api/regions/
 * (explore/useExplore.ts); this list is its fallback when that endpoint is down, and
 * still serves StartLocation's "nearest region" and the region camera clamp.
 *
 * These boxes are transcribed from backend/pipeline/regions.yml, which remains the
 * source of truth. They are duplicated rather than fetched because there is no
 * endpoint that serves them and TM05-23 is frontend-only; if a third consumer ever
 * needs them, promote them to a read-only `GET /api/regions/` and delete this file.
 *
 * Duplication is tolerable here because drift is loud rather than silent: a stale box
 * flies the map somewhere empty, which is obvious on the first click. It is also worth
 * noting that regions.yml calls its boxes "deliberately approximate" ingestion extents
 * rather than display geometry, so a viewport shortcut was never going to consume them
 * unmodified -- see regionCamera() below.
 *
 * Only the ingested regions are listed: the two Northeast ones, and the Colorado Front
 * Range pilot (TM05-173). Green Mountains VT and Maine are defined in
 * regions.yml but hold no data yet, and a shortcut to either would land the user on the
 * blank map this story exists to prevent. When one is ingested, add it here.
 *
 * The roadmap regions (TM05-199) are here too, marked `status: "planned"` exactly as in
 * regions.yml, so the picker's "Coming soon" group survives the endpoint being down. They
 * are kept out of REGIONS, which every place that moves the map reads, and listed in
 * PLANNED_REGIONS for the picker alone. Promoting one is deleting its `status` here and in
 * regions.yml.
 */

import type * as maplibregl from "maplibre-gl";
import { MIN_ZOOM_FOR_LINEWORK, type Bbox } from "./api";

export interface Region {
  /** Matches the key in backend/pipeline/regions.yml. */
  id: string;
  label: string;
  bbox: Bbox;
  /** "planned": on the roadmap, listed disabled under "Coming soon". Absent: live. */
  status?: "planned";
}

const CONFIGURED: readonly Region[] = [
  { id: "adirondacks", label: "Adirondacks", bbox: [-75.4, 43.0, -73.3, 44.9] },
  { id: "white-mountains-nh", label: "White Mountains", bbox: [-72.0, 43.85, -70.95, 44.55] },
  // TM05-173, the Western USA pilot: a small box over Brainard Lake and the Indian Peaks.
  { id: "front-range-co", label: "Front Range (CO)", bbox: [-105.7, 40.02, -105.52, 40.12] },
  // TM05-199, the roadmap: no data yet, so never a place the map can be sent.
  { id: "colorado-rockies", label: "Colorado Rockies", bbox: [-108.0, 37.5, -105.8, 39.7], status: "planned" },
  { id: "wind-river-wy", label: "Wind River Range, Wyoming", bbox: [-110.2, 42.5, -109.2, 43.5], status: "planned" },
  { id: "chugach-ak", label: "Chugach, Alaska", bbox: [-150.0, 60.5, -148.5, 61.5], status: "planned" },
  { id: "scottish-highlands", label: "Scottish Highlands", bbox: [-6.3, 56.4, -3.0, 58.6], status: "planned" },
];

/** The regions with data: the shortcuts, the start location's nearest region, the camera clamp. */
export const REGIONS: readonly Region[] = CONFIGURED.filter((region) => region.status !== "planned");

/** The roadmap regions, for the picker's "Coming soon" group only. */
export const PLANNED_REGIONS: readonly Region[] = CONFIGURED.filter((region) => region.status === "planned");

/**
 * Where the map opens.
 *
 * The Adirondacks hold the overwhelming bulk of the ingested data -- roughly 63,000
 * water features and 18,000 trails (down from 26,000 once TM05-26 filtered out
 * sidewalks, crossings and road imports). They also have campsites now: Recreation.gov
 * is federal only and returns none here, but the OpenStreetMap source added in TM05-27
 * covers the state land, so all four layers draw on the opening view.
 */
export const DEFAULT_REGION = REGIONS[0];
export const DEFAULT_ZOOM = 10;

/**
 * The lowest zoom a region shortcut is allowed to land on.
 *
 * Fitting the Adirondack box exactly (2.1 x 1.9 degrees) settles at roughly z8, below
 * MIN_ZOOM_FOR_LINEWORK, so arriving there would hide water and trails the instant the
 * user got there -- precisely the dead end these shortcuts exist to escape. Clamping up
 * trades a little of the region's edges for a view that has something in it.
 */
export const MIN_REGION_ZOOM = MIN_ZOOM_FOR_LINEWORK + 0.5;

/** Geographic centre of a bbox, used as the fallback fly target. */
export function bboxCenter([west, south, east, north]: Bbox): [number, number] {
  return [(west + east) / 2, (south + north) / 2];
}

/**
 * Where a shortcut to `region` should land: the box fitted to the current viewport,
 * then clamped up to MIN_REGION_ZOOM. cameraForBounds can return undefined when the
 * container has no size yet, so the centre at the minimum zoom is the fallback.
 */
export function regionCamera(
  map: maplibregl.Map,
  region: Region,
): { center: maplibregl.LngLatLike; zoom: number } {
  const [west, south, east, north] = region.bbox;
  const fitted = map.cameraForBounds([
    [west, south],
    [east, north],
  ]);
  return {
    center: fitted?.center ?? bboxCenter(region.bbox),
    zoom: Math.max(fitted?.zoom ?? MIN_REGION_ZOOM, MIN_REGION_ZOOM),
  };
}

/**
 * The region whose box contains this point, if any -- which is how the panel knows
 * which shortcut is "current". The boxes do not overlap, so there is at most one.
 */
export function regionAt([lon, lat]: [number, number]): Region | undefined {
  return REGIONS.find(
    ({ bbox: [west, south, east, north] }) =>
      lon >= west && lon <= east && lat >= south && lat <= north,
  );
}

/**
 * Where the map is: the region, and the smaller area inside it, that the viewport is
 * exploring. Pure, so node --test checks it; useExplore.ts drives it from the map.
 *
 * Three levels. A region is a regions.yml entry with data (Adirondack Park). An area is
 * one of its `areas`, a PAD-US unit (High Peaks Wilderness). Below both is free panning,
 * which never snaps back: the place follows the map, not the other way round.
 *
 * The *place* is related to the user's choice but distinct from it. Choosing High Peaks
 * flies there and makes it the place; panning on keeps it the place until the map centre
 * has clearly left it (HYSTERESIS), then the place becomes whatever area the centre is in,
 * or the region alone. So a nudge at the edge of a wilderness does not flicker the label
 * or ask for another forecast. At a regional zoom (under AREA_MIN_ZOOM) the place is the
 * region: the screen is showing all of it.
 */

import type { Feature, MultiPolygon, Polygon, Position } from "geojson";
import type { Bbox } from "../api";
import type { ExploreArea, Region } from "../trails/api";

export interface Place {
  region: Region;
  area: ExploreArea | null;
}

/** Under this zoom the map shows a whole region, so the place is the region. */
export const AREA_MIN_ZOOM = 10;

/** How far past an area's box (as a fraction of its size) the centre may drift and still be in it. */
export const HYSTERESIS = 0.15;

/** A roadmap region (regions.yml `status: planned`, TM05-199): no data, never a place. */
export function isPlanned(region: Region): boolean {
  return region.status === "planned";
}

/** The regions the selector offers: those with data, in regions.yml order. */
export function selectableRegions(regions: readonly Region[]): Region[] {
  return regions.filter((region) => region.loaded && !isPlanned(region));
}

/** The roadmap regions, in regions.yml order: shown, never offered. */
export function plannedRegions(regions: readonly Region[]): Region[] {
  return regions.filter(isPlanned);
}

export const AVAILABLE_HEADING = "Available now";
export const COMING_SOON = "Coming soon";

/** One labelled group of the region picker. `selectable` false: every entry is disabled. */
export interface PickerGroup {
  id: "available" | "planned";
  label: string;
  selectable: boolean;
  regions: Region[];
}

/**
 * The region picker's groups: the regions with data, then the roadmap. Empty groups are
 * left out. A region that is neither (in regions.yml, not loaded) is in neither: picking it
 * would fly to a blank map, and it is not on the roadmap either.
 */
export function pickerGroups(regions: readonly Region[]): PickerGroup[] {
  const groups: PickerGroup[] = [
    { id: "available", label: AVAILABLE_HEADING, selectable: true, regions: selectableRegions(regions) },
    { id: "planned", label: COMING_SOON, selectable: false, regions: plannedRegions(regions) },
  ];
  return groups.filter((group) => group.regions.length > 0);
}

/**
 * The region a picker choice may move the map to, or null. The only lookup the selector's
 * handler makes, so a planned or unloaded id (a stale option, a forged event) goes nowhere.
 */
export function chosenRegion(regions: readonly Region[], id: string): Region | null {
  return selectableRegions(regions).find((region) => region.id === id) ?? null;
}

/** The place a picker choice moves to (areaId null: the whole region), or null for a region
 *  that cannot be chosen. useExplore's select() does nothing else to resolve a choice. */
export function choosePlace(regions: readonly Region[], regionId: string, areaId: string | null): Place | null {
  const region = chosenRegion(regions, regionId);
  if (!region) return null;
  const area = areaId ? (region.areas.find((candidate) => candidate.id === areaId) ?? null) : null;
  return { region, area };
}

/** A stable key: "adirondacks" or "adirondacks/high-peaks". */
export function placeKey(place: Place | null): string {
  if (!place) return "";
  return place.area ? `${place.region.id}/${place.area.id}` : place.region.id;
}

/** "Adirondack Park · High Peaks", or just the region. */
export function placeLabel(place: Place): string {
  return place.area ? `${place.region.label} · ${place.area.label}` : place.region.label;
}

/** The point the place's forecast is asked for: inside the area, or the region's centre. */
export function weatherPoint(place: Place): { lat: number; lon: number } {
  const [lon, lat] = place.area ? place.area.center : place.region.center;
  return { lat, lon };
}

/** Whether `point` is inside `bbox` grown by `margin` of its width and height on each side. */
export function inBox([lon, lat]: readonly number[], [west, south, east, north]: Bbox, margin = 0): boolean {
  const dx = (east - west) * margin;
  const dy = (north - south) * margin;
  return lon >= west - dx && lon <= east + dx && lat >= south - dy && lat <= north + dy;
}

/** Ray casting over one ring. */
function inRing([x, y]: readonly number[], ring: readonly Position[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Whether `point` is inside a Polygon or MultiPolygon (holes respected). */
export function inOutline(point: readonly number[], outline: Polygon | MultiPolygon): boolean {
  const polygons = outline.type === "Polygon" ? [outline.coordinates] : outline.coordinates;
  return polygons.some(
    ([outer, ...holes]) => outer !== undefined && inRing(point, outer) && !holes.some((hole) => inRing(point, hole)),
  );
}

function boxArea([west, south, east, north]: Bbox): number {
  return (east - west) * (north - south);
}

/** The area whose outline holds `point`; the smallest one if units overlap. */
export function areaAt(region: Region, point: readonly number[]): ExploreArea | null {
  const holding = region.areas.filter(
    (area) => inBox(point, area.bbox) && inOutline(point, area.outline),
  );
  holding.sort((a, b) => boxArea(a.bbox) - boxArea(b.bbox));
  return holding[0] ?? null;
}

/**
 * The place for a map centred on `center` at `zoom`, given the place before (`previous`).
 * Null only when no region has ever held the map; once there was one, panning away
 * keeps it, so the strip still says where its forecast is for.
 */
export function placeAt(
  regions: readonly Region[],
  center: readonly number[],
  zoom: number,
  previous: Place | null,
): Place | null {
  const candidates = selectableRegions(regions);
  const stillInRegion = previous && inBox(center, previous.region.bbox, HYSTERESIS) ? previous.region : null;
  const region = stillInRegion ?? candidates.find((r) => inBox(center, r.bbox)) ?? previous?.region ?? null;
  if (!region) return null;

  if (zoom < AREA_MIN_ZOOM || !inBox(center, region.bbox, HYSTERESIS)) return { region, area: null };

  // Keep the current area while the centre is still near it.
  const kept = previous?.region.id === region.id ? previous.area : null;
  if (kept && inBox(center, kept.bbox, HYSTERESIS)) return { region, area: kept };

  return { region, area: areaAt(region, center) };
}

/** The box a place's camera fits: the area's, or the region's. */
export function placeBounds(place: Place): Bbox {
  return place.area ? place.area.bbox : place.region.bbox;
}

/** The place's outline as one GeoJSON feature, for the map's area layer. */
export function outlineFeature(place: Place | null): Feature<Polygon | MultiPolygon> | null {
  if (!place?.area) return null;
  return { type: "Feature", properties: { id: place.area.id }, geometry: place.area.outline };
}

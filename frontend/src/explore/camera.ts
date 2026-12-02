/**
 * Flying to a region or an area from the selector.
 *
 * The camera fits the place's box, clear of the left rail (search, mode and layers) on a
 * tablet or desktop and of the top strip on a phone, within zoom limits that keep the
 * view meaningful: never below the zoom where trails and water are drawn (a region shortcut
 * must not land on an empty map), never so close that an area fills the screen with one
 * hillside. One eased flight, shortened for a short hop and skipped with reduced motion.
 */

import type * as maplibregl from "maplibre-gl";
import { layoutFor } from "../layout/breakpoints";
import { MIN_REGION_ZOOM } from "../regions";
import { numericToken } from "../theme";
import { AREA_MIN_ZOOM, placeBounds, type Place } from "./places";

/** An area is framed no closer than this: a whole wilderness, not one valley. */
export const AREA_MAX_ZOOM = 12.5;
/** A region is framed no closer than this. */
export const REGION_MAX_ZOOM = 10.5;

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Room to keep clear of the map chrome while fitting, in CSS px. */
function padding(map: maplibregl.Map): maplibregl.PaddingOptions {
  const width = map.getContainer().clientWidth;
  const gutter = numericToken("--space-xl", 24);
  if (layoutFor(width) === "phone") {
    return { top: gutter * 3, bottom: gutter * 3, left: gutter, right: gutter };
  }
  const rail = numericToken("--map-rail-width", 300);
  return { top: gutter, bottom: gutter * 2, left: rail + gutter * 2, right: gutter * 3 };
}

export function flyToPlace(map: maplibregl.Map, place: Place): void {
  const [west, south, east, north] = placeBounds(place);
  const minZoom = place.area ? AREA_MIN_ZOOM : MIN_REGION_ZOOM;
  const maxZoom = place.area ? AREA_MAX_ZOOM : REGION_MAX_ZOOM;
  const fitted = map.cameraForBounds(
    [
      [west, south],
      [east, north],
    ],
    { padding: padding(map), maxZoom },
  );
  const center = fitted?.center ?? [(west + east) / 2, (south + north) / 2];
  const zoom = Math.min(maxZoom, Math.max(minZoom, fitted?.zoom ?? minZoom));
  if (prefersReducedMotion()) {
    map.jumpTo({ center, zoom, bearing: 0 });
    return;
  }
  // flyTo zooms out and back in over a long hop (Adirondacks to the Whites) so the move
  // reads as travel; `maxDuration` keeps that from dragging.
  map.flyTo({ center, zoom, bearing: 0, curve: 1.3, speed: 1.4, maxDuration: 2200, essential: true });
}

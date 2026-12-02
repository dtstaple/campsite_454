/**
 * The outline of the area being explored (High Peaks Wilderness, ...), drawn under the
 * trails as a quiet dashed edge: it says where the place in the strip begins and ends
 * without competing with the network inside it. Tokens: --map-area-outline-*.
 */

import type * as maplibregl from "maplibre-gl";
import { dashToken, numericToken, token } from "../theme";
import { TRAILS_MINOR_LAYER } from "../map/layers";
import { outlineFeature, type Place } from "./places";

export const AREA_SOURCE = "explore-area";
export const AREA_LINE = "explore-area-line";

const EMPTY = { type: "FeatureCollection" as const, features: [] };

export function addAreaLayer(map: maplibregl.Map): void {
  if (map.getSource(AREA_SOURCE)) return;
  map.addSource(AREA_SOURCE, { type: "geojson", data: EMPTY });
  map.addLayer(
    {
      id: AREA_LINE,
      type: "line",
      source: AREA_SOURCE,
      layout: { "line-join": "round" },
      paint: {
        "line-color": token("--map-area-outline") || "#e3cfa6",
        "line-opacity": numericToken("--map-area-outline-opacity", 0.55),
        "line-width": numericToken("--map-area-outline-width", 1.5),
        "line-dasharray": dashToken("--map-area-outline-dash", [4, 3]),
      },
    },
    [TRAILS_MINOR_LAYER, "trails-line"].find((id) => map.getLayer(id)),
  );
}

export function setAreaOutline(map: maplibregl.Map, place: Place | null): void {
  const source = map.getSource(AREA_SOURCE) as maplibregl.GeoJSONSource | undefined;
  const feature = outlineFeature(place);
  source?.setData(feature ? { type: "FeatureCollection", features: [feature] } : EMPTY);
}

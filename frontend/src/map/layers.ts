/**
 * The MapLibre source and layer definitions, as data.
 *
 * The only place layers are defined. Nothing here is stateful: Discover.tsx calls
 * addMapSources() and addMapLayers() once on the map's `load` event. Trails, water and
 * public land are vector tiles the map fetches itself (TM05-140, tileLayers.ts); only
 * campsites are fed from Discover's refresh(). Kept out of the component so it reads as
 * composition rather than as a hundred lines of paint properties.
 *
 * Every colour, width and opacity comes from theme.css via theme.ts. MapLibre paint
 * properties cannot take a `var(--x)`, so they are read back out of the stylesheet
 * instead of being written twice.
 */

import type * as maplibregl from "maplibre-gl";
import type { FeatureCollection as GeoJsonFeatureCollection } from "geojson";
import { dashToken, mapColors, mapHillshade, mapPaint, mapScale, scoreColors } from "../theme";
import {
  INTERMITTENT,
  publicLandFillOpacity,
  publicLandLineOpacity,
  publicLandLineWidth,
  trailOpacity,
  TRAILS_MINOR_FILTER,
  TRAILS_SOLID_FILTER,
  trailWidth,
  waterFillOpacity,
  waterLineOpacity,
  waterLineWidth,
} from "./cartography";
import { scoreColorExpression } from "../score/grade";
import { campsiteHighlightPaint } from "../campsite/highlight";
import { SOURCE_ID_PROPERTY } from "./featureIds";
import { API_BASE_URL, type LayerName } from "../api";
import {
  drawLayerVisibility,
  IMAGERY_ONLY,
  isTiled,
  vectorSource,
  type TiledLayer,
} from "./tileLayers";
import { addLandmarkLayers, MINOR_PEAKS_LAYER, PEAKS_LAYER, TRAILHEADS_LAYER } from "./landmarkLayers";
import { labelFont } from "./fonts";

export const LAYERS: readonly { name: LayerName; label: string }[] = [
  { name: "public-land", label: "Public land" },
  { name: "water", label: "Water" },
  { name: "trails", label: "Trails" },
  { name: "campsites", label: "Campsites" },
  { name: "peaks", label: "Peaks" },
  { name: "trailheads", label: "Trailheads" },
];

export type LayerEntry = (typeof LAYERS)[number];

/** The dashed minor-trail layer, under `trails-line` (cartography.ts). */
export const TRAILS_MINOR_LAYER = "trails-line-minor";

export const EMPTY: GeoJsonFeatureCollection = { type: "FeatureCollection", features: [] };

/**
 * Layers a click or hover can land on, most specific first.
 *
 * Order is the tiebreak when several sit under the cursor: a campsite marker drawn over
 * a lake should win, because it is the smaller and more deliberate target.
 *
 * Note the two `-hit` entries. A trail is drawn 1.6px wide and a stream 1.2px, which is
 * far below what anyone can reliably click, so each linework layer gets an invisible
 * companion an order of magnitude wider that exists purely to be hit. Fully transparent
 * layers still answer queryRenderedFeatures, so the visible lines stay hairline-thin
 * while the target stays comfortable.
 */
export type ClickableLayer = Exclude<LayerName, "public-land">;

export const CLICKABLE: readonly { id: string; layer: ClickableLayer }[] = [
  { id: "campsites-point", layer: "campsites" },
  { id: TRAILHEADS_LAYER, layer: "trailheads" },
  { id: PEAKS_LAYER, layer: "peaks" },
  { id: MINOR_PEAKS_LAYER, layer: "peaks" },
  { id: "trails-hit", layer: "trails" },
  { id: "water-line-hit", layer: "water" },
  { id: "water-fill", layer: "water" },
];

export const CLICKABLE_IDS: string[] = CLICKABLE.map((entry) => entry.id);

/**
 * One source per layer: a vector tile source for each tiled layer, and a GeoJSON source
 * for campsites, peaks and trailheads, which the API output goes into.
 */
export function addMapSources(map: maplibregl.Map): void {
  for (const layer of LAYERS) {
    if (isTiled(layer.name)) {
      map.addSource(layer.name, vectorSource(API_BASE_URL, layer.name));
      continue;
    }
    map.addSource(layer.name, {
      type: "geojson",
      data: EMPTY,
      // TM05-69: campsites are keyed by source_id so feature-state can mark the selected
      // one. Peaks and trailheads carry it too, which does no harm.
      promoteId: SOURCE_ID_PROPERTY,
    });
  }
}

/**
 * Show or hide every draw layer of a tiled source. That includes the satellite-only
 * casings (basemap/satellite.ts marks them IMAGERY_ONLY), which also need the satellite
 * basemap on.
 */
export function setTiledLayerVisible(
  map: maplibregl.Map,
  layer: TiledLayer,
  on: boolean,
  imageryOn: boolean,
): void {
  for (const drawn of map.getStyle().layers ?? []) {
    if (!("source" in drawn) || drawn.source !== layer) continue;
    const imageryOnly = (drawn.metadata as Record<string, unknown> | undefined)?.[IMAGERY_ONLY] === true;
    map.setLayoutProperty(drawn.id, "visibility", drawLayerVisibility(on, imageryOnly, imageryOn));
  }
}

/**
 * Every draw layer, bottom to top: public land, water, trails, campsite markers, then
 * trailhead and peak symbols (TM05-122). Each `-hit` layer sits directly above the line
 * it widens.
 */
export function addMapLayers(map: maplibregl.Map): void {
  const colour = mapColors();
  const paint = mapPaint();
  // Widths and opacities follow the zoom hierarchy in cartography.ts: the regional view
  // carries the named trail network and the lakes, and detail arrives as the map closes in.
  const scale = mapScale();

  // Public land first, so every other layer draws on top of it. It is background:
  // a quiet tint saying which ground is legally campable, under the water, trails
  // and campsites the user actually came to read.
  map.addLayer({
    id: "public-land-fill",
    type: "fill",
    source: "public-land",
    "source-layer": "public-land",
    paint: {
      "fill-color": colour.publicLand,
      "fill-opacity": publicLandFillOpacity(scale),
    },
  });
  map.addLayer({
    id: "public-land-outline",
    type: "line",
    source: "public-land",
    "source-layer": "public-land",
    paint: {
      "line-color": colour.publicLand,
      "line-width": publicLandLineWidth(scale),
      "line-opacity": publicLandLineOpacity(scale),
    },
  });

  // Water: polygons filled, lines stroked. docs/api.md says one collection carries
  // both, so each is filtered by geometry type rather than by endpoint. Intermittent
  // streams (known from z12) get their own dashed layer.
  map.addLayer({
    id: "water-fill",
    type: "fill",
    source: "water",
    "source-layer": "water",
    filter: ["==", ["geometry-type"], "Polygon"],
    paint: { "fill-color": colour.water, "fill-opacity": waterFillOpacity(scale) },
  });
  map.addLayer({
    id: "water-line",
    type: "line",
    source: "water",
    "source-layer": "water",
    filter: ["all", ["==", ["geometry-type"], "LineString"], ["!", INTERMITTENT]],
    layout: { "line-cap": "round", "line-join": "round" },
    paint: {
      "line-color": colour.water,
      "line-width": waterLineWidth(scale),
      "line-opacity": waterLineOpacity(scale),
    },
  });
  map.addLayer({
    id: "water-line-intermittent",
    type: "line",
    source: "water",
    "source-layer": "water",
    filter: ["all", ["==", ["geometry-type"], "LineString"], INTERMITTENT],
    paint: {
      "line-color": colour.water,
      "line-width": waterLineWidth(scale),
      "line-opacity": waterLineOpacity(scale),
      "line-dasharray": dashToken("--map-water-intermittent-dash", [3, 2]),
    },
  });
  map.addLayer({
    id: "water-line-hit",
    type: "line",
    source: "water",
    "source-layer": "water",
    filter: ["==", ["geometry-type"], "LineString"],
    paint: { "line-color": colour.water, "line-width": paint.hitWidth, "line-opacity": 0 },
  });

  // Trails in two layers: the minor tier dashed underneath, then named trails and paths.
  map.addLayer({
    id: TRAILS_MINOR_LAYER,
    type: "line",
    source: "trails",
    "source-layer": "trails",
    filter: TRAILS_MINOR_FILTER,
    paint: {
      "line-color": colour.trails,
      "line-width": trailWidth(scale),
      "line-opacity": trailOpacity(scale),
      "line-dasharray": dashToken("--map-trails-minor-dash", [2.5, 1.5]),
    },
  });
  map.addLayer({
    id: "trails-line",
    type: "line",
    source: "trails",
    "source-layer": "trails",
    filter: TRAILS_SOLID_FILTER,
    layout: { "line-cap": "round", "line-join": "round" },
    paint: {
      "line-color": colour.trails,
      "line-width": trailWidth(scale),
      "line-opacity": trailOpacity(scale),
    },
  });
  map.addLayer({
    id: "trails-hit",
    type: "line",
    source: "trails",
    "source-layer": "trails",
    paint: { "line-color": colour.trails, "line-width": paint.hitWidth, "line-opacity": 0 },
  });

  // TM05-69 wraps these values: unchanged until a campsite is selected or hovered.
  const highlight = campsiteHighlightPaint({
    radius: paint.campsitesRadius,
    opacity: paint.campsitesOpacity,
    strokeWidth: paint.campsitesStrokeWidth,
    strokeColor: colour.campsiteStroke,
  });
  map.addLayer({
    id: "campsites-point",
    type: "circle",
    source: "campsites",
    paint: {
      "circle-radius": highlight.radius,
      "circle-color": scoreColorExpression(scoreColors()) as maplibregl.ExpressionSpecification,
      "circle-opacity": highlight.opacity,
      "circle-stroke-width": highlight.strokeWidth,
      "circle-stroke-color": highlight.strokeColor,
    },
  });

  addLandmarkLayers(map, labelFont(map));
}

// --- terrain -----------------------------------------------------------------------
//
// Hillshade from a keyless DEM: AWS Terrain Tiles (the Tilezen/Joerd tileset on the AWS
// Open Data registry). Unlike the layers above it is a raster the map fetches itself,
// so refresh() never feeds it; it is shown and hidden in place instead. It goes under
// the basemap's labels and under every data layer.
//
// The encoding has to be stated: MapLibre defaults raster-dem to "mapbox", and decoding
// Terrarium tiles as Mapbox RGB renders noise without any error. The URL, encoding and
// curl verification are recorded in artifacts/ui-direction-audit.md.
//
// The same source drives 3D terrain (trails/terrain3d.ts, map/useThreeD.ts). It is never
// used for elevation sampling: a visual tile is not a data source, and elevations come
// from 3DEP.

export const TERRAIN_SOURCE_ID = "terrain-dem";
export const HILLSHADE_LAYER_ID = "terrain-hillshade";

export const TERRAIN_TILES = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png";

const TERRAIN_ATTRIBUTION =
  '<a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md" ' +
  'target="_blank" rel="noopener">Terrain: Mapzen, USGS 3DEP and others</a>';

/**
 * The basemap's first label layer, so the shading goes beneath every place name and
 * road label rather than over them. Undefined when the style has no labels, which
 * appends the layer -- still below ours, because this runs before addMapLayers().
 */
function firstSymbolLayerId(map: maplibregl.Map): string | undefined {
  return map.getStyle().layers?.find((layer) => layer.type === "symbol")?.id;
}

/** Add the DEM source and the hillshade layer. Call once on `load`, before addMapLayers. */
export function addTerrainLayers(map: maplibregl.Map, visible: boolean): void {
  const paint = mapHillshade();

  map.addSource(TERRAIN_SOURCE_ID, {
    type: "raster-dem",
    tiles: [TERRAIN_TILES],
    encoding: "terrarium",
    tileSize: 256,
    // The tileset's native maximum; MapLibre overzooms past it.
    maxzoom: 15,
    attribution: TERRAIN_ATTRIBUTION,
  });

  map.addLayer(
    {
      id: HILLSHADE_LAYER_ID,
      type: "hillshade",
      source: TERRAIN_SOURCE_ID,
      layout: { visibility: visible ? "visible" : "none" },
      paint: {
        "hillshade-shadow-color": paint.shadow,
        "hillshade-highlight-color": paint.highlight,
        "hillshade-accent-color": paint.accent,
        "hillshade-exaggeration": paint.exaggeration,
        // Light from the northwest, the cartographic convention: ridges read as raised
        // rather than as valleys.
        "hillshade-illumination-direction": 315,
      },
    },
    firstSymbolLayerId(map),
  );
}

/** Show or hide the shading without refetching anything. */
export function setHillshadeVisible(map: maplibregl.Map, visible: boolean): void {
  if (!map.getLayer(HILLSHADE_LAYER_ID)) return;
  map.setLayoutProperty(HILLSHADE_LAYER_ID, "visibility", visible ? "visible" : "none");
}

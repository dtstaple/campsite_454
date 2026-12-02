/**
 * The map's place: which region, and which area inside it, is being explored (places.ts).
 *
 * Regions come from GET /api/regions/ once per visit. The place is recomputed when the
 * map settles, a short debounce after `moveend`, and React only hears about it when it
 * actually changes, so panning inside an area re-renders nothing and asks for no new
 * forecast. Choosing a place from the selector sets it straight away (the label and the
 * forecast move with the click, not after the flight) and flies the camera there.
 *
 * If the regions endpoint is down, the selector still offers the regions transcribed in
 * regions.ts, without areas, so a failure never strands the map.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type * as maplibregl from "maplibre-gl";
import { bboxCenter, PLANNED_REGIONS, REGIONS as FALLBACK_REGIONS } from "../regions";
import { fetchRegions, type Region } from "../trails/api";
import { addAreaLayer, setAreaOutline } from "./areaLayer";
import { flyToPlace } from "./camera";
import { choosePlace, pickerGroups, placeAt, placeKey, selectableRegions, type Place, type PickerGroup } from "./places";

/** After the map stops, how long to wait before working out where it is. */
const SETTLE_MS = 250;

function fallbackRegions(): Region[] {
  const live = FALLBACK_REGIONS.map((region) => ({ ...region, status: "live" as const, loaded: true }));
  const planned = PLANNED_REGIONS.map((region) => ({ ...region, status: "planned" as const, loaded: false }));
  return [...live, ...planned].map((region) => ({
    ...region,
    states: [],
    trails: 0,
    center: bboxCenter(region.bbox),
    areas: [],
  }));
}

export interface Explore {
  /** The regions the selector offers. Empty until they load. */
  regions: Region[];
  /** The selector's groups: those regions, then the roadmap ones, disabled (TM05-199). */
  groups: PickerGroup[];
  /** "ready", or "fallback" when /api/regions/ failed and only the built-in list is offered. */
  status: "loading" | "ready" | "fallback";
  place: Place | null;
  /** Fly to a region (areaId null: the whole region) or one of its areas. A planned or
   *  unloaded region is ignored: only selectable regions resolve (places.choosePlace). */
  select: (regionId: string, areaId: string | null) => void;
}

export function useExplore(map: maplibregl.Map | null): Explore {
  const [regions, setRegions] = useState<Region[] | null>(null);
  const [status, setStatus] = useState<Explore["status"]>("loading");
  const [place, setPlace] = useState<Place | null>(null);
  const placeRef = useRef<Place | null>(null);

  const commit = useCallback((next: Place | null) => {
    if (placeKey(next) === placeKey(placeRef.current)) return;
    placeRef.current = next;
    setPlace(next);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchRegions(controller.signal)
      .then((found) => {
        setRegions(found);
        setStatus("ready");
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setRegions(fallbackRegions());
        setStatus("fallback");
      });
    return () => controller.abort();
  }, []);

  // Follow the map: where it settles decides the place, with hysteresis (places.ts).
  useEffect(() => {
    if (!map || !regions) return;
    const update = () => {
      const { lng, lat } = map.getCenter();
      commit(placeAt(regions, [lng, lat], map.getZoom(), placeRef.current));
    };
    update();
    let timer: number | undefined;
    const onMoveEnd = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(update, SETTLE_MS);
    };
    map.on("moveend", onMoveEnd);
    return () => {
      window.clearTimeout(timer);
      map.off("moveend", onMoveEnd);
    };
  }, [map, regions, commit]);

  // The area's outline on the map.
  useEffect(() => {
    if (!map) return;
    addAreaLayer(map);
    setAreaOutline(map, place);
  }, [map, place]);

  const select = useCallback(
    (regionId: string, areaId: string | null) => {
      const next = choosePlace(regions ?? [], regionId, areaId);
      if (!next) return;
      // Set even when it is the same place: choosing it again re-frames the map there.
      placeRef.current = next;
      setPlace(next);
      if (map) flyToPlace(map, next);
    },
    [map, regions],
  );

  const offered = useMemo(() => selectableRegions(regions ?? []), [regions]);
  const groups = useMemo(() => pickerGroups(regions ?? []), [regions]);
  return { regions: offered, groups, status, place, select };
}

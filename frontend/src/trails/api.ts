/**
 * Client for the named-route endpoints (TM05-60). Contract: docs/api.md, "Named routes".
 */

import type { FeatureCollection, LineString, MultiLineString, MultiPolygon, Polygon } from "geojson";
import type { CandidateSearch } from "./candidates";
import type { Connection } from "./connections";
import { API_BASE_URL, type Bbox } from "../api";
import { authHeaders, storedSession } from "../auth";
import { routingPath, type Cost, type PlannedBlock, type RouteSuggestion } from "../routing/planned";
import type { TerrainAlong } from "../terrain/along";
import type { TerrainBadges } from "../terrain/terrain";
import type { Access } from "../campsite/access";

export interface RouteSummary {
  osm_id: number;
  name: string;
  ref: string | null;
  network: string | null;
  operator: string | null;
  length_m: number;
}

export interface ProfileStats {
  length_m: number;
  gain_m: number;
  loss_m: number;
  high_m: number;
  high_at_m: number;
  low_m: number;
  low_at_m: number;
  start_m: number;
  end_m: number;
  max_grade_pct: number;
  max_grade_at_m: number;
  naive_gain_m: number;
  naive_loss_m: number;
}

export type Profile =
  | {
      status: "ok";
      reason: null;
      stats: ProfileStats;
      distance_m: number[];
      elevation_m: number[];
      source: { name: string; datasets: string[]; resolution_m: number[]; cached: boolean };
    }
  | { status: "unavailable"; reason: string };

/** Only the parts of the contract-1 score the panel reads; see docs/scoring.md. */
export interface ScoreSummary {
  score: number;
  model_version: string;
  caps: { factor: string; max_score: number; reason: string }[];
}

export interface CampsiteAlong {
  id: string;
  source: string;
  name: string | null;
  /** TM05-71: the detail panel's name, derived from nearby features when the source has none. */
  display_name?: string | null;
  display_name_derived?: boolean;
  site_type: string;
  lon: number;
  lat: number;
  distance_along_m: number;
  distance_from_route_m: number;
  /** TM05-73: past either end of the route there is no honest mile. Optional for older APIs. */
  position?: "along" | "near_start" | "near_end";
  position_label?: string | null;
  /** TM05-72: scored from stored values, as the detail panel is; null unless "scored". */
  score: number | null;
  score_status?: "scored" | "pending" | "not_available";
  score_breakdown: ScoreSummary | null;
  /** TM05-142: terrain badges; null before `make terrain`, absent from an older API. */
  terrain?: TerrainBadges | null;
  /** TM05-171: access from the nearest trailhead; null before `compute_access`. */
  access?: Access | null;
}

/** TM05-82: Shenandoah-rated difficulty, from the profile. Null when there is no profile. */
export interface Difficulty {
  rating: "easy" | "moderate" | "hard";
  label: string;
  shenandoah: number;
  formula: string;
  length_m: number;
  climb_m: number;
}

/** TM05-82: loop is measured; out & back and point to point are estimated from the ends. */
export interface RouteType {
  type: "loop" | "out_and_back" | "point_to_point";
  label: string;
  estimated: boolean;
  basis: { ends_apart_m: number; start?: string; end?: string };
}

export interface RouteDetail extends Omit<RouteSummary, "osm_id"> {
  /** Null for a trail assembled from mapped segments (TM05-97), which has no relation. */
  osm_id: number | null;
  /** "relation/123", or "assembled/way/456" for an assembled trail: the trail's identity. */
  source_id: string;
  geometry: MultiLineString;
  /** The route as one ordered path; every "distance along" is measured on this. */
  line: LineString & { length_m: number };
  path: { parts: number; parts_used: number; parts_left_out: number; left_out_m: number };
  profile: Profile;
  campsites: { within_m: number; count: number; truncated: boolean; items: CampsiteAlong[] };
  /** TM05-97: true when built from same-name mapped segments rather than a route relation. */
  assembled?: boolean;
  assembly?: { from_way: string; ways: number; note: string } | null;
  /** Optional so an older backend without TM05-82 still renders. */
  difficulty?: Difficulty | null;
  route_type?: RouteType;
  /** TM05-101: named trails meeting this one at a junction node, by mile. */
  connections?: Connection[];
  /** TM05-119: set for a route planned across connected trails, named by its id. */
  planned?: PlannedBlock | null;
  /** TM05-152: exposed and wet stretches along `line`. Optional for an older backend. */
  terrain_along?: TerrainAlong;
}

export class RouteApiError extends Error {
  /** TM05-137: where a connected route would be possible, when the API can't route. */
  suggestion: RouteSuggestion | null;

  constructor(message: string, suggestion: RouteSuggestion | null = null) {
    super(message);
    this.suggestion = suggestion;
  }
}

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  let response: Response;
  try {
    // Signed in, campsites along a route are scored with the user's weights (TM05-46).
    response = await fetch(url, { signal, headers: authHeaders(storedSession()) });
  } catch (cause) {
    if (signal?.aborted) throw cause;
    throw new RouteApiError(`Could not reach the API at ${API_BASE_URL}.`);
  }
  if (!response.ok) {
    let detail = `HTTP ${response.status}`;
    try {
      const body = await response.json();
      if (body?.error) detail = body.error;
    } catch {
      /* non-JSON error body; keep the status */
    }
    throw new RouteApiError(detail);
  }
  return (await response.json()) as T;
}

/** Named routes in a viewport, simplified for drawing. */
export function fetchRoutes(bbox: Bbox, signal?: AbortSignal) {
  const params = new URLSearchParams({ bbox: bbox.join(","), simplify: "0.0001" });
  return getJson<FeatureCollection<MultiLineString, RouteSummary>>(
    `${API_BASE_URL}/api/routes/?${params}`,
    signal,
  );
}

/**
 * The trail for a clicked trail way (TM05-97): its route if it belongs to one, otherwise a
 * trail assembled from the connected ways with its name. Same shape as a route detail.
 */
export function fetchTrailForWay(sourceId: string, withinM: number, signal?: AbortSignal) {
  const params = new URLSearchParams({ campsites_within_m: String(withinM) });
  const path = sourceId.split("/").map(encodeURIComponent).join("/");
  return getJson<RouteDetail>(`${API_BASE_URL}/api/trails/${path}/trail/?${params}`, signal);
}

/** One result of the trail search / Discover list (TM05-74). */
export interface RouteHit {
  osm_id: number;
  name: string;
  length_m: number;
  /** From the cached profile; null until the route's profile has been computed once. */
  gain_m: number | null;
  centroid: [number, number];
  /** From the view centre, in metres; null when no centre was given. */
  distance_m: number | null;
  /** TM05-102 card data, present when asked for with `cards`. */
  difficulty?: "easy" | "moderate" | "hard" | null;
  route_type?: "loop" | "out_and_back" | "point_to_point" | null;
  route_type_estimated?: boolean | null;
  /** Elevations (m) along the trail from the stored profile, or null if none is stored. */
  sparkline?: number[] | null;
  campsites?: number;
  campsites_within_m?: number;
}

export interface RouteSearch {
  query: string;
  count: number;
  truncated: boolean;
  /** TM05-85: routes the active filters could not judge (no profile yet), left out. */
  unknown?: number;
  /** TM05-102: every match, across pages. */
  total?: number;
  offset?: number;
  results: RouteHit[];
}

export interface Region {
  id: string;
  label: string;
  /** "planned" for a roadmap region (TM05-199): no data, listed disabled as "Coming soon". */
  status: "live" | "planned";
  bbox: Bbox;
  states: string[];
  /** Named trails inside it: zero for a region in regions.yml that holds no data yet. */
  trails: number;
  /** The middle of its box: where the map's weather strip asks for the region's forecast. */
  center: [number, number];
  /** Whether any ingest has run for it, so the map's selector can offer it. */
  loaded: boolean;
  /** Smaller places inside it, each one PAD-US unit (regions.yml `areas`). */
  areas: ExploreArea[];
}

/** One `areas` entry from GET /api/regions/: a PAD-US unit's extent, inside point and outline. */
export interface ExploreArea {
  id: string;
  label: string;
  /** The PAD-US unit's name, e.g. "High Peaks Wilderness". */
  unit: string;
  bbox: Bbox;
  /** A point inside the unit, for its forecast. */
  center: [number, number];
  outline: Polygon | MultiPolygon;
}

export function fetchRegions(signal?: AbortSignal) {
  return getJson<Region[]>(`${API_BASE_URL}/api/regions/`, signal);
}

/** Named routes matching `q` anywhere, or (no `q`) in or near `bbox`; nearest `near` first. */
export function searchRoutes(
  options: {
    q?: string;
    bbox?: Bbox;
    near?: [number, number];
    limit?: number;
    /** TM05-102: browsing a region, sorted and paged, with card data. */
    region?: string;
    sort?: "distance" | "length" | "gain" | "name";
    offset?: number;
    cards?: boolean;
    /** TM05-85 filter parameters, already in API units (filters.ts). */
    filters?: Record<string, string>;
  },
  signal?: AbortSignal,
) {
  const params = new URLSearchParams(options.filters ?? {});
  if (options.q) params.set("q", options.q);
  if (options.bbox) params.set("bbox", options.bbox.join(","));
  if (options.near) params.set("near", options.near.join(","));
  if (options.limit) params.set("limit", String(options.limit));
  if (options.region) params.set("region", options.region);
  if (options.sort) params.set("sort", options.sort);
  if (options.offset) params.set("offset", String(options.offset));
  if (options.cards) params.set("cards", "1");
  return getJson<RouteSearch>(`${API_BASE_URL}/api/routes/search/?${params}`, signal);
}

/** One route in detail. The first request for a route can take seconds (profile). */
export function fetchRouteDetail(osmId: number, withinM: number, signal?: AbortSignal) {
  const params = new URLSearchParams({ campsites_within_m: String(withinM) });
  return getJson<RouteDetail>(`${API_BASE_URL}/api/routes/${osmId}/?${params}`, signal);
}

/**
 * TM05-119: a route across connected trails through clicked points, start first and end
 * last. The answer is a route detail with a `planned` block; 422 says why it can't route.
 */
export async function planRoute(
  points: [number, number][],
  cost: Cost,
  withinM: number,
  signal?: AbortSignal,
): Promise<RouteDetail> {
  const params = new URLSearchParams({ campsites_within_m: String(withinM) });
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/api/routing/plan/?${params}`, {
      method: "POST",
      signal,
      headers: { "Content-Type": "application/json", ...authHeaders(storedSession()) },
      body: JSON.stringify({ points, cost }),
    });
  } catch (cause) {
    if (signal?.aborted) throw cause;
    throw new RouteApiError(`Could not reach the API at ${API_BASE_URL}.`);
  }
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    throw new RouteApiError(body?.error ?? `HTTP ${response.status}`, body?.suggestion ?? null);
  }
  return body as RouteDetail;
}

/** TM05-119: a planned route again, by its id. */
export function fetchPlannedRoute(id: string, withinM: number, signal?: AbortSignal) {
  return getJson<RouteDetail>(`${API_BASE_URL}${routingPath(id, "", withinM)}`, signal);
}

/**
 * TM05-99: potential campsites along a trail, by route or by the way it was opened from.
 * The first search of a trail samples terrain and can take up to about 30 s.
 */
export function fetchCandidates(path: string, signal?: AbortSignal) {
  return getJson<CandidateSearch>(`${API_BASE_URL}${path}`, signal);
}

/**
 * Where the map was last left, so going to Profile or Discover trails and back, or
 * reloading, opens it there instead of jumping to the default region. Per browser, in
 * localStorage; a missing, unreadable or out-of-range value falls back to the default.
 */

export interface Camera {
  center: [number, number];
  zoom: number;
}

export const CAMERA_KEY = "campsite.lastCamera";

/** The zooms worth reopening at: a continent view or a single tree are not. */
const MIN_ZOOM = 5;
const MAX_ZOOM = 18;

/** A stored camera, if it is one. Pure, for the tests. */
export function parseCamera(raw: string | null): Camera | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as { center?: unknown; zoom?: unknown };
    const center = value.center;
    const zoom = value.zoom;
    if (!Array.isArray(center) || center.length !== 2 || typeof zoom !== "number") return null;
    const [lon, lat] = center;
    if (typeof lon !== "number" || typeof lat !== "number") return null;
    if (!Number.isFinite(lon) || !Number.isFinite(lat) || Math.abs(lon) > 180 || Math.abs(lat) > 85) return null;
    if (!Number.isFinite(zoom) || zoom < MIN_ZOOM || zoom > MAX_ZOOM) return null;
    return { center: [lon, lat], zoom };
  } catch {
    return null;
  }
}

export function initialCamera(fallback: Camera): Camera {
  try {
    return parseCamera(window.localStorage.getItem(CAMERA_KEY)) ?? fallback;
  } catch {
    return fallback;
  }
}

export function rememberCamera(camera: Camera): void {
  try {
    window.localStorage.setItem(
      CAMERA_KEY,
      JSON.stringify({
        center: [Number(camera.center[0].toFixed(5)), Number(camera.center[1].toFixed(5))],
        zoom: Number(camera.zoom.toFixed(2)),
      }),
    );
  } catch {
    /* not remembered: the map opens on the default region next time */
  }
}

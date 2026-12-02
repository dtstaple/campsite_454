/**
 * Conditions for the place the map is exploring, for the weather strip.
 *
 * One request per place, not per map movement: the strip asks only when the place's
 * forecast point changes (explore/places.ts decides that, with hysteresis), and answers
 * are kept here for a few minutes so flicking back to an area already seen costs nothing.
 * The server keeps the forecast for an hour and the alerts for five minutes anyway
 * (docs/api.md, "Conditions"), so this cache only saves the round trip.
 *
 * While a new place's answer is on its way, the previous one stays on screen, marked as
 * loading, so the strip never blanks between two areas. A failure never touches the map.
 */

import { useEffect, useState } from "react";
import { ConditionsApiError, fetchConditions } from "./api";
import type { Conditions, LatLon } from "./conditions";
import { pointKey } from "./strip";

/** How long an answer is reused in this tab before it is asked for again. */
export const CLIENT_TTL_MS = 5 * 60_000;

const answers = new Map<string, { at: number; conditions: Conditions }>();
const pending = new Map<string, Promise<Conditions>>();

function request(point: LatLon): Promise<Conditions> {
  const key = pointKey(point);
  const inFlight = pending.get(key);
  if (inFlight) return inFlight;
  // Not tied to one component's AbortSignal: a second strip (or a quick switch back)
  // shares the same request instead of starting another.
  const promise = fetchConditions(point)
    .then((conditions) => {
      answers.set(key, { at: Date.now(), conditions });
      return conditions;
    })
    .finally(() => pending.delete(key));
  pending.set(key, promise);
  return promise;
}

export type PlaceConditions =
  | { status: "idle" }
  | { status: "loading"; previous: Conditions | null }
  | { status: "ready"; conditions: Conditions }
  | { status: "error"; message: string; previous: Conditions | null };

export function usePlaceConditions(point: LatLon | null): PlaceConditions {
  const key = point ? pointKey(point) : null;
  const [state, setState] = useState<{ key: string | null; value: PlaceConditions }>({
    key: null,
    value: { status: "idle" },
  });

  useEffect(() => {
    if (!key || !point) return;
    let live = true;
    const kept = answers.get(key);
    if (kept && Date.now() - kept.at < CLIENT_TTL_MS) {
      setState({ key, value: { status: "ready", conditions: kept.conditions } });
      return;
    }
    setState((before) => ({
      key,
      value: { status: "loading", previous: shown(before.value) },
    }));
    request(point)
      .then((conditions) => {
        if (live) setState({ key, value: { status: "ready", conditions } });
      })
      .catch((error) => {
        if (!live) return;
        const message = error instanceof ConditionsApiError ? error.message : String(error);
        setState((before) => ({ key, value: { status: "error", message, previous: shown(before.value) } }));
      });
    return () => {
      live = false;
    };
    // `point` is captured through `key`, which changes exactly when it does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return key === null ? { status: "idle" } : state.value;
}

/** The conditions currently on screen in a state, if any. */
export function shown(state: PlaceConditions): Conditions | null {
  if (state.status === "ready") return state.conditions;
  if (state.status === "loading" || state.status === "error") return state.previous;
  return null;
}

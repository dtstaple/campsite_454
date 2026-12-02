import { test } from "node:test";
import assert from "node:assert/strict";
import {
  chanceLabel,
  compass,
  degrees,
  gustPhrase,
  hourLabel,
  isStale,
  nowParts,
  outlook,
  pointKey,
  sky,
  temperatureRange,
  windPhrase,
} from "../src/conditions/strip.ts";
import type { CurrentWeather, HourlyWeather } from "../src/conditions/conditions.ts";

const NOW: CurrentWeather = {
  time: "2026-11-18T15:45",
  temperature_c: 3.3,
  apparent_temperature_c: -0.6,
  precipitation_mm: 0,
  wind_kmh: 19.3,
  wind_direction_deg: 315,
  gust_kmh: 24,
  weather_code: 2,
  is_day: true,
};

function hour(time: string, chance: number | null, temperature = 5): HourlyWeather {
  return {
    time,
    temperature_c: temperature,
    apparent_temperature_c: temperature - 3,
    precipitation_probability_pct: chance,
    precipitation_mm: 0,
    weather_code: 3,
    wind_kmh: 10,
    wind_direction_deg: 270,
    gust_kmh: 20,
    is_day: true,
  };
}

test("WMO codes read as words and glyphs, unknown ones honestly", () => {
  assert.deepEqual(sky(0), { label: "Clear", icon: "clear" });
  assert.deepEqual(sky(2), { label: "Partly cloudy", icon: "partly" });
  assert.deepEqual(sky(63), { label: "Rain", icon: "rain" });
  assert.deepEqual(sky(75), { label: "Heavy snow", icon: "snow" });
  assert.deepEqual(sky(95), { label: "Thunderstorm", icon: "storm" });
  assert.equal(sky(null).label, "Conditions unknown");
});

test("temperatures in whole °F, wind in mph from an eight-point compass", () => {
  assert.equal(degrees(3.3), "38°");
  assert.equal(degrees(null), "—");
  assert.equal(compass(315), "NW");
  assert.equal(compass(292), "W");
  assert.equal(compass(-10), "N");
  assert.equal(windPhrase(19.3, 315), "NW wind 12 mph");
  assert.equal(windPhrase(2, 90), "Calm");
  assert.equal(windPhrase(null, 90), null);
  assert.equal(gustPhrase(19.3, 24), null);
  assert.equal(gustPhrase(10, 45), "Gusts 28 mph");
});

test("the primary line: sky, feels-like when it differs, wind", () => {
  assert.deepEqual(nowParts(NOW), ["Partly cloudy", "Feels like 31°", "NW wind 12 mph"]);
  assert.deepEqual(nowParts({ ...NOW, apparent_temperature_c: 3.0 }), ["Partly cloudy", "NW wind 12 mph"]);
});

test("hour labels come from the place's own clock, not the browser's", () => {
  assert.equal(hourLabel("2026-11-18T15:00", 0), "Now");
  assert.equal(hourLabel("2026-11-18T15:00", 1), "3 PM");
  assert.equal(hourLabel("2026-11-19T00:00", 9), "12 AM");
  assert.equal(hourLabel("2026-11-19T12:00", 9), "12 PM");
});

test("a chance of precipitation shows from 10%; the outlook names when it turns wet", () => {
  assert.equal(chanceLabel(hour("2026-11-18T16:00", 5)), null);
  assert.equal(chanceLabel(hour("2026-11-18T16:00", 40)), "40%");
  const dry = [hour("2026-11-18T15:00", 0), hour("2026-11-18T16:00", 10)];
  assert.equal(outlook(dry), "Dry for the next 2 hours");
  const wet = [...dry, hour("2026-11-18T17:00", 70)];
  assert.equal(outlook(wet), "Precipitation likely from 5 PM");
  assert.equal(outlook([]), "No hourly forecast");
});

test("the expanded view's range and the stale flag", () => {
  assert.deepEqual(temperatureRange([hour("a", 0, 2), hour("b", 0, 9)]), { low: 2, high: 9 });
  assert.equal(temperatureRange([]), null);
  const now = new Date("2026-11-18T16:00:00Z");
  assert.equal(isStale("2026-11-18T15:59:00Z", now), true);
  assert.equal(isStale("2026-11-18T16:30:00Z", now), false);
});

test("forecast points closer than ~100 m share one request", () => {
  assert.equal(pointKey({ lat: 44.11994, lon: -74.08735 }), pointKey({ lat: 44.1201, lon: -74.0871 }));
  assert.notEqual(pointKey({ lat: 44.12, lon: -74.08 }), pointKey({ lat: 44.2, lon: -74.08 }));
});

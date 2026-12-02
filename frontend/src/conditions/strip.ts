/**
 * Wording for the map's weather strip: conditions now and the hours ahead for the place
 * being explored. Pure, so node --test checks it; WeatherStrip.tsx renders it.
 *
 * The API speaks metric and WMO codes (docs/api.md, "Conditions"); the strip speaks
 * °F and mph like the rest of the app, and names the sky in words.
 */

import type { CurrentWeather, HourlyWeather, LatLon } from "./conditions";

/** Forecast points are keyed to ~100 m: closer than that is the same forecast cell anyway. */
export function pointKey({ lat, lon }: LatLon): string {
  return `${lat.toFixed(3)},${lon.toFixed(3)}`;
}

/** The glyphs drawn in WeatherIcon.tsx. */
export type SkyIcon =
  | "clear"
  | "partly"
  | "cloudy"
  | "fog"
  | "drizzle"
  | "rain"
  | "snow"
  | "storm";

/**
 * WMO weather interpretation codes, as Open-Meteo documents them, to a few words and a
 * glyph. Codes are grouped: 0 clear, 1–3 cloud cover, 45/48 fog, 51–57 drizzle, 61–67
 * rain, 71–77 snow, 80–82 rain showers, 85/86 snow showers, 95–99 thunderstorm.
 */
export function sky(code: number | null | undefined): { label: string; icon: SkyIcon } {
  switch (code) {
    case 0:
      return { label: "Clear", icon: "clear" };
    case 1:
      return { label: "Mostly clear", icon: "partly" };
    case 2:
      return { label: "Partly cloudy", icon: "partly" };
    case 3:
      return { label: "Overcast", icon: "cloudy" };
    case 45:
    case 48:
      return { label: "Fog", icon: "fog" };
    case 51:
    case 53:
    case 55:
      return { label: "Drizzle", icon: "drizzle" };
    case 56:
    case 57:
      return { label: "Freezing drizzle", icon: "drizzle" };
    case 61:
    case 63:
      return { label: "Rain", icon: "rain" };
    case 65:
      return { label: "Heavy rain", icon: "rain" };
    case 66:
    case 67:
      return { label: "Freezing rain", icon: "rain" };
    case 71:
    case 73:
    case 77:
      return { label: "Snow", icon: "snow" };
    case 75:
      return { label: "Heavy snow", icon: "snow" };
    case 80:
    case 81:
      return { label: "Rain showers", icon: "rain" };
    case 82:
      return { label: "Heavy showers", icon: "rain" };
    case 85:
    case 86:
      return { label: "Snow showers", icon: "snow" };
    case 95:
      return { label: "Thunderstorm", icon: "storm" };
    case 96:
    case 99:
      return { label: "Thunderstorm, hail", icon: "storm" };
    default:
      return { label: "Conditions unknown", icon: "cloudy" };
  }
}

/** "38°", or "—" when unknown. Whole degrees Fahrenheit. */
export function degrees(celsius: number | null | undefined): string {
  if (celsius == null || !Number.isFinite(celsius)) return "—";
  return `${Math.round((celsius * 9) / 5 + 32)}°`;
}

/** Whole mph from km/h. */
export function mph(kmh: number): number {
  return Math.round(kmh / 1.609344);
}

const COMPASS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"] as const;

/** The eight-point compass name for the bearing the wind blows from: 292° is "W". */
export function compass(degreesFrom: number): string {
  const normalised = ((degreesFrom % 360) + 360) % 360;
  return COMPASS[Math.round(normalised / 45) % 8];
}

/** "NW wind 12 mph", "Calm" under 2 mph, or null when unknown. */
export function windPhrase(kmh: number | null | undefined, fromDeg: number | null | undefined): string | null {
  if (kmh == null || !Number.isFinite(kmh)) return null;
  const speed = mph(kmh);
  if (speed < 2) return "Calm";
  return fromDeg == null ? `Wind ${speed} mph` : `${compass(fromDeg)} wind ${speed} mph`;
}

/** "Gusts 21 mph" when gusts run well above the wind (10 mph or more), else null. */
export function gustPhrase(windKmh: number | null | undefined, gustKmh: number | null | undefined): string | null {
  if (gustKmh == null || windKmh == null) return null;
  const gust = mph(gustKmh);
  return gust - mph(windKmh) >= 10 ? `Gusts ${gust} mph` : null;
}

/**
 * The primary line's parts, in reading order: sky, feels-like (only when it differs by
 * 3° or more), wind, and precipitation falling now.
 */
export function nowParts(current: CurrentWeather): string[] {
  const parts = [sky(current.weather_code).label];
  const actual = current.temperature_c;
  const feels = current.apparent_temperature_c;
  if (feels != null && actual != null && Math.abs(((feels - actual) * 9) / 5) >= 3) {
    parts.push(`Feels like ${degrees(feels)}`);
  }
  const wind = windPhrase(current.wind_kmh, current.wind_direction_deg);
  if (wind) parts.push(wind);
  const gust = gustPhrase(current.wind_kmh, current.gust_kmh);
  if (gust) parts.push(gust);
  if (current.precipitation_mm != null && current.precipitation_mm >= 0.1) {
    parts.push(`${(current.precipitation_mm / 25.4).toFixed(2)} in falling`);
  }
  return parts;
}

/**
 * "3 PM" from the forecast's local wall-clock time ("2026-11-18T15:00"). Read from the
 * string, not through Date: the time is already the place's own, whatever the browser's
 * timezone is. `index` 0 is "Now".
 */
export function hourLabel(time: string, index: number): string {
  if (index === 0) return "Now";
  const hour = Number(time.slice(11, 13));
  if (!Number.isFinite(hour)) return time;
  const twelve = hour % 12 === 0 ? 12 : hour % 12;
  return `${twelve} ${hour < 12 ? "AM" : "PM"}`;
}

/** "40%" when there is a real chance (10% or more), else null so the cell stays quiet. */
export function chanceLabel(hour: HourlyWeather): string | null {
  const chance = hour.precipitation_probability_pct;
  return chance != null && chance >= 10 ? `${Math.round(chance)}%` : null;
}

/**
 * One line summing up the hours ahead, for the collapsed strip on a phone and for screen
 * readers: "Rain likely from 4 PM" or "Dry for the next 12 hours".
 */
export function outlook(hours: readonly HourlyWeather[], span = 12): string {
  const ahead = hours.slice(0, span);
  if (ahead.length === 0) return "No hourly forecast";
  const wet = ahead.findIndex((hour) => (hour.precipitation_probability_pct ?? 0) >= 50);
  if (wet === -1) return `Dry for the next ${ahead.length} hours`;
  if (wet === 0) return "Precipitation likely now";
  return `Precipitation likely from ${hourLabel(ahead[wet].time, wet)}`;
}

/** The warmest and coldest of the hours ahead, for the expanded view's range. */
export function temperatureRange(hours: readonly HourlyWeather[]): { low: number; high: number } | null {
  const known = hours.map((hour) => hour.temperature_c).filter((t): t is number => t != null);
  if (known.length === 0) return null;
  return { low: Math.min(...known), high: Math.max(...known) };
}

/** Whether a cached answer is past its expiry, so the strip says it may be out of date. */
export function isStale(expiresAt: string, now: Date = new Date()): boolean {
  const expiry = new Date(expiresAt).getTime();
  return Number.isFinite(expiry) && expiry < now.getTime();
}

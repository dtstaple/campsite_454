/**
 * The map's weather strip: conditions now and the hours ahead for the place being
 * explored (explore/places.ts), from GET /api/conditions/ at the place's forecast point.
 *
 * Collapsed, it is one line: sky, temperature, feels-like and wind, then the next hours as
 * a row (from tablet width). Expanded, a panel drops under it with 24 hours of temperature,
 * chance of precipitation and wind, and any active NWS alerts in full. An alert is flagged
 * on the collapsed line too, because it is the one thing that should not wait for a click.
 *
 * Every number comes from the API; nothing is filled in. Loading keeps the previous
 * place's numbers on screen, dimmed; a failure says so in the strip and the map carries on.
 */

import { useEffect, useId, useRef, useState } from "react";
import { alertTone, alertUntil, sourceText, type Conditions, type WeatherAlert } from "./conditions";
import {
  chanceLabel,
  degrees,
  hourLabel,
  isStale,
  mph,
  nowParts,
  outlook,
  sky,
  temperatureRange,
  compass,
} from "./strip";
import { shown, usePlaceConditions } from "./usePlaceConditions";
import { Chevron, WeatherIcon, WindArrow } from "./WeatherIcon";
import "./weather.css";

/** Hours in the collapsed row, and in the expanded panel. */
const ROW_HOURS = 12;
const PANEL_HOURS = 24;

interface Props {
  /** Where the forecast is asked for, and what to call it. Null until a place is known. */
  point: { lat: number; lon: number } | null;
  placeLabel: string | null;
  /** "a point inside High Peaks Wilderness" or "the middle of Adirondack Park". */
  pointNote: string | null;
}

function AlertList({ alerts }: { alerts: WeatherAlert[] }) {
  return (
    <ul className="weather-alerts">
      {alerts.map((alert) => (
        <li key={alert.id} className={`weather-alert is-${alertTone(alert.severity)}`}>
          <details>
            <summary>
              <span className="weather-alert-event">{alert.event}</span>
              {alertUntil(alert) && <span className="weather-alert-until">{alertUntil(alert)}</span>}
            </summary>
            {alert.headline && <p className="weather-alert-headline">{alert.headline}</p>}
            {alert.description && <p className="weather-alert-text">{alert.description}</p>}
            {alert.instruction && <p className="weather-alert-text">{alert.instruction}</p>}
            {alert.sender_name && <p className="weather-source">{alert.sender_name}</p>}
          </details>
        </li>
      ))}
    </ul>
  );
}

function Forecast({ conditions, placeLabel, pointNote, onClose, id }: {
  conditions: Conditions;
  placeLabel: string;
  pointNote: string | null;
  onClose: () => void;
  id: string;
}) {
  const { forecast, alerts } = conditions;
  const hours = forecast.status === "ok" ? forecast.hourly.slice(0, PANEL_HOURS) : [];
  const range = temperatureRange(hours);
  return (
    <div className="weather-forecast" id={id} role="region" aria-label={`Forecast for ${placeLabel}`}>
      <div className="weather-forecast-head">
        <div>
          <h2 className="weather-forecast-title">Next {hours.length || PANEL_HOURS} hours</h2>
          <p className="weather-forecast-place">
            {placeLabel}
            {range && (
              <span className="weather-range">
                {" "}
                · {degrees(range.low)} to {degrees(range.high)}F
              </span>
            )}
          </p>
        </div>
        <button type="button" className="weather-close" onClick={onClose}>
          Close
        </button>
      </div>

      {alerts.status === "ok" && alerts.items.length > 0 && <AlertList alerts={alerts.items} />}
      {alerts.status === "error" && <p className="weather-note">{alerts.message}</p>}

      {forecast.status === "ok" ? (
        <div className="weather-table-scroll" tabIndex={0} aria-label="Hourly forecast, scrolls sideways">
          <table className="weather-table">
            <thead>
              <tr>
                <th scope="row">Time</th>
                {hours.map((hour, index) => (
                  <th key={hour.time} scope="col">
                    {hourLabel(hour.time, index)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Sky</th>
                {hours.map((hour) => {
                  const { icon, label } = sky(hour.weather_code);
                  return (
                    <td key={hour.time}>
                      <WeatherIcon icon={icon} night={!hour.is_day} label={label} />
                    </td>
                  );
                })}
              </tr>
              <tr className="is-temperature">
                <th scope="row">Temp</th>
                {hours.map((hour) => (
                  <td key={hour.time}>{degrees(hour.temperature_c)}</td>
                ))}
              </tr>
              <tr>
                <th scope="row">Feels</th>
                {hours.map((hour) => (
                  <td key={hour.time}>{degrees(hour.apparent_temperature_c)}</td>
                ))}
              </tr>
              <tr>
                <th scope="row">Precip</th>
                {hours.map((hour) => (
                  <td key={hour.time} className={chanceLabel(hour) ? "is-wet" : "is-quiet"}>
                    {hour.precipitation_probability_pct == null ? "—" : `${Math.round(hour.precipitation_probability_pct)}%`}
                  </td>
                ))}
              </tr>
              <tr>
                <th scope="row">Wind</th>
                {hours.map((hour) => (
                  <td key={hour.time} className="weather-wind-cell">
                    {hour.wind_kmh == null ? (
                      "—"
                    ) : (
                      <>
                        {hour.wind_direction_deg != null && <WindArrow fromDeg={hour.wind_direction_deg} />}
                        <span>
                          {mph(hour.wind_kmh)}
                          <span className="sr-only">
                            {" "}
                            mph{hour.wind_direction_deg != null ? ` from ${compass(hour.wind_direction_deg)}` : ""}
                          </span>
                        </span>
                      </>
                    )}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      ) : (
        <p className="weather-note">{forecast.message}</p>
      )}

      <p className="weather-source">
        {sourceText(forecast)}
        {pointNote ? ` · for ${pointNote}` : ""}. Wind in mph, from the arrow's tail.
        {alerts.status === "ok" ? ` Alerts: ${sourceText(alerts)}.` : ""}
      </p>
    </div>
  );
}

export default function WeatherStrip({ point, placeLabel, pointNote }: Props) {
  const state = usePlaceConditions(point);
  const conditions = shown(state);
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const root = useRef<HTMLElement>(null);

  // Escape or a click elsewhere closes the expanded forecast.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const onPointer = (event: PointerEvent) => {
      if (root.current && !root.current.contains(event.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  if (!point || !placeLabel) {
    return <section className="weather-strip is-empty" aria-label="Weather" />;
  }

  const loading = state.status === "loading";
  const forecast = conditions?.forecast;
  const alerts = conditions?.alerts.status === "ok" ? conditions.alerts.items : [];

  if (!conditions || !forecast || forecast.status !== "ok") {
    const message =
      state.status === "error"
        ? "Weather unavailable right now"
        : forecast?.status === "error"
          ? forecast.message
          : "Loading weather…";
    return (
      <section className="weather-strip" aria-label={`Weather for ${placeLabel}`} aria-busy={loading}>
        <p className={`weather-status${state.status === "error" || forecast?.status === "error" ? " is-error" : ""}`} role="status">
          {message}
        </p>
      </section>
    );
  }

  const { current, hourly } = forecast;
  const { icon, label } = sky(current.weather_code);
  const parts = nowParts(current);
  const stale = isStale(forecast.expires_at);
  const severe = alerts.some((alert) => alertTone(alert.severity) === "severe");

  return (
    <section
      ref={root}
      className={`weather-strip${loading ? " is-loading" : ""}${open ? " is-open" : ""}`}
      aria-label={`Weather for ${placeLabel}`}
      aria-busy={loading}
    >
      <button
        type="button"
        className="weather-now"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
      >
        <WeatherIcon icon={icon} night={!current.is_day} />
        <span className="weather-temp">{degrees(current.temperature_c)}F</span>
        <span className="weather-parts">
          <span className="weather-sky">{label}</span>
          {parts.slice(1).map((part) => (
            <span key={part} className="weather-part">
              {part}
            </span>
          ))}
        </span>
        <span className="weather-outlook">{outlook(hourly, ROW_HOURS)}</span>
        {alerts.length > 0 && (
          <span className={`weather-flag${severe ? " is-severe" : ""}`}>
            {alerts.length === 1 ? alerts[0].event : `${alerts.length} alerts`}
          </span>
        )}
        {stale && <span className="weather-flag is-stale">May be out of date</span>}
        <Chevron open={open} />
        <span className="sr-only">{open ? "Hide the hourly forecast" : "Show the hourly forecast"}</span>
      </button>

      <ol className="weather-hours" aria-label={`Next ${ROW_HOURS} hours`}>
        {hourly.slice(1, ROW_HOURS + 1).map((hour, index) => {
          const glyph = sky(hour.weather_code);
          const chance = chanceLabel(hour);
          return (
            <li key={hour.time} className="weather-hour">
              <span className="weather-hour-time">{hourLabel(hour.time, index + 1)}</span>
              <WeatherIcon icon={glyph.icon} night={!hour.is_day} size={16} label={glyph.label} />
              <span className="weather-hour-temp">{degrees(hour.temperature_c)}</span>
              <span className={`weather-hour-chance${chance ? "" : " is-dry"}`}>
                {chance ?? <span className="sr-only">under 10% chance of precipitation</span>}
              </span>
            </li>
          );
        })}
      </ol>

      {open && (
        <Forecast
          id={panelId}
          conditions={conditions}
          placeLabel={placeLabel}
          pointNote={pointNote}
          onClose={() => setOpen(false)}
        />
      )}
    </section>
  );
}

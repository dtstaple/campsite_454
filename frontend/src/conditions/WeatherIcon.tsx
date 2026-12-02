/**
 * Sky glyphs for the weather strip. Drawn for this project like the mode icons
 * (modes/icons.tsx): plain strokes on a 20px grid, in currentColor, one weight. Clear and
 * partly cloudy have a night form, so 2 AM is not a sun.
 */

import type { SkyIcon } from "./strip";

const SUN = "M10 6.2a3.8 3.8 0 1 0 0 7.6a3.8 3.8 0 1 0 0-7.6 M10 2.2v1.6 M10 16.2v1.6 M2.2 10h1.6 M16.2 10h1.6 M4.5 4.5l1.1 1.1 M14.4 14.4l1.1 1.1 M4.5 15.5l1.1-1.1 M14.4 5.6l1.1-1.1";
const MOON = "M15.5 12.8A6.2 6.2 0 0 1 7.2 4.5a6.2 6.2 0 1 0 8.3 8.3z";
const SMALL_SUN = "M7.2 4.6a2.6 2.6 0 1 0 0 5.2a2.6 2.6 0 1 0 0-5.2 M7.2 1.6v1 M2.2 7.2h1 M3.7 3.7l.7.7 M10.7 3.7l-.7.7";
const SMALL_MOON = "M10.6 8.6A4 4 0 0 1 5.4 3.4a4 4 0 1 0 5.2 5.2z";
const CLOUD_LOW = "M8 16.5h7a2.8 2.8 0 0 0 .2-5.6a3.9 3.9 0 0 0-7.4 1A2.3 2.3 0 0 0 8 16.5z";
const CLOUD = "M5.8 15h8.6a3.2 3.2 0 0 0 .3-6.4a4.6 4.6 0 0 0-8.8 1.2A2.6 2.6 0 0 0 5.8 15z";
const CLOUD_HIGH = "M5.8 12h8.6a3.2 3.2 0 0 0 .3-6.4a4.6 4.6 0 0 0-8.8 1.2A2.6 2.6 0 0 0 5.8 12z";

const PATHS: Record<SkyIcon, { day: string; night: string }> = {
  clear: { day: SUN, night: MOON },
  partly: { day: `${SMALL_SUN} ${CLOUD_LOW}`, night: `${SMALL_MOON} ${CLOUD_LOW}` },
  cloudy: { day: CLOUD, night: CLOUD },
  fog: { day: "M3.5 7.5h13 M2.5 10.5h15 M4.5 13.5h11", night: "M3.5 7.5h13 M2.5 10.5h15 M4.5 13.5h11" },
  drizzle: {
    day: `${CLOUD_HIGH} M7 15.2v.1 M10 16.8v.1 M13 15.2v.1`,
    night: `${CLOUD_HIGH} M7 15.2v.1 M10 16.8v.1 M13 15.2v.1`,
  },
  rain: {
    day: `${CLOUD_HIGH} M7.4 14.3l-1 2.6 M10.9 14.3l-1 2.6 M14.4 14.3l-1 2.6`,
    night: `${CLOUD_HIGH} M7.4 14.3l-1 2.6 M10.9 14.3l-1 2.6 M14.4 14.3l-1 2.6`,
  },
  snow: {
    day: `${CLOUD_HIGH} M7 14.4v2.6 M5.7 15.7h2.6 M13 14.4v2.6 M11.7 15.7h2.6`,
    night: `${CLOUD_HIGH} M7 14.4v2.6 M5.7 15.7h2.6 M13 14.4v2.6 M11.7 15.7h2.6`,
  },
  storm: { day: `${CLOUD_HIGH} M10.8 12.8l-2 3h2.6l-1.6 3`, night: `${CLOUD_HIGH} M10.8 12.8l-2 3h2.6l-1.6 3` },
};

interface Props {
  icon: SkyIcon;
  night?: boolean;
  size?: number;
  /** A label when the icon carries meaning on its own; decorative otherwise. */
  label?: string;
}

export function WeatherIcon({ icon, night = false, size = 20, label }: Props) {
  const glyph = PATHS[icon];
  return (
    <svg
      className={`weather-icon is-${icon}`}
      viewBox="0 0 20 20"
      width={size}
      height={size}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      <path
        d={night ? glyph.night : glyph.day}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** A small chevron for disclosure buttons, in the same stroke. */
export function Chevron({ open }: { open: boolean }) {
  return (
    <svg className="chevron" viewBox="0 0 20 20" width="14" height="14" aria-hidden="true" focusable="false">
      <path
        d={open ? "M5.5 12.5L10 8l4.5 4.5" : "M5.5 7.5L10 12l4.5-4.5"}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** A wind arrow pointing where the wind blows *to* (from `fromDeg` + 180°). */
export function WindArrow({ fromDeg }: { fromDeg: number }) {
  return (
    <svg
      className="wind-arrow"
      viewBox="0 0 20 20"
      width="12"
      height="12"
      aria-hidden="true"
      focusable="false"
      style={{ transform: `rotate(${fromDeg + 180}deg)` }}
    >
      <path
        d="M10 3v14 M5.5 7.5L10 3l4.5 4.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

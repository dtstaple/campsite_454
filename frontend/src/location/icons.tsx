/**
 * Location and tracking glyphs, drawn like the mode and weather icons: strokes on a 20px
 * grid in currentColor. They replace the ◎ ➤ ● characters, which rendered at a different
 * size and weight in every system font.
 */

const PATHS = {
  // A target: you are here.
  locate: "M10 5.5a4.5 4.5 0 1 0 0 9a4.5 4.5 0 1 0 0-9 M10 2v2.5 M10 15.5V18 M2 10h2.5 M15.5 10H18",
  // A navigation arrow: the map follows you.
  follow: "M16.5 3.5L3.5 9l5.5 2 2 5.5z",
  // Recording: a ring round a dot.
  track: "M10 3.5a6.5 6.5 0 1 0 0 13a6.5 6.5 0 1 0 0-13 M10 8a2 2 0 1 0 0 4a2 2 0 1 0 0-4",
} as const;

export type ControlIconId = keyof typeof PATHS;

export function ControlIcon({ icon }: { icon: ControlIconId }) {
  return (
    <svg className="control-icon" viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" focusable="false">
      <path
        d={PATHS[icon]}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

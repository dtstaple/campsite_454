/**
 * The map's layer panel, at the top of the left rail under the search.
 *
 * Grouped by what a layer is for, so the everyday ones are a glance away and the analysis
 * ones are there when wanted:
 *
 *   Explore           trails, trailheads, peaks, campsites
 *   Geography         water, public land
 *   Map               terrain shading, contours
 *   Terrain analysis  slope angle, pooling risk, exposure, and how to ask for a viewshed
 *                     (folded until opened, or while one of them is on)
 *
 * The head row holds the fold and the activity presets (Hiking, Camping), which reset
 * the toggles to the mode's defaults. Folded, it still says how many layers are on. The
 * mode's primary layer is set a little heavier; counts and zoom hints stay quiet, because
 * they are diagnostics rather than the thing the user came to read.
 */

import { Fragment, useState, type ReactNode } from "react";
import {
  layerMinZoom,
  layerVisibleAtZoom,
  type LayerName,
  type Metadata,
} from "../api";
import { LAYERS, type LayerEntry } from "../map/layers";
import { primaryLayer, type ActivityMode, type ModeId } from "../modes/modes";
import ModeSwitcher from "../modes/ModeSwitcher";
import { Chevron } from "../conditions/WeatherIcon";
import { CONTOUR_MIN_ZOOM } from "../map/contourConfig";
import { BANDS } from "../slope/slope";
import { SLOPE_MIN_ZOOM, slopeSupported } from "../slope/slopeLayer";
import { FOLDED_AT_START } from "../layout/breakpoints";
import { bandLabel, GRADES, gradeToken } from "../score/grade";
import { TERRAIN_NOTE } from "../terrain/terrain";
import { ZONES, type ZoneOverlay, type ZoneSpec } from "../terrain/zones";

interface Props {
  mode: ActivityMode;
  enabled: Record<LayerName, boolean>;
  meta: Partial<Record<LayerName, Metadata>>;
  zoom: number;
  loading: boolean;
  fromCache: boolean;
  onMode: (id: ModeId) => void;
  onToggle: (layer: LayerName, on: boolean) => void;
  terrain: boolean;
  onTerrain: (on: boolean) => void;
  /** TM05-83: contour lines, drawn from zoom CONTOUR_MIN_ZOOM. */
  contours: boolean;
  onContours: (on: boolean) => void;
  /** TM05-84: slope-angle shading and its opacity (0-1). */
  slope: boolean;
  onSlope: (on: boolean) => void;
  slopeOpacity: number;
  onSlopeOpacity: (opacity: number) => void;
  /** TM05-142: the terrain zone overlays. */
  zones: Record<ZoneOverlay, boolean>;
  onZone: (zone: ZoneOverlay, on: boolean) => void;
}

/** Which layers each everyday group lists, in reading order. */
const GROUPS: readonly { title: string; layers: readonly LayerName[] }[] = [
  { title: "Explore", layers: ["trails", "trailheads", "peaks", "campsites"] },
  { title: "Geography", layers: ["water", "public-land"] },
];

function layerEntry(name: LayerName): LayerEntry {
  return LAYERS.find((layer) => layer.name === name)!;
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="layer-group" role="group" aria-label={title}>
      <div className="layer-group-title" aria-hidden="true">
        {title}
      </div>
      {children}
    </div>
  );
}

/** TM05-142: what a terrain zone means, and the bare-earth caveat. */
function ZoneLegend({ zone }: { zone: ZoneSpec }) {
  return (
    <div className="slope-legend terrain-legend">
      <ul aria-label={`${zone.label} legend`}>
        <li>
          <span className="swatch terrain-swatch" style={{ background: `var(${zone.token})` }} />
          {zone.legend}
        </li>
      </ul>
      <p className="slope-note">{TERRAIN_NOTE}</p>
    </div>
  );
}

/** What the campsite marker colours mean (TM05-48). Shown while the layer is on. */
function ScoreLegend() {
  return (
    <ul className="score-legend" aria-label="Campsite score colours">
      {GRADES.map((grade) => (
        <li key={grade.letter}>
          <span className="swatch" style={{ background: `var(${gradeToken(grade.letter)})` }} />
          {bandLabel(grade.letter)}
        </li>
      ))}
      <li>
        <span className="swatch" style={{ background: `var(${gradeToken(null)})` }} />
        No score yet
      </li>
    </ul>
  );
}

/** TM05-84: what the slope colours mean, the caveat, and the opacity control. */
function SlopeLegend({ opacity, onOpacity }: { opacity: number; onOpacity: (o: number) => void }) {
  return (
    <div className="slope-legend">
      <ul aria-label="Slope angle bands">
        {BANDS.map((band) => (
          <li key={band.band}>
            <span className="swatch" style={{ background: `var(${band.token})` }} />
            {band.label}
          </li>
        ))}
      </ul>
      <p className="slope-note">Terrain information, not an avalanche forecast.</p>
      <label className="slope-opacity">
        Opacity
        <input
          type="range"
          min={0.1}
          max={1}
          step={0.05}
          value={opacity}
          onChange={(event) => onOpacity(Number(event.target.value))}
        />
        <span className="count">{Math.round(opacity * 100)}%</span>
      </label>
    </div>
  );
}

/** "1,204" or "500 / 1,204" when the API capped the response. */
function countLabel(info: Metadata | undefined): string {
  if (!info) return "";
  const returned = info.returned.toLocaleString();
  return info.truncated ? `${returned} / ${info.matched.toLocaleString()}` : returned;
}

export default function LayerPanel({
  mode,
  enabled,
  meta,
  zoom,
  loading,
  fromCache,
  onMode,
  onToggle,
  terrain,
  onTerrain,
  contours,
  onContours,
  slope,
  onSlope,
  slopeOpacity,
  onSlopeOpacity,
  zones,
  onZone,
}: Props) {
  // TM05-103, TM05-130: below desktop width the layer list starts folded, so the map shows.
  const [open, setOpen] = useState(
    () => typeof window === "undefined" || !window.matchMedia(FOLDED_AT_START.layers).matches,
  );
  const analysisOn = (slope ? 1 : 0) + ZONES.filter((zone) => zones[zone.id]).length;
  // The analysis group opens by itself while one of its layers is on, so an active
  // overlay is never hidden behind a fold.
  const [analysisOpen, setAnalysisOpen] = useState(false);
  const showAnalysis = analysisOpen || analysisOn > 0;
  const primary = primaryLayer(mode);
  const onCount =
    LAYERS.filter((layer) => enabled[layer.name]).length + (terrain ? 1 : 0) + (contours ? 1 : 0) + analysisOn;

  const layerRow = (name: LayerName) => {
    const layer = layerEntry(name);
    const on = enabled[name];
    const zoomedOut = !layerVisibleAtZoom(name, zoom);
    const classes = ["row", on && !zoomedOut ? "" : "off", name === primary ? "is-primary" : ""]
      .filter(Boolean)
      .join(" ");
    return (
      <Fragment key={name}>
        <label className={classes}>
          <input type="checkbox" checked={on} onChange={(event) => onToggle(name, event.target.checked)} />
          {/* Campsites are drawn in grade colours, so their swatch is the grades. */}
          {name === "campsites" ? (
            <span className="swatch swatch-score" />
          ) : (
            <span className="swatch" style={{ background: `var(--map-${name})` }} />
          )}
          {layer.label}
          <span className="count">
            {on && zoomedOut ? `zoom ${layerMinZoom(name)}+` : on ? countLabel(meta[name]) : ""}
          </span>
        </label>
        {name === "campsites" && on && <ScoreLegend />}
      </Fragment>
    );
  };

  return (
    <section className={`panel layer-panel${open ? " is-open" : ""}`} aria-label="Map layers">
      <div className="layer-panel-head">
        <button
          type="button"
          className="panel-toggle"
          aria-expanded={open}
          onClick={() => setOpen((previous) => !previous)}
        >
          <span className="panel-title">Layers</span>
          <span className="layer-count">{onCount} on</span>
          {loading && <span className="spinner" aria-label="Loading" />}
          <Chevron open={open} />
        </button>
        <ModeSwitcher active={mode.id} onChange={onMode} />
      </div>

      {open && (
        <div className="layer-panel-body">
          {GROUPS.map((group) => (
            <Group key={group.title} title={group.title}>
              {group.layers.map(layerRow)}
            </Group>
          ))}

          <Group title="Map">
            {/* Not API layers: shading and contours the map draws by itself. */}
            <label className={`row${terrain ? "" : " off"}`}>
              <input type="checkbox" checked={terrain} onChange={(event) => onTerrain(event.target.checked)} />
              <span className="swatch swatch-terrain" />
              Terrain shading
            </label>
            <label className={`row${contours ? "" : " off"}`}>
              <input type="checkbox" checked={contours} onChange={(event) => onContours(event.target.checked)} />
              <span className="swatch swatch-contours" />
              Contours
              <span className="count">
                {contours && zoom < CONTOUR_MIN_ZOOM ? `zoom ${CONTOUR_MIN_ZOOM}+` : contours ? "ft" : ""}
              </span>
            </label>
          </Group>

          <div className="layer-group is-analysis">
            <button
              type="button"
              className="layer-group-toggle"
              aria-expanded={showAnalysis}
              disabled={analysisOn > 0}
              title={analysisOn > 0 ? "Turn the analysis layers off to fold this group" : undefined}
              onClick={() => setAnalysisOpen((value) => !value)}
            >
              <span className="layer-group-title">Terrain analysis</span>
              <span className="layer-count">{analysisOn > 0 ? `${analysisOn} on` : ""}</span>
              <Chevron open={showAnalysis} />
            </button>
            {showAnalysis && (
              <>
                {slopeSupported() && (
                  <>
                    <label className={`row${slope ? "" : " off"}`}>
                      <input type="checkbox" checked={slope} onChange={(event) => onSlope(event.target.checked)} />
                      <span className="swatch swatch-slope" />
                      Slope angle
                      <span className="count">{slope && zoom < SLOPE_MIN_ZOOM ? `zoom ${SLOPE_MIN_ZOOM}+` : ""}</span>
                    </label>
                    {slope && <SlopeLegend opacity={slopeOpacity} onOpacity={onSlopeOpacity} />}
                  </>
                )}
                {ZONES.map((zone) => (
                  <Fragment key={zone.id}>
                    <label className={`row${zones[zone.id] ? "" : " off"}`}>
                      <input
                        type="checkbox"
                        checked={zones[zone.id]}
                        onChange={(event) => onZone(zone.id, event.target.checked)}
                      />
                      <span className="swatch terrain-swatch" style={{ background: `var(${zone.token})` }} />
                      {zone.label}
                      <span className="count">{zones[zone.id] && zoom < zone.minzoom ? `zoom ${zone.minzoom}+` : ""}</span>
                    </label>
                    {zones[zone.id] && <ZoneLegend zone={zone} />}
                  </Fragment>
                ))}
                {analysisOn > 1 && (
                  <p className="layer-note">Overlays stack: turn one off if the ground gets hard to read.</p>
                )}
                <p className="layer-note">
                  Viewshed: right-click the map, or press and hold on a touch screen, for “What can I see from
                  here?”
                </p>
              </>
            )}
          </div>

          {fromCache && !loading && <div className="status cached">Cached · zoom {zoom.toFixed(1)}</div>}
        </div>
      )}
    </section>
  );
}

# The map: places, hierarchy and weather

How the Discover map is organised. It covers the place bar (region, area and the weather
there), the zoom hierarchy that keeps the map readable, and where the chrome sits. Before
and after screenshots are in [`artifacts/map-redesign/`](../artifacts/map-redesign/).

## Layout

The map page has three bands: the site header, the **place bar** flush under it, and the
map. The chrome on the map keeps to fixed lanes.

| Where | What |
|---|---|
| Place bar, left | Region select, then the area chips (`explore/PlaceBar.tsx`) |
| Place bar, right | The weather strip (`conditions/WeatherStrip.tsx`) |
| Left rail, top | Trail search. Its results start folded and open on focus (`trails/TrailSearch.tsx`) |
| Left rail | Layers, with the Hiking / Camping presets in its head row (`components/LayerPanel.tsx`), then waypoints |
| Top right | The view: Map / Satellite and 3D (`basemap/BasemapToggle.tsx`) |
| Bottom right | Zoom and compass (MapLibre) |
| Bottom left | You: Location, Follow me, Track, and the hike panel above them while one is recorded |
| Right, docked | The trail and campsite panels; the view controls step left of them |

- **Tablet (641–1279 px).** Same lanes, with a narrower rail (`--tablet-column-width`).
- **Phone (≤ 640 px).** The place bar is one line: region select, area select, and the
  temperature. Tapping the temperature opens the forecast. Panels are bottom sheets as
  before ([phone.md](phone.md)). The breakpoints are the shared ones in
  `layout/breakpoints.ts`.

## Regions and areas

There are three levels: a region, an optional area, then free panning.

- **A region** is a `regions.yml` entry that has data (`loaded` in
  [`GET /api/regions/`](api.md#get-apiregions)). Green Mountains and Maine are configured
  but not ingested, so they are not offered.
- **An area** is one entry in the region's `areas:` list in `regions.yml`. Each names one
  **PAD-US unit** by its exact name (`padus: High Peaks Wilderness`), so its boundary is a
  real one. The regions endpoint reads the unit's extent, a point inside it and a
  simplified outline from the public land table. A unit that is not loaded is left out.
  - **Adirondacks:** High Peaks, Giant Mountain, Saranac Lakes, Five Ponds, West Canada
    Lake, Siamese Ponds, Pharaoh Lake, Lake George, Silver Lake.
  - **White Mountains:** Presidential Range, Great Gulf, Pemigewasset, Franconia Notch,
    Crawford Notch, Sandwich Range, Wild River.
- **Adding an area** is one line in `regions.yml`. Nothing else changes.

**The place follows the map** (`explore/places.ts`).

- Choosing a region or area sets the place at once and flies there (`explore/camera.ts`).
- **Framing.** The camera fits the box, clear of the rail. A region lands between z9.5 and
  z10.5, an area between z10 and z12.5. With reduced motion it jumps instead of flying.
- **Panning never snaps back.** When the map settles (`moveend`, then 250 ms), the place
  is worked out again:
  - Under z10 the place is the region.
  - Otherwise it is the area whose outline holds the map centre, the smaller one where
    units overlap.
  - The current area stays the place until the centre is more than 15% of its size past
    its box. So a nudge at an edge does not flicker the label or ask for a new forecast.
- The chip that is lit is the place, so panning into another wilderness lights its chip.
- **The area's outline** is drawn under the trails as a parchment dashed line
  (`explore/areaLayer.ts`).
- **The map reopens where it was left** (`explore/lastCamera.ts`, `localStorage`). That
  covers coming back from Profile or Discover trails, and a reload.

## The zoom hierarchy

All of it is in `map/cartography.ts`, with the numbers in `theme.css`. Trail importance is
read from OpenStreetMap's own tags; nothing is invented.

| Trail tier | Rule | Drawn from |
|---|---|---|
| Major | Named, and a path, footway or bridleway | z9 |
| Secondary | A named track, or an unnamed path | z11, thinner and fainter |
| Minor | An unnamed track or footway (logging roads, sidewalks, spurs) | z12, dashed and faint |

- **Thinning happens at the tile server.** `backend/api/tiles.py` leaves the tiers out
  below their zoom, so the browser never downloads what it would not draw.
- **Width and opacity** interpolate across three bands: regional (z9), local (z13) and
  detail (z15).

| Layer | Regional view | Closer in |
|---|---|---|
| Streams | Hairline and 40% opacity; intermittent streams are left out under z11 (as before) | Full; intermittent streams dashed from z12 |
| Lakes | Fill at 42% | The same |
| Wetlands | A tint at 18% | The same |
| Public land | Fill at 3.5% (the Adirondack Forest Preserve is most of the screen) | Up to 12% |
| Peaks | Only the 4,000-footers, the summits both regions' peak lists use | All peaks from z11.5 |

- **Analysis layers** (slope angle, water pooling risk, exposure) are off by default,
  folded under **Terrain analysis** in the layer panel.
- **Stacked analysis is dimmed.** With two or more on, each is drawn at 60% of its
  opacity (`--terrain-stacked-opacity`), so translucent fills do not add up to a wash.
- **Viewshed** stays a right-click (or long-press) on the map, and the analysis group
  says so.

## The weather strip

**What it shows.** The strip covers the current place. It is built on
[`GET /api/conditions/`](api.md#conditions-tm05-120), the same Open-Meteo forecast and NWS
alerts the trail and campsite panels use. Weather analysis version 2 added `current` and
24 `hourly` rows.

- **Collapsed:** sky, temperature, feels-like (when it differs by 3°F or more), wind and
  gusts, then as many of the next 12 hours as fit. An active alert is flagged on the line.
- **Expanded:** a table of the next 24 hours (sky, temperature, feels-like, precipitation
  chance, wind and direction) and every active alert in full. It also gives the source,
  the fetch time and the point it is for.

**Where the forecast is for.**

- For an area: the area's interior point.
- For a region: the middle of its box.
- A wilderness is many square miles, so the strip says which point it used.

**Request frequency.** It asks again only when the place's point changes. In the browser,
answers are kept for 5 minutes per ~100 m point, and identical requests in flight are
shared (`conditions/usePlaceConditions.ts`). The server's analysis cache holds the
forecast for an hour and the alerts for 5 minutes. Measured in the browser:

| Session | Requests |
|---|---|
| Opening on the Adirondacks, choosing High Peaks, three pans inside it, switching to the White Mountains, then choosing Presidential Range | 4: one per place, none for the pans |

**Failure.** If the API is down, the strip says "Weather unavailable right now" and the
map is unaffected. If one upstream is down, the strip shows that section's message. A
cached answer past its expiry is flagged "May be out of date".

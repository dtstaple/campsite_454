# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

A responsive web app that is also installable to a phone home screen
(`frontend/public/manifest.webmanifest`, standalone, starts at `/discover`). It is not a
native app. The phone layout is described in `docs/phone.md`.

## Users

Backcountry hikers and backpackers in the US Northeast. The same person uses CampSite in
two situations, and both matter equally:

- **Planning at home**, usually on a desktop or laptop: choosing a trail and deciding where
  to spend the night.
- **On the trail**, on a phone held in one hand: checking the live mile, the next campsite
  and how far it sits off the trail, and tracking the hike.

Their job is to find a legal, flat, well-watered place to camp and to understand why it is
a good one.

## Product Purpose

CampSite finds and scores backcountry campsites with real geospatial analysis. Each
candidate site gets a score from 0 to 100 from a transparent weighted model: distance to
water, terrain slope, trail access, land cover, legal camping status and seasonal weather.
Higher-scoring sites are flatter, closer to water, legal to camp on and on reasonable
ground.

Success means a hiker can pick a site and trust it, because they can see exactly why it
scored what it did.

## Positioning

**The explainable site score is the product.** Other tools show trails and user reviews;
CampSite gives every campsite a 0–100 score and shows each factor behind it (the nearest
named water and how far, the slope, the nearest trail, the public land unit and its
camping rules, tonight's forecast), with its weight and contribution. The score is a
weighted model rather than a learned one, so that it stays explainable.

## Operating Context

- **Regions.** Areas come from `backend/pipeline/regions.yml`: Adirondack Park, White
  Mountains, Green Mountains, Maine. The public copy currently names the Adirondacks and
  the White Mountains.
- **Modes.** Hiking, Camping and Backcountry Ski (`frontend/src/modes/modes.ts`).
- **Routes.** `/` (landing), `/discover` (the full-screen map, the main surface),
  `/trails` (browse trails), `/profile` (account and scoring preferences), `/login`,
  `/register`.
- **On the map.** A trail panel with distance, climb, high point, steepest stretch, walking
  time and an elevation profile linked to the map; 3D terrain and flythrough; campsites
  listed in trail order by mile with their distance off the trail; a campsite panel with
  the score breakdown; hike tracking, live location and waypoints. On a phone the panels
  become bottom sheets that snap to peek, half and full.
- **Context.** This is a CIS454 team project (Team 5). Docs and artifacts are graded
  evidence alongside the app.

## Capabilities and Constraints

- **Stack.** React 19, TypeScript and Vite, with MapLibre GL (not Mapbox) and
  React Router. The backend is Django, DRF and PostGIS.
- **Design tokens.** Colours, spacing, radii and shadows come only from
  `frontend/src/theme.css`, read in TypeScript through `theme.ts`. No hard-coded hex values
  or pixel shadows in components or map layers.
- **MapLibre CSS.** `maplibre-gl.css` is imported once, in `main.tsx`.
- **Units.** Distances are in metres or kilometres, with the unit in the name.
- **Phone.** The phone breakpoint is 640 px (`PHONE_MAX_WIDTH`). Safe-area insets are
  honoured. `docs/mobile-plan.md` lists known gaps: the breakpoints disagree, and there is
  no offline shell or service worker.
- **Data.** Vector data is stored. Raster data is read on demand, and only the answer is
  cached. Weather is live and never stored.
- **Long term.** Multi-day trip planning that chains scored sites into an itinerary along
  the trail network. Partly built: `PlanBuilder` and the natural-language trip finder
  (TM05-170).

## Brand Commitments

- The name is **CampSite**.
- **Voice.** Plain, factual and specific. Every sentence describes something the app does
  now. Landing copy is checked against the code before it is added (see the header of
  `frontend/src/pages/Landing.tsx`).
- The hero line is "Find where to spend the night."
- App icons are in `frontend/public/` (`icon.svg`, `icon-maskable.svg` and PNGs).

## Evidence on Hand

- Data sources credited on the landing page: OpenStreetMap, NHD (lakes and streams), USGS
  3DEP (elevation), PAD-US (public land), RIDB (federal campgrounds) and satellite imagery.
- Screen recordings for the landing page are planned in `docs/media-shot-list.md`. Until a
  recording exists, its slot says what to record.
- Real examples: the Van Hoevenberg Trail to Mount Marcy, and Marcy Dam (score 99).
- There are **no** testimonials, user counts, press or ratings. Do not invent any.

## Product Principles

1. **Explain every number.** A score is never shown without a way to see its factors,
   their weights and the measurements behind them.
2. **Real data over opinion.** Claims rest on measured terrain, water, land and weather
   data, with the source credited.
3. **Two scenes, one product.** Every surface works for planning at a desk and for checking
   one-handed on a phone on the trail.
4. **Only claim what ships.** The copy describes only what the app does today.

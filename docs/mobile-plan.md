# Mobile experience plan

An audit of how CampSite's web frontend behaves on phones (375 px wide) up to tablets, and
the stories that close the gaps. It covers the frontend only: no native app and no
backend changes. Written 2026-10-21 from the code on `main` (`33f0acb`). Nothing was
checked on a real device, so items marked *verify on device* are inferred from the code.

## What already exists

The phone layout shipped in TM05-103 (`docs/phone.md`) and covers the basics:

- **Bottom sheets** below 640 px (`components/Sheet.tsx`, `components/sheet.css`,
  `components/snaps.ts`). The trail, campsite and hike panels snap to peek, half and full,
  with drag, flick and tap on the grip. The sheet publishes `--sheet-height`, so the map
  buttons ride above it.
- **Safe areas.** `index.html` sets `viewport-fit=cover`, and `phone.css`, `sheet.css`,
  `location.css` and `tracking.css` pad with `env(safe-area-inset-*)`.
- **Touch on the map and chart.** MapLibre handles pan, pinch and rotate. The elevation
  scrubber uses pointer capture and `touch-action: none`.
- **Add to Home Screen.** `public/manifest.webmanifest` (standalone, start `/discover`)
  with 192, 512 and maskable icons, an Apple touch icon, and the `apple-mobile-web-app-*`
  and `theme-color` meta tags.
- **Real-phone dev server.** `make dev-phone` serves HTTPS on the LAN (`vite.config.ts`).
- **Hike tracking survives a reload** (IndexedDB) and holds a wake lock (TM05-111).

What's missing: no service worker (so no offline shell), and no browser-test tooling. The
TM05-117 real-iPhone checklist (`artifacts/tm05-117/iphone-testing-notes.md`) was never
filled in.

## Routes and layout components

| Route | Page | Layout | Mobile state |
|---|---|---|---|
| `/` | `pages/Landing.tsx` | `.page .home`, grids in `home/home.css` | Collapses to one column at 860 px. |
| `/login`, `/register` | `pages/Login.tsx`, `Register.tsx` | `.auth-card` (max 340 px) | Fits, but the 13 px inputs zoom on iOS. |
| `/discover` | `pages/Discover.tsx` | Full-bleed `.map` with floating chrome: `TrailSearch`, `ModeSwitcher`, `LayerPanel`, `BasemapToggle`, `LiveLocation`; panels as sheets | The main mobile surface. Gaps are listed below. |
| `/trails` | `pages/BrowseTrails.tsx` | `.browse` card grid (`auto-fill, minmax(--browse-card-min)`) | One card per row at 390 px (TM05-103 check). |
| `/profile` | `pages/Profile.tsx` | `.profile`, wrapping tabs; `ScoringPreferences` grid collapses at 520 px | Mostly fine. |
| all | `Header.tsx` | `.site-header` flex row | Hides `.account-who` under 640 px. |

On the map these panels and overlays matter: `TrailPanel`, `CampsitePanel` and
`HikePanel` (sheets on a phone), `PlanBuilder` (inside the trail panel), `Waypoints`
(editor popover), `TrailInsight` (map hover and click), `ElevationChart`, and
`ThreeDControls`.

## Findings

### 1. The breakpoints disagree, and tablets fall between them
- **Five different breakpoints:**
  - 640 px: the phone layout (`phone.css`, `sheet.css`, `tracking.css`, and
    `PHONE_MAX_WIDTH` in `snaps.ts`)
  - 720 px: the trail panel (`trails/trails.css:348`)
  - 860 px: the landing page (`home/home.css:289`)
  - 520 px: the scoring preferences (`profile/profile.css:258`)
  - none for tablets
- **CSS custom properties can't be used in `@media`.** Each value is typed by hand, and
  only 640 is mirrored in TypeScript.
- **641–720 px (large phones in landscape, small tablets):** the trail panel turns into a
  bottom card capped at 55% (`max-height: 55%`), but it isn't a sheet, so it has no grip
  or snaps. The campsite panel stays a desktop side panel.
- **Tablet portrait, about 768–1024 px:** the desktop side panel is 360 px wide
  (`trails.css:13`) and covers about half of an iPad mini's map. Usable, but untuned
  (*verify on device*).

### 2. Tap targets and information shown only on hover
- **Under the guideline:** `phone.css:61` says "at least 40px" but sets
  `min-height: 36px` on `.trail-stop`, `.trail-3d-button` and `.waypoint-add`. Apple's
  guideline is 44 pt.
- **Other small targets:**
  - header `.nav-link`s and `.link-button` (sign out)
  - layer-panel checkbox rows (`App.css:147`)
  - small × close buttons
  - the 10–14 px swatches and dots that sit inside buttons
- **Information only in `title=` tooltips, which touch users never see:**
  - the trail stat hints (`TrailPanel.tsx:83`)
  - the "not a mapped route" note (`TrailPanel.tsx:122`)
  - the campsite confidence reason (`AlongMarkers.tsx:112`)
  - the campsite position label (`TrailPanel.tsx:488`)
  - the reduced-motion note on 3D (`ThreeDControls.tsx:38`)
- **Sticky hover styles:** 32 `:hover` rules across 9 stylesheets, none behind
  `@media (hover: hover)`. On touch, the hover style sticks after a tap until you tap
  somewhere else.

### 3. Map interactions that only work with a mouse
- **Campsite rows:** hovering a row in the trail panel lights up its circle on the map
  (`campsite/useCampsiteHover.ts`, `TrailPanel.tsx:479`).
- **Connecting trails:** hovering a connection highlights it on the map
  (`TrailPanel.tsx:256`).
- **Along-trail rows:** hovering one moves the elevation cursor (`TrailPanel.tsx:528`).
- **The selected trail:** hovering it on the map moves the chart cursor to that point
  (`TrailInsight.tsx:353`, `mousemove` on `SELECTED_HIT`).
- **Clickable features:** the pointer cursor (`Discover.tsx:482`, `TrailInsight.tsx:352`)
  is only a cue, which is fine. On touch there's no other way to tell what can be tapped.
- **On touch, none of the first four has an equivalent.** That's one of the app's best
  features (seeing where a listed site sits on the trail) invisible on a phone.

### 4. Forms and the on-screen keyboard
- **iOS zooms on focus:**
  - Safari zooms the page when a focused input's text is under 16 px.
  - Every input inherits `--text-base` (13 px), including `.field input` (login,
    register), the trail search (`type="search"`), the length/gain filters, the
    `select`s, the plan name (`plans.css:140`), the hike name (`tracking.css:179`) and
    the waypoint note (`waypoints.css:163`).
  - After the zoom, the user has to pinch back out.
- **The keyboard can cover fields:**
  - There's no `visualViewport` handling and no `interactive-widget` in the viewport
    meta.
  - The plan name, hike name and waypoint note sit inside bottom sheets. With the sheet
    at peek or half, the keyboard can cover the field you're typing in (*verify on
    device*).
- **Fixed widths:**
  - The waypoint editor is 250 px wide (`waypoints.css:147`).
  - The campsite detail grid has a 110 px label column (`campsite.css:187`).
  - The panel and layer-panel minimum widths are 232 and 220 px (`App.css:101`, `:293`).
  - All fit at 375 px, but there's little margin, and they're tight at 320 px.
- **Form attributes:**
  - Login and register already set `autoComplete`.
  - The trail search could use `enterKeyHint="search"`.

### 5. Viewport height, landscape and overscroll
- **Height:**
  - The map fills `html, body, #root { height: 100% }` (`index.css:18`), and `App.css`
    avoids `100vh`.
  - Nothing uses `dvh`, so when the iOS Safari address bar shows or hides, the map and
    the sheet heights can be measured against the wrong height (*verify on device*).
- **Landscape phone:**
  - At about 390 px tall, peek (132 px) plus the header leaves little map, and full
    leaves a 56 px strip.
  - The sheet snaps don't change with orientation.
- **Overscroll:**
  - `sheet.css` contains overscroll inside the sheet, but the page doesn't.
  - A downward drag at the top of the map page can trigger Chrome's pull-to-refresh, or
    rubber-band the whole page in Safari.
- **The trip plan table:** `PlanBuilder`'s `.plan-days` uses `white-space: nowrap` on
  its numeric columns. Inside a narrow sheet that can push it into horizontal scroll.

### 6. Offline and PWA
- **What's there:** the manifest and the icons are done.
- **No service worker:**
  - The app needs a connection to load at all. On the trail, with no signal, reopening
    the app shows the browser's offline page, even though a hike in progress is safe in
    IndexedDB and could be shown.
- **Constraints for any caching:**
  - The rule "weather is live, never persisted" means API responses must not be cached.
  - The basemap tiles' terms (Stadia, plus the satellite source) mean tiles shouldn't be
    cached either. Only the built app shell should be.
- **Hard-coded colour:** the `theme-color` in `index.html` and in the manifest is a
  hard-coded `#15130f`. That isn't a component, so the token rule doesn't apply, but it
  has to stay in sync with `--bg-base`.

### 7. Testing
- **Frontend tests:** `node --test` runs pure modules only (for example
  `tests/phone.test.ts` checks the snap maths).
- **No browser tests:** there's no Playwright, Puppeteer or Cypress. The TM05-103 checks
  were done by hand.
- **TM05-117:** its real-iPhone pass was never recorded (the notes are a blank
  template). Now that TM05-113 has a live HTTPS deployment, it can be.

## Stories

Sizes map to story points as S = 2, M = 3 and L = 5. Every story keeps the desktop layout
unchanged, and uses theme tokens only (`theme.css` / `theme.ts`).

### M1 (TM05-130). One set of breakpoints, and a tablet layout (M)
**As a mobile user, I want** the layout to switch at the same widths everywhere, with a
sensible layout on tablets and large phones in landscape, **so that** panels never land
in a half-desktop, half-phone state.

**Context:** the `@media` queries in `phone.css`, `components/sheet.css`,
`tracking/tracking.css`, `trails/trails.css:348` (720), `home/home.css:289` (860) and
`profile/profile.css:258` (520); `PHONE_MAX_WIDTH` in `components/snaps.ts`;
`docs/coding-conventions.md`.

- [ ] The breakpoints are defined once in `components/snaps.ts` (phone 640, tablet 1024)
  and documented in `docs/coding-conventions.md`
- [ ] Every `@media` width in `frontend/src` uses a documented breakpoint, and a node test
  fails if a stylesheet uses any other
- [ ] At 641–720 px the trail panel and the campsite panel behave the same way (no
  sheet-less 55% bottom card)
- [ ] At 768–1024 px (iPad portrait), the side panels are sized so the map stays usable,
  checked at 768 and 1024
- [ ] Desktop layout unchanged at 1280 px and up

### M2 (TM05-131). Tap targets, and nothing hidden behind hover (M)
**As a mobile user, I want** every control to be easy to hit with a thumb, and the hints
the desktop shows on hover to be readable by tapping, **so that** I don't mis-tap or miss
information.

**Context:** `phone.css:61` (36 px), header `.nav-link` and `.link-button`, layer-panel
rows (`App.css:147`), close buttons; `title=` hints in `TrailPanel.tsx:83/122/488`,
`AlongMarkers.tsx:112` and `ThreeDControls.tsx:38`; 32 `:hover` rules in 9 stylesheets.

- [ ] Every tappable control on the map page, header, Profile and Discover is at least
  44 × 44 px of hit area on a phone (visual size can stay smaller)
- [ ] The phone.css comment and its value agree
- [ ] Each piece of information now only in a `title=` tooltip can also be reached by tap
  (an info button or an expanding line)
- [ ] `:hover` styles apply only under `@media (hover: hover)`, so nothing stays
  highlighted after a tap
- [ ] Desktop layout unchanged, and hover tooltips still work with a mouse

### M3 (TM05-132). Touch versions of the map hover links (M)
**As a mobile user, I want** to see where a listed campsite, a connecting trail or a
point on the profile sits on the map, **so that** the list and the map stay linked
without a mouse.

**Context:** `campsite/useCampsiteHover.ts`; `trails/TrailPanel.tsx:256`, `:479` and
`:528`; `trails/TrailInsight.tsx:353` (`mousemove` on the selected trail);
`trails/ElevationChart.tsx`.

- [ ] On touch, tapping a campsite row highlights its circle on the map (and pans to it if
  it's off-screen) before opening it, or the row has a separate "show on map" target.
  The interaction is documented in `docs/phone.md`
- [ ] Tapping a connecting trail highlights it on the map
- [ ] Touching the selected trail line on the map moves the elevation cursor to that point
- [ ] The interactions are detected by pointer type (`pointerType === "touch"`), not by
  screen width
- [ ] Tests cover the shared selection and highlight logic
- [ ] Desktop hover behaviour unchanged

### M4 (TM05-133). Forms and the on-screen keyboard (M)
**As a mobile user, I want** typing a search, a trip name, a hike name or a waypoint note
to keep the field in view without the page zooming, **so that** I can enter text
one-handed.

**Context:** `.field input` (`App.css:873`), `TrailSearch.tsx:117/211–222`,
`trails.css:202/521`, `plans.css:140`, `tracking.css:179`, `waypoints.css:147/163`,
`browse.css:42`; `--text-base` is 13 px (`theme.css:206`); the viewport meta in
`index.html`; `components/Sheet.tsx`.

- [ ] On a phone, every text input, select and textarea renders at 16 px or more (a new
  theme token), so iOS doesn't zoom on focus
- [ ] Focusing a field inside a bottom sheet raises the sheet to full, and the field stays
  above the keyboard (`visualViewport`, and `interactive-widget=resizes-content` where
  it's supported)
- [ ] The waypoint editor fits 320 px with no horizontal scroll
- [ ] The trail search shows a "Search" key (`enterKeyHint`)
- [ ] Checked on iPhone Safari and Android Chrome, with the results in the PR
- [ ] Desktop layout unchanged

### M5 (TM05-134). Map screen height, landscape and overscroll (S)
**As a mobile user, I want** the map and its sheets to fit the visible screen as the
browser bars come and go, and in landscape, **so that** nothing hides behind the address
bar and the page never rubber-bands or reloads mid-drag.

**Context:** `index.css:18` (`height: 100%`), `App.css:9`, `components/Sheet.tsx` and
`snaps.ts` (`snapHeights`), `plans/plans.css:63–84` (`.plan-days`), `phone.css`.

- [ ] The app root uses `100dvh`, with a fallback where it isn't supported, and the sheet
  heights follow the visible viewport as the Safari bars show and hide
- [ ] In landscape on a phone (about 390 px tall), peek and full leave a usable map (snap
  heights adapt to the height, not only the width), and a test covers it
- [ ] The map page has `overscroll-behavior: none`, so dragging down on the map never
  triggers pull-to-refresh or page bounce
- [ ] The trip plan table fits the sheet at 375 px without horizontal scroll
- [ ] Desktop layout unchanged

### M6 (TM05-135). Installable offline app shell (M)
**As a mobile user, I want** the app to open from my home screen even with no signal,
**so that** I can get back to a hike in progress, or to what I last viewed, on the trail.

**Context:** no service worker exists; `public/manifest.webmanifest` and the icons are
done (TM05-103); `vite.config.ts`; `tracking/store.ts` (IndexedDB); the rule that weather
and API data are live; basemap tile terms (`docs/basemaps.md`).

- [ ] `vite-plugin-pwa` (generateSW, exact-pinned) precaches only the built app shell (JS,
  CSS, fonts, icons, `index.html`), with `navigateFallback` to `index.html`
- [ ] `/api/*`, map tiles, terrain and satellite imagery are network-only and never
  cached, and a test checks the generated config
- [ ] Offline, the app opens, shows a clear "you're offline" banner, and a hike in
  progress (IndexedDB) still shows and can be stopped and saved for later upload
- [ ] A new deploy is picked up: the user sees "Update available, reload", and a stale
  shell never sticks
- [ ] The existing manifest and icons are reused, and the `theme-color` stays matched to
  `--bg-base`
- [ ] `docs/phone.md` replaces "There is no offline support" with what's cached and what
  isn't
- [ ] Desktop behaviour unchanged, and the dev server isn't affected

### M7 (TM05-136). Mobile QA: Playwright smoke tests and a real-device pass (L)
**As a mobile user, I want** the phone layout tested automatically and on real devices
before each release, **so that** mobile regressions are caught before I hit them on a
trail.

**Context:** there's no browser-test tool in the repo (`frontend/tests` is `node --test`
on pure modules); the TM05-103 checks in `docs/phone.md` were by hand; the TM05-117
checklist in `artifacts/tm05-117/iphone-testing-notes.md` is blank; TM05-113 is now
deployed over HTTPS; CI is `.github/workflows/ci.yml`.

- [ ] `@playwright/test` is added as an exact-pinned dev dependency, with iPhone 13, Pixel
  7 and iPad mini device projects
- [ ] The API is mocked with fixture JSON (no backend or database in the test)
- [ ] Smoke tests cover:
  - no horizontal scroll on every route
  - the map loads
  - opening a trail shows the sheet at half
  - tap and drag snap the sheet
  - inputs compute to 16 px or more
  - the header is clear of the safe area
- [ ] The smoke tests run in CI on every PR, under a minute
- [ ] A real-device pass on iPhone (Safari and home screen) and Android Chrome against the
  deployed URL fills in the TM05-117 checklist, with issues filed as stories
- [ ] `docs/phone.md` lists how to run the mobile tests and the device checklist
- [ ] Desktop layout unchanged (a desktop-viewport smoke test is included)

## Suggested order

1. **M1 first:** the breakpoints everything else uses.
2. **M2, M4 and M5:** independent of each other.
3. **M3**
4. **M6**
5. **M7:** last, so its smoke tests lock in the result. Its real-device pass can run any
   time.

## Jira

Created 2026-10-21 in the TM05 backlog (no sprint), each with the label `mobile`,
assigned to Davis Stapleton, with its AC in the Acceptance Criteria field. Points:
S = 2, M = 3, L = 5. All seven are children of the epic **TM05-129 Mobile Experience**.

| Key | Story | Size | Points |
|---|---|---|---|
| TM05-130 | M1. One set of breakpoints, and a tablet layout | M | 3 |
| TM05-131 | M2. Tap targets, and nothing hidden behind hover | M | 3 |
| TM05-132 | M3. Touch versions of the map hover links | M | 3 |
| TM05-133 | M4. Forms and the on-screen keyboard | M | 3 |
| TM05-134 | M5. Map screen height, landscape and overscroll | S | 2 |
| TM05-135 | M6. Installable offline app shell | M | 3 |
| TM05-136 | M7. Mobile QA: Playwright smoke tests and a real-device pass | L | 5 |

Total: 22 points.

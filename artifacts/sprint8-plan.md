# Sprint 8 plan: Davis Stapleton's stories

Written 2026-10-28, on `main` at `3536fa5`. This is a plan only: no code, commit or Jira changes were made.

## 0. What I found first (read this before anything else)

| Check | Result |
|---|---|
| `git checkout main && git pull` | Already up to date at `3536fa5`. Two uncommitted local changes were left alone: `.env.example` (modified) and `docs/mobile-plan.md` (untracked). |
| `make doctor` | **3 FAILs**, all because Docker isn't running: `docker`, `port 5432` (the database isn't listening) and `database connection` (skipped). Python 3.12.15, the requirements, `.env` (6/6) and GDAL pass. Node is v23.6.0, which passes, but CI uses 22. Nothing was fixed. |
| Davis's Sprint 8 stories in Jira | **TM05-144** "3D toggle on the main map" (2 pts, In Progress) and **TM05-153** "Terrain-driven potential campsites" (5 pts, In Progress). There is also **TM05-159** "CSV Adapter for Employee Records" (Done, **no points**, about `employee_record.py`). It looks like another course's assignment that ended up in this graded sprint; see decision D7. |
| TM05-145 / TM05-146 | **Not in Jira.** Neither key exists. The plans below for "Portable dev environment" and "Deploy CampSite to production" are drafts. Each needs a real story with AC before its first commit, because commit keys must link to a story. |
| TM05-137 / TM05-138 | Both **Done in Sprint 7** (closed 2026-10-28) and **not in Sprint 8**. Neither has a "Remaining work" comment, only the merge summaries. Their follow-ups are covered under §2.5 and decisions D4–D5. |
| Snapshot | The current snapshot is **`dev-data-2026-10-13`** (104 MB). It was taken **before** routing (TM05-119/137) and terrain (TM05-141). It holds no `TrailEdge`, `TrailGraphBuild`, `osm-connectors` roads, `TerrainFacts` or `TerrainZone`. The production database was restored from it, so production has neither the trail graph nor terrain data either. |
| Terrain registry path | `backend/terrain/tools.yml`, not `terrain/tools.yml`. |
| Production | Deployed on Render's free tier (TM05-113), **from Bleron's fork `BleronBalidem/campsite_454`**. The free database **expires about Nov 19, 2026**. |

### Teammates' Sprint 8 stories (checked for dependencies and overlap only)

| Key | Story | Who | Touches |
|---|---|---|---|
| TM05-147 | Cold-air pooling tool | Abdulrahman Shaalan | `terrain/tools.yml`, `mappers.py`, `pipeline.py` `classify()`, `models.py` and a migration, `payload.py`, `api/tiles.py` (zones), the frontend `terrain/*` |
| TM05-148 | Wind exposure tool | Abdulrahman Shaalan | the same as above; probably per-site facts only, with no zones |
| TM05-149 | Cached DEM for the graph build | Bleron Balidemaj | `routing/build.py` (`climb()`, `previous_profiles`), `terrain/dem.py` |
| TM05-150 | Class diagrams | Bleron Balidemaj | `docs/` images only |
| TM05-151 | Viewshed from any point | Sahaj Soni | `pages/Discover.tsx` (the map's long-press/right-click handler), a new API view, `terrain/*` |
| TM05-152 | Terrain along the route profile | Sahaj Soni | `trails/ElevationChart.tsx`, `TrailInsight.tsx`, `TrailPanel.tsx`, `terrain/zones.ts` |

---

## 1. Dependency graph

```
                 dev-data-2026-10-28 snapshot (new; includes trail graph + terrain)
                                  │
   [145 Portable dev env] ────────┼────────► [146 Deploy to production]
      (restores the snapshot)     │             (restores the same snapshot into prod)
                                  │                  ▲
   TM05-149 (Bleron, cached DEM) ─┘ only speeds up   │ cold start: graph load + 512 MB RAM
          the graph rebuild that goes into the snapshot (not blocking)
                                                     │
   TM05-137 follow-up (cold graph load) ─────────────┘ matters mostly in prod (D4)

   TM05-147 cold-air (Abdulrahman) ──zones──┐
   TM05-148 wind (Abdulrahman) ──facts/zone?┼──► [153 Terrain-driven candidates]
   existing pooling-risk + exposure zones ──┘    ("once available": not blocking)

   [144 3D toggle] ── frontend only, no dependencies.
        Shares Discover.tsx with 151 and TrailInsight.tsx with 152 (merge conflicts, not logic)

   TM05-138 follow-up (DOM test runner) ── would also give 144 a component test (D5)
```

**Correcting the premise:** Bleron's TM05-149 changes how fast the graph is **built** (895 s), not how fast it is **loaded cold**. A cold load is 0.93 s per web process, and the first cold route takes 758–821 ms (`docs/routing.md:217,232-235`). The cold load is a separate problem, D4.

---

## 2. Story plans

### 2.1 TM05-144: 3D toggle on the main map (2 pts)

**Already on main**
- All 3D state is local to `frontend/src/trails/TrailInsight.tsx`:
  - `is3D` (:197), `turn3DOn`/`turn3DOff` (:221-232)
  - `play` forces 3D on (:242), and `close()` turns 3D off (:451)
- `ThreeDControls.tsx` is presentational. `terrain3d.ts` provides `enable3D`/`disable3D`, with exaggeration from the theme token `--map-terrain-exaggeration`. `camera.ts` holds the camera rig.
- The terrain DEM source `terrain-dem` is AWS Terrarium tiles, with no API key (`map/layers.ts:242-270`), added on load by `addTerrainLayers`. The comment at :239 ("No 3D terrain") is out of date.
- The floating controls live in `pages/Discover.tsx`:
  - `NavigationControl` bottom-right (:429)
  - `.overlay-left` (ModeSwitcher, LayerPanel) (:562)
  - `<BasemapToggle>` (:697)
- The persistence pattern to copy is `basemap/useBasemap.ts`: localStorage key `campsite.basemap`, wrapped in try/catch.
- Satellite only toggles layer visibility (`SatelliteLayers.tsx:26`) and never calls `setStyle`, so terrain survives a basemap switch.
- `phone.css:40` hides the bottom-right controls while a sheet is open; `:49` lifts `.basemap-toggle` above the sheet.

**Tasks**

| # | Task | AC |
|---|---|---|
| 1 | Lift 3D state into a shared hook `map/useThreeD.ts`. It owns `is3D`, `set3D(on)`, persistence (`campsite.threeD`, try/catch like `useBasemap`) and calls `enable3D`/`disable3D`. | 1, 3, 5 |
| 2 | Add a `ThreeDToggle` button to the floating controls in `Discover.tsx`, styled with theme tokens only and placed next to `BasemapToggle`. | 1 |
| 3 | `TrailInsight` reads and writes the shared hook instead of its own `useState`. `play()` calls `set3D(true)`. `close()` **no longer forces 3D off** when the user turned it on globally. Track whether 3D was turned on by Fly the trail so that closing the panel only reverts that case. | 3 |
| 4 | Re-apply terrain after a style or source reload, and when switching Hiking/Camping modes, because mode switches add and remove layers. Check that a planned route still draws in 3D. | 2 |
| 5 | Phone: keep the toggle visible while a sheet is open, or move it with the basemap toggle (`phone.css`). Make it a 44 px tap target. | 4 |
| 6 | Restore from localStorage on load, after `addTerrainLayers` has added the DEM source. | 5 |
| 7 | Fix the outdated `layers.ts:239` comment, and add a line to the 3D section of the docs (`docs/phone.md` / `docs/terrain.md`). | n/a |

**Files:** `pages/Discover.tsx` (**overlaps TM05-151**, which adds a map context-menu handler in the same file); `trails/TrailInsight.tsx` (**overlaps TM05-152**); `trails/ThreeDControls.tsx`; a new `map/useThreeD.ts` and `map/ThreeDToggle.tsx`; `phone.css`; `basemap/basemap.css` or a new CSS file; `theme.css` only if a new token is needed.

**HUMAN:** optional. After the PR is up, open the deployed site or `make dev-phone` on a real iPhone and check the toggle with a sheet open (about 5 min). The AC only says "phone layouts", so a headless 390×844 check is enough evidence.

**Tests**
- Unit (`node --test`): the pure parts go in a `threeD.ts` module, tested in `frontend/tests/threeD.test.ts`:
  - storage read/write with throwing storage
  - the "who turned 3D on" revert logic for `close()`
- Headless browser, screenshots into `artifacts/tm05-144/` (the same approach as TM05-138):
  - toggle at 1440×900 and 390×844, with and without the trail panel
  - both basemaps and both modes
  - with a planned route
  - reload keeps the state
- By hand: the optional iPhone check.

**Risks**
- `close()` behaviour changes, and Fly the trail could leave the camera pitched. Mitigation: unit-test the revert rules, and add a headless check of open, fly, close.
- Mode switches may rebuild layers and drop terrain. Quick check first: switch modes with 3D on in the dev server.
- Merge conflicts with Sahaj in `Discover.tsx`/`TrailInsight.tsx`. Mitigation: merge 144 first. It is small, so tell Sahaj when it lands.

**Size:** about 3–4 hours of agent time. **Unattended in Claude Code: yes** (frontend only, no secrets), apart from the optional iPhone check.

---

### 2.2 TM05-153: Terrain-driven potential campsites (5 pts)

**Already on main** (`backend/planning/candidates.py`, `candidates.yml`, `docs/candidates.md`)
- `sample_points()` (:87): a station every 200 m, with offsets of 60–1000 m.
- `find_candidates()` (:315) runs the hard filters in `FILTERS` order (:71):
  - `public_land`
  - `trail`/`water` setbacks of 45.72 m
  - `pooling` (the `pooling-risk` zone, only if `terrain_checked()`)
  - `elevation` (the DEC 4000/3500 ft limits)
  - `terrain`/`slope` (≤ 5°)
- Ranking:
  - keep the flattest survivor per station, at most 60
  - score each with `score_location(stored_only=True)`
  - `spread()` keeps candidates ≥ 805 m apart, at most 8
- The payload's `terrain` is `{pooling: None, shelter: "exposed"|None, water_view: None}` (:487). The only terrain lookup is `in_zone("exposure")` (:427).
- The cache (`TrailCandidates`, 30 days) is keyed on the config digest, the scoring digest and `terrain_digest()`.
- Frontend: `trails/candidates.ts`, `TrailPanel.tsx:605-630` (`TerrainChips`), `AlongMarkers.tsx`.
- Tests: `tests/test_candidates.py` and `frontend/tests/candidates.test.ts`.
- Terrain storage: `TerrainFacts` exists **only for real campsites**. `TerrainZone` polygons exist only for `pooling-risk` (TWI ≥ 12.5) and `exposure` (DEV ≥ 1.0). **Rasters are never stored**, so a candidate point today can only be tested for "inside a high-risk zone or not".

**The key design problem:** the AC wants ranking by pooling, shelter, cold-air, wind and view. Candidate points have none of those values except two yes/no zone tests. See decision D6. The recommended approach:
- The terrain pipeline writes **graded zone classes** (for example pooling low/med/high and shelter sheltered/moderate/exposed), still as polygons. That keeps the rule "store derived results, not rasters", and the data works in production.
- Candidates read the class with `in_zone`-style lookups.
- View becomes a cheap proxy (the DEV high-ground zone), labelled as such. A per-candidate viewshed is too expensive.

**Tasks**

| # | Task | AC |
|---|---|---|
| 0 | **Precheck:** start Docker, confirm the local database has an Adirondacks `TerrainRun` and zones, and record the "before" candidates for 3 trails (for example Northville-Placid and two of the `prewarm` demo trails) into `artifacts/tm05-153/before.json`. | 4 |
| 1 | Pipeline: extend the zone output with graded classes for `pooling` and `shelter` (and a `high-ground` zone for the view proxy). Use the thresholds already in `tools.yml` `classify:`. | 1 |
| 2 | Add `terrain_class_at(points, layer)` in `candidates.py`: one batched `ST_Intersects` per layer instead of one per point. | 1 |
| 3 | Add a `ranking:` block to `candidates.yml` with weights for `pooling`, `shelter`, `cold_air`, `wind` and `view`, plus per-class scores. Any layer that has no zones counts as weight 0 and "not available". This is how cold-air and wind arrive "once available" without blocking on TM05-147/148. | 1 |
| 4 | Change only the ranking stage: `rank = score + Σ weight × class score`. Use it in place of "flattest per station", and in `spread()`. **`FILTERS` order and the filter code are untouched.** | 1, 2 |
| 5 | Give each candidate `reasons[]` (for example "sheltered (DEV −0.6)", "dry ground", "high ground: likely view") and fill `terrain` from real classes. | 3 |
| 6 | Frontend: show the reasons in the list row (`TrailPanel.tsx` candidate rows) and the `AlongMarkers` popup, using theme tokens only. | 3 |
| 7 | Cache: `terrain_digest()` must include the new zone classes and the ranking config. Rebuild candidates with `make prewarm`. | n/a |
| 8 | Record the "after" results for the same 3 trails in `artifacts/tm05-153/after.json`, with a short comparison (kept, dropped, the reasons) in `artifacts/tm05-153/README.md` or a run report. | 4 |
| 9 | Docs: `docs/candidates.md` gets a ranking section; `docs/terrain-analysis.md` gets the new zone classes. | n/a |

**Files:**
- `backend/planning/candidates.py`, `candidates.yml`
- `backend/terrain/pipeline.py`, `mappers.py`, `tools.yml` (`classify:`) — **overlaps TM05-147/148**, which add tools and classifiers in the same files
- `backend/api/tiles.py`, only if the new classes need serving (probably not)
- `frontend/src/trails/candidates.ts`, `TrailPanel.tsx` (**overlaps TM05-152**), `AlongMarkers.tsx`
- `tests/test_candidates.py`, `frontend/tests/candidates.test.ts`
- the docs listed in task 9

**HUMAN**
- Start Docker Desktop before batch 1. Today's `make doctor` fails without it.
- Agree with Abdulrahman on the zone layer names and classes his tools will write (for example `cold-air` low/med/high), so they plug into the `ranking:` block. This is a 5-minute message before either of you edits `pipeline.py`.

**Tests**
- Unit (pytest):
  - the ranking maths with fixed classes
  - missing layers fall back to "not available" and weight 0
  - reasons are generated
  - **unchanged legal filters**: the existing filter tests (`test_candidates.py:164-232`) pass untouched, plus a new test that a high-ranked point failing a setback or public-land check is still rejected
- Data (`pytest -m data`): the candidates for one trail have no illegal points.
- Frontend: `node --test` on the reasons formatting.
- Headless: the candidate list and popup show the reasons.

**Risks**
- *Graded zones grow the database and the vector tiles.* Quick check: count the polygons from one local run. Mitigation: simplify the geometry, or keep only the classes that matter (high and medium).
- *The ranking change makes results worse on some trails.* Mitigation: the before/after artifact on 3 trails, with weights kept in config so tuning needs no code.
- *Conflicts with Abdulrahman in `pipeline.py`/`tools.yml`.* Mitigation: whoever merges second rebases. Keep this story's pipeline change small and separate (zone classes only).

**Size:** about 1–1.5 days of agent time. **Unattended: mostly**, once Docker is up and the local terrain run exists. A slow `make terrain` re-run takes 98 s, or about 12 min fresh.

---

### 2.3 "Portable dev environment" (5 pts). DRAFT: there is no Jira story (TM05-145 doesn't exist)

**Already on main**
- `docs/setup.md`: macOS, WSL2 and Linux flows.
- `make setup` / `restore` / `doctor` / `dev`.
- `scripts/ensure_env.py` writes `.env` with a random `SECRET_KEY`.
- `docker-compose.yml` runs `postgis/postgis:16-3.4`. CI uses the same image.
- `SNAPSHOT_URL` is at `Makefile:29`.
- There is **no `.devcontainer`, Codespaces config or prebuild.**

**Draft AC (put it in Jira before starting)**
- A teammate can open a GitHub Codespace (or a local VS Code devcontainer) and, without installing anything, get `make doctor` all PASS and the app on the forwarded ports with real data.
- A new snapshot includes the trail graph and terrain facts and zones.
- `docs/setup.md` documents the path.
- A teammate verifies it on their machine.

**Tasks**
1. Add `.devcontainer/devcontainer.json` and `.devcontainer/docker-compose.yml`:
   - an app container (Python 3.12, Node 22 from `.nvmrc`, GDAL/GEOS from apt, as in the `backend/Dockerfile`)
   - a `db` service on `postgis/postgis:16-3.4`
2. `postCreateCommand`: `make setup && make restore` (the restore is about 15 s plus a 110 MB download).
3. Forward ports 8000 and 5173.
4. Make `ensure_env.py` aware of the devcontainer: database host `db`, and no Homebrew GDAL paths.
5. `CORS_ALLOWED_ORIGINS`/`CSRF` for Codespaces' `*.app.github.dev` URLs, or proxy `/api` through Vite so CORS doesn't apply. The Vite proxy is the simpler fix.
6. `doctor.py`: recognise the devcontainer, and check `db:5432` instead of Docker Desktop.
7. **New snapshot `dev-data-2026-10-28`:**
   - locally: `ingest osm-connectors`, `build_trail_graph adirondacks`, `make terrain`, `enrich`
   - then `make dump` and confirm that `TrailEdge`, `TrailGraphBuild` and the terrain tables are in it
   - update `SNAPSHOT_URL` and `docs/data-status.md`
8. Docs: a Codespaces section in `docs/setup.md`, plus the fixes to stale text (for example `deployment.md:171`, which still says Crawford Notch).

**Files:**
- new `.devcontainer/*`
- `scripts/ensure_env.py`, `scripts/doctor.py`
- `Makefile` (`SNAPSHOT_URL`)
- `frontend/vite.config.ts` (proxy only — keep `optimizeDeps.exclude: ['maplibre-gl']`)
- `docs/setup.md`, `docs/data-status.md`
- No overlap with teammates, except that Bleron owns the Docker side, so get his review.

**HUMAN**
- Before you start: create the Jira story with this AC.
- When the dump is ready: **publish the release** with `gh release create dev-data-2026-10-28 …`. It is outward-facing, so you approve it. Check the dump has no personal tables first; `make dump` already excludes `PERSONAL_TABLES` data.
- After the PR is up: **a teammate opens the Codespace** and reports `make doctor` and a screenshot. Bleron is the best choice, since he owns Docker and infrastructure. This is required evidence for "portable".
- Check your Codespaces quota. Free accounts get 120 core-hours a month, and a 4-core machine uses that up in about 30 hours.

**Tests**
- Unit: pytest for the new `ensure_env.py`/`doctor.py` branches (devcontainer detection).
- CI: optionally, a job that builds the devcontainer image (`devcontainers/ci`).
- By hand: the teammate's Codespace run.
- Data: `pytest -m data` against the restored new snapshot.

**Risks**
- *Snapshot size:* 104 MB today, plus 92,663 edges with samples, plus zones. Quick check: the `make dump` size. The GitHub release asset limit is 2 GB, so this is fine.
- *GDAL versions in Codespaces differ from macOS.* Mitigation: use the same apt packages as the `backend/Dockerfile`, which is already proven on Render.
- *The terrain run needs 2.58 GB of DEM tiles and about 1.3 GB of RAM.* That doesn't matter for the Codespace, because terrain ships in the snapshot; only you rebuild it.

**Size:** about 1 day, including the snapshot rebuild (osm-connectors 14 min, graph about 15 min, terrain about 12 min). **Unattended:** the devcontainer and scripts, yes. Publishing the release and the teammate check are HUMAN.

---

### 2.4 "Deploy CampSite to production" (8 pts). DRAFT: there is no Jira story (TM05-146 doesn't exist)

**Already on main (TM05-113)**
- `render.yaml`:
  - free Postgres 16 `campsite-db`
  - the Docker API `campsite-api-70v0.onrender.com` (`backend/Dockerfile`: migrate, then gunicorn with 2 workers, timeout 120)
  - the static site `campsite-web-tt5e.onrender.com`
- PostGIS was enabled by hand, and the data was a manual `pg_restore` of 10-13 (329 MB of 1 GB).
- `scripts/smoke_test.sh` passed 13/13.
- Limitations in `docs/deployment.md:61-70`:
  - the database expires about Nov 19
  - the API sleeps after 15 min idle
  - no backups or monitoring
- **It deploys from Bleron's fork**, not `dtstaple/campsite_454`.

**Draft AC (put it in Jira before starting)**
- Production serves the current app from `dtstaple/campsite_454` `main`, with the new snapshot (routing and terrain working).
- The database won't expire during the course.
- A first route request is under N s after a wake.
- Backups and uptime monitoring are in place.
- The smoke test passes against production.
- `docs/deployment.md` is updated, with the costs.

**Tasks**
1. Point Render at `dtstaple/campsite_454` (Blueprint sync from the main repo), or document why the fork stays.
2. Database plan (D3): upgrade or recreate before Nov 19. Add `CREATE EXTENSION postgis` to a migration or a release command, so it's no longer a manual step.
3. Restore `dev-data-2026-10-28` into production. Turn the manual `pg_restore` filter steps (`deployment.md:93-116`) into `scripts/restore_prod.sh`, which reads `DATABASE_URL` from the environment.
4. Cold start:
   - load the routing graph at worker boot (gunicorn `--preload`, or an `AppConfig.ready` warm-up guarded to web only)
   - measure memory with 92,663 edges × 2 workers inside **512 MB** (consider `--workers 1 --threads 4`)
   - run `make prewarm` against production so candidates are cached
5. Health and monitoring: a free uptime monitor hitting `/api/health/` (it also keeps the API awake; check Render's terms), and Django error logging. Sentry free is optional.
6. Backups: a scheduled `pg_dump` (a GitHub Action on a cron, storing an encrypted artifact), or the paid plan's backups.
7. Extend the smoke test with routing, candidates and terrain tiles. Run it against production.
8. Docs: update the cost table, the limitations and the env var table in `docs/deployment.md`.

**Files:**
- `render.yaml`, `backend/Dockerfile`
- a new migration enabling PostGIS (in `geodata`, or an existing app's initial migration)
- `backend/routing/service.py` / `apps.py` (the warm-up)
- `scripts/restore_prod.sh`, `scripts/smoke_test.sh`
- `.github/workflows/` (backup cron)
- `docs/deployment.md`
- **Overlap:** Bleron owns deployment config, so co-ordinate on `render.yaml` and the `Dockerfile`. `routing/service.py` is near TM05-149's `routing/build.py`, but they don't conflict.

**HUMAN** (these are most of the story)
- **Before batch 4:** access to the Render workspace (Bleron owns the services and the fork). Either he adds you, or he connects `dtstaple/campsite_454`.
- **Before Nov 19:** decide on the database tier (D3). If paid, add a payment method in Render.
- **During the restore:** copy the production **External Database URL** from the Render dashboard into your local shell (`export DATABASE_URL=…`). Never paste it into chat or commit it. Then run `scripts/restore_prod.sh`.
- **Env vars:** in the Render dashboard, set `CORS_ALLOWED_ORIGINS`, `CSRF_TRUSTED_ORIGINS`, `VITE_API_BASE_URL` and `VITE_MAP_STYLE_URL` (the `sync:false` ones).
- **Monitoring:** sign up for the uptime monitor (for example UptimeRobot or Better Stack free), and optionally Sentry. If you use Sentry, paste the DSN into Render.
- **Stadia:** confirm the production domain is still in Stadia's domain authentication, since a new domain would need adding.
- **After the deploy:** a real iPhone pass on the production URL (route, candidates, 3D).

**Tests**
- Unit: pytest for the warm-up hook (that it loads once), and for the PostGIS migration with `CREATE EXTENSION IF NOT EXISTS`.
- Smoke: `scripts/smoke_test.sh <prod url>`.
- Measured by hand:
  - wake time
  - first-route time
  - memory (Render metrics)
  - one restore from backup into a scratch database, to prove the backup works

**Risks**
- *512 MB RAM:* two workers each holding the graph could cause an out-of-memory crash. Quick check first: measure the RSS of a local `runserver` after `region_graph()`, then multiply by the number of workers.
- *Losing accounts on re-restore:* the snapshot has no accounts or saved items. Mitigation: dump `PERSONAL_TABLES` from production first, and restore them after.
- *The fork and access problem blocks everything.* Mitigation: resolve it with Bleron at the start of the sprint.
- *Cost creep.* Mitigation: put the costs in the docs, and choose the cheapest tier that doesn't expire.

**Size:** about 1.5–2 days, but **mostly blocked on HUMAN steps**. **Unattended:** only the scripts, migration, warm-up and docs. The deploy itself is attended.

---

### 2.5 TM05-137 / TM05-138 follow-ups (not in Sprint 8)

These stories are Done in Sprint 7. If you want the follow-ups, they need **new Sprint 8 stories**, or they can be folded into others:
- **Cold graph load (137):** the real pain is production. A sleeping free API wakes in about a minute, then the first route takes about 0.8 s. Fold the warm-up into the Deploy story (§2.4 task 4). See D4.
- **DOM component test (138):** add a DOM test runner, plus a real `HikePanel` component test that catches the overlap regression. About 2–3 hours of agent time, unattended. The same runner would give TM05-144 a component test. See D5.

---

## 3. Recommended order (Claude Code batches)

**HUMAN checkpoint 0 (before anything):**
- (a) Start Docker Desktop and re-run `make doctor` until it's all PASS.
- (b) Make decisions D1–D7.
- (c) Create the Jira stories for the dev environment and production deploy (and the 137/138 follow-ups if wanted), with AC, points and Sprint 8, then move them To Do → In Progress.
- (d) Message Bleron about Render access and the fork. Message Abdulrahman about zone layer names.

**Batch 1 (unattended): TM05-144 3D toggle**
- Branch `TM05-144-main-map-3d`: tasks 1–7, the gate, headless screenshots, PR.
- In parallel, if D5 is "yes": a DOM test runner and the hike panel component test (the 138 follow-up).

**HUMAN checkpoint 1:** review and merge 144, so Sahaj can rebase TM05-151/152 on it. Optionally do the iPhone check.

**Batch 2 (unattended): dev environment, part 1, plus the 153 baseline**
- `.devcontainer`, the `ensure_env`/`doctor` changes, the Vite proxy, docs.
- Rebuild the trail graph and terrain locally, then `make dump`.
- TM05-153 task 0: the "before" numbers on 3 trails. This has to come before any ranking change.

**HUMAN checkpoint 2:**
- Approve and run `gh release create dev-data-2026-10-28`.
- A teammate (Bleron) opens the Codespace and verifies it.
- Merge the dev-environment PR.

**Batch 3 (unattended): TM05-153 terrain-driven candidates**
- Tasks 1–9, PR.
- Best started **after TM05-147 merges** (or at least after you've agreed zone names), so its cold-air zones plug straight in. If it hasn't merged by about day 3, go ahead: the config treats missing layers as "not available".

**HUMAN checkpoint 3:** review the before/after artifact (whether the weights look right). Merge.

**Batch 4 (attended): production deploy**
- *Unattended part first:* the PostGIS migration, the graph warm-up, `restore_prod.sh`, the smoke test additions, the backup workflow, docs.
- **HUMAN:**
  - Render access and repo switch
  - the database tier and payment
  - the production `DATABASE_URL` in your shell
  - dashboard env vars
  - the monitor sign-up
  - running the restore
  - the iPhone pass on production
- **Must finish before about Nov 19** (the free database expires). The sprint ends Nov 4, so it fits.

**Wait-fors**
- 153 waits loosely on TM05-147 (and 148). It is not blocking.
- 146 waits on the new snapshot from the dev-environment story, and on Bleron for Render access.
- Nothing waits on TM05-149. It only speeds up your graph rebuild in batch 2. If it merges first, your rebuild is about 650 s faster.

---

## 4. Decisions to make

| # | Decision | Options | Recommendation |
|---|---|---|---|
| D1 | Dev database host for the portable dev environment | (a) PostGIS **inside the devcontainer** (a compose `db` service); (b) a shared hosted dev database (Neon or Supabase free, both with PostGIS); (c) a Render free database | **(a).** It needs no account and no secret, it's the same image as CI, and nobody can overwrite anyone else's data. A shared dev database means a shared `DATABASE_URL` secret, and the free tiers are about 0.5 GB, which is tight once the graph and terrain are added. |
| D2 | Codespace start-up | (a) **restore on first start** (`postCreateCommand`); (b) a prebuild that includes the restored database; (c) a manual `make restore` | **(a).** The restore is about 15 s plus 110 MB, so a prebuild saves little and costs storage and quota. |
| D3 | Production database tier (free expires about Nov 19) | (a) a Render paid Postgres (about $6–7 a month for the smallest tier; check current pricing); (b) recreate a free database every 30 days with `restore_prod.sh` (loses accounts unless they're dumped first); (c) move the database to Neon free (0.5 GB, may not fit) | **(a) until the course ends**, if the team agrees to the cost. Otherwise **(b)**, with the scripted restore and a dump of the personal tables. |
| D4 | TM05-137 cold-load AC | (a) leave 137 Done, and fold a graph warm-up at boot into the Deploy story; (b) new story "fast cold graph load" (cache the pickled graph, under 0.3 s); (c) reword it as "warm routing" in a new story | **(a).** 0.93 s is already fine locally. The real cost is a production cold start, which the Deploy story fixes. Editing a Done story's AC after the sprint closed looks bad to the grader. |
| D5 | TM05-138 DOM test runner | (a) **Vitest + jsdom + @testing-library/react**, only for `*.dom.test.tsx`, keeping `node --test` for the pure tests; (b) Vitest + happy-dom (faster, less complete); (c) Playwright component tests (heavier, needs browsers in CI) | **(a).** It shares Vite's config and is the most common setup. Pin exact versions. |
| D6 | How 153 gets terrain values at candidate points | (a) only the existing yes/no zones (cheap, but too little to rank on); (b) **graded zone classes written by the pipeline** (works in production, stores derived results); (c) sampling the DEM on demand at candidate points (needs the 2.58 GB DEM cache, which production doesn't have) | **(b)**, with the view as a high-ground proxy, labelled. |
| D7 | TM05-159 "CSV Adapter for Employee Records" in Sprint 8 | (a) move it out of the TM05 sprint (it isn't CampSite work); (b) give it points and keep it; (c) leave it | **(a).** It has no points and is off-topic in a graded sprint. Moving it is your call, since this plan made no Jira changes. |
| D8 | Production repo | (a) switch Render to `dtstaple/campsite_454`; (b) keep Bleron's fork and sync it | **(a)**, so the graded repo is the one deployed. It needs Bleron. |

**Needed before batch 1 can start:** only D5 (whether the DOM runner goes into batch 1), plus Docker running. Batch 1 is TM05-144, which needs no other decision.
**Needed before batch 2:** D1, D2, and the dev-environment Jira story. **Before batch 3:** D6. **Before batch 4:** D3, D4, D8.

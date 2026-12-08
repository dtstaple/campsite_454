# 1. Team Items

**Team 5 — CampSite.** Davis Stapleton, Bleron Balidemaj, Abdulrahman Shaalan and
Sahaj Soni.

CampSite finds and scores backcountry campsites. A location gets a number from 0 to 100,
and with it the reason for the number, factor by factor: how far the water is, how steep
the ground is, whether the land is legal to camp on, how far the nearest trail is, what
the weather will do. The live app covers three regions with 1,500 mapped campsites, and
the whole dataset fits in 1.36 GB.

---

## 1.1 Analysis and Design

Five design decisions changed during the project. Each one is given below with what it
replaced, why it changed, and what it changed in the code that shipped.

### The use cases did not change; everything under them did

![Use case diagram](img/use-case.png)

The use case model held up from Sprint 1 to the end: find campsites, see why a site scored
what it did, plan a trip across several nights, save what you found. Nothing below was
driven by a change in what users wanted. Every design change below came from meeting these
same use cases against real data rather than against an assumption about it.

### 1. One adapter framework replaced a script per source

**Before.** The first design had a hand-written fetch script per data source, each
fetching fresh on every map load. Four sources meant four scripts that each solved
projection, deduplication and error handling in their own way.

**Why it changed.** By Sprint 2 the duplication was obvious and the differences between
the scripts were accidental rather than meaningful. Worse, nothing recorded where a row
came from, so a bad ingest could not be traced or undone.

**What it changed in the implementation.** `backend/pipeline/adapters/base.py` defines one
abstract base class. A source declares four attributes and implements two methods,
`fetch(aoi)` and `normalize(raw)`. Everything shared — reprojection to EPSG:4326, geometry
validation and repair, single-to-multi promotion, batching, an idempotent upsert keyed on
`(source, source_id)`, and an `IngestRun` provenance row opened before the fetch and
closed after the load — lives on the base class and exists once.

Nine adapters now run on that framework: RIDB campsites, four OpenStreetMap layers
(trails, campsites, landmarks, routes), two USGS NHD water layers, and PAD-US land. Adding
a source requires no change to the framework, the registry or the management command, and
a test in `tests/test_pipeline_adapters.py` defines a throwaway adapter inside the test
file to prove it. Re-running an ingest updates rows instead of duplicating them, which is
what made a weekly data refresh safe to run at all.

### 2. Store the answer, not the source data

**Before.** The original plan treated all geographic data the same way: fetch it, store
it, query it.

**Why it changed.** Elevation data broke that assumption in Sprint 7. The USGS 3DEP
elevation rasters for one region are gigabytes of imagery. The thing CampSite actually
needs from them is the slope at a campsite — a single number. Storing the pixels to
compute one number per site would have made the database an order of magnitude larger and
the deployment impossible on a student budget.

**What it changed in the implementation.** Data now takes one of three routes, and which
route it takes is a property of the data:

![System architecture](img/architecture.png)

- **Vector reference data is fetched once and persisted.** Campsites, trails, water and
  land boundaries go through an adapter into PostGIS and stay there.
- **Raster and imagery data is read on demand for a specific area, and only the answer is
  cached.** Slope, shelter, drainage, view: the computation runs over the elevation tiles
  for the area asked about, the result is written to the `analysis` cache with its
  provenance, and the pixels are discarded.
- **Weather is live, with a short cache, and is never persisted.** A forecast that is
  stored is a forecast that is wrong.

This is the single most consequential decision in the project. It is why the entire
deployed dataset is 1.36 GB rather than hundreds, why the app restores onto a 1 GB
database instance, and why terrain analysis could be added in Sprint 8 without changing
the storage design at all.

### 3. The scoring model stayed transparent, and gained a legal gate

**Before.** The proposal described a weighted score. It did not separate "this is a good
place to camp" from "you are allowed to camp here", and it had no way to express a hard
stop.

**Why it changed.** Testing against real PAD-US boundaries in Sprint 5 produced sites that
scored well on every physical measure and sat on land where camping is forbidden. A
weighted mean cannot express that, because a high enough score on the other factors will
always outvote one low factor.

**What it changed in the implementation.** The model stayed a transparent weighted mean —
deliberately not a learned model, because the product promise is that every number can be
explained — and grew two things around it. A factor can return a **cap**, which clamps the
total no matter what the other factors say, so land marked closed scores zero and holds
the whole site at zero. And the output now carries `suitability_score`, the same weighted
mean with legality excluded, alongside `legal_status`. A user sees "good site, you may not
camp here" as two separate facts rather than one muddled number.

Each factor is its own class with an `evaluate()` method, registered into a lookup by key.
The engine iterates the configured factors and calls `evaluate()` on each, so which
factors run is configuration rather than code. That is how the three terrain factors were
added in Sprint 8 with no change to the engine, and how per-user factor weights work: the
user's weights decide the set the engine iterates.

![Class diagram](img/class-diagram.png)

### 4. Terrain tools became a registry instead of code

**Before.** The first terrain work, slope, was a function. The second, drainage, started
as a second function that copied most of the first.

**Why it changed.** By Sprint 8 there were six terrain measures planned — slope, cold-air
pooling, wind shelter, drainage, view, sun hours — and each one needed the same scaffolding
around it: the right elevation grid, tiling with an overlap wide enough for its
neighbourhood, somewhere to put per-campsite values, somewhere to put classified zones.

**What it changed in the implementation.** `backend/terrain/tools.yml` is a registry. A
terrain tool is a YAML entry naming its grid, its neighbourhood and its thresholds, plus a
mapper only if the output shape is new. `make terrain REGION=<region>` runs every tool
over that region's elevation model and writes two kinds of output: per-campsite facts, and
classified zones served as vector tiles. The thresholds that decide whether ground is
"sheltered" or "exposed" are in that file, under version control, instead of being
literals inside six near-identical functions.

### 5. Deployment moved into the repository

**Before.** Environment setup was a page of instructions, and each member's machine
differed.

**Why it changed.** Three of the four of us lost time in the first month to GDAL and
PostGIS installation differences across macOS and Windows, and the onboarding doc could
not keep up.

**What it changed in the implementation.** The database runs in Docker as
`campsite_db` (PostgreSQL 16 + PostGIS 3.4), a dev container pins Python 3.12 and Node 22
to the same versions CI uses, `make doctor` checks a machine and names what is wrong, and
`render.yaml` describes the whole deployed stack — database, API and static site — as a
blueprint. The Sprint 12 deployment was a consequence of this: standing the live
environment up from scratch took one evening rather than a week, because the description
of it was already in the repository.

![Sprint timeline](img/timeline.png)

### How a score reaches the screen

The request path is the design decisions above, in order: stored vector data is queried in
metres, cached analyses answer for the terrain factors, weather is fetched live, and the
engine combines what it has into a score plus the reasons for it.

![Sequence diagram](img/sequence.png)

---

## 1.2 Story Metrics

All metrics are per sprint, for the whole team. Pulled from the TM05 Jira project on
2026-12-07.

| | |
|---|---|
| Total Stories Complete | 141 |
| Total Stories Rolled | 0 |
| Average Stories Complete | 11.75 |
| Average Stories Rolled | 0.00 |

| Sprint | Stories completed | Rolled over |
|---|---|---|
| 1 | 5 | 0 |
| 2 | 8 | 0 |
| 3 | 13 | 0 |
| 4 | 24 | 0 |
| 5 | 30 | 0 |
| 6 | 10 | 0 |
| 7 | 14 | 0 |
| 8 | 9 | 0 |
| 9 | 9 | 0 |
| 10 | 6 | 0 |
| 11 | 0 | 0 |
| 12 | 11 | 0 |
| **Total** | **139 in sprints, plus 2 outside** | **0** |

By member:

| Member | Stories completed | Stories rolled |
|---|---|---|
| Davis Stapleton | 81 | 0 |
| Abdulrahman Shaalan | 22 | 0 |
| Bleron Balidemaj | 20 | 0 |
| Sahaj Soni | 18 | 0 |
| **Team** | **141** | **0** |

**Three things this table needs said plainly.**

**Sprint 11 is zero because no Sprint 11 was opened.** The board runs eleven sprints,
numbered 1 to 10 and 12. The window from 18 November to 2 December covered the
Thanksgiving break and no sprint was started for it. Averages above are over twelve sprint
slots, counting that empty one, which is the conservative reading. Over the eleven sprints
that actually ran, the average completed is 12.82.

**The two stories outside any sprint** are TM05-1 and TM05-41: the Jira space setup, done
before Sprint 1 opened, and a tooling fix. They are Done and counted in the 141 total but
appear in no sprint row.

**The rollover count is zero because of how we closed sprints, not because nothing ever
slipped.** No story in this project carries two sprint values in its Jira sprint field,
which is the trace a rollover leaves. When work did not finish inside a sprint, we closed
the part that was done and cut a new story for the remainder rather than dragging the
original forward. Both readings are visible in the data: the sprint-to-sprint story counts
swing from 30 down to 6, which is where the unfinished work shows up.

---

## 1.3 Team Hours Logged

All metrics are for the entire team combined. From the Jira worklog API on 2026-12-07.

| | |
|---|---|
| Total Logged | 206.95 |
| Average hours per Sprint | 17.25 |

| Sprint | Davis | Bleron | Abdulrahman | Sahaj | Team |
|---|---|---|---|---|---|
| 1 | 5.92 | 3.00 | 4.00 | 4.00 | 16.92 |
| 2 | 9.50 | 3.00 | 4.50 | 2.00 | 19.00 |
| 3 | 11.00 | 4.00 | 4.00 | 3.50 | 22.50 |
| 4 | 8.25 | 2.00 | 5.50 | 3.50 | 19.25 |
| 5 | 6.92 | 4.00 | 7.00 | 2.00 | 19.92 |
| 6 | 5.83 | 2.03 | 6.00 | 5.00 | 18.87 |
| 7 | 6.00 | 2.00 | 5.00 | 2.00 | 15.00 |
| 8 | 5.00 | 2.00 | 5.00 | 3.50 | 15.50 |
| 9 | 5.00 | 4.00 | 6.00 | 3.50 | 18.50 |
| 10 | 5.00 | 2.00 | 3.00 | 2.50 | 12.50 |
| 11 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 |
| 12 | 14.00 | 4.00 | 5.50 | 5.50 | 29.00 |
| **Total** | **82.42** | **32.03** | **55.50** | **37.00** | **206.95** |
| **Average per sprint** | **6.87** | **2.67** | **4.62** | **3.08** | **17.25** |

Alongside the hours, non-merge commits per member over the whole project: Davis 218,
Abdulrahman 43, Bleron 38, Sahaj 36 — 335 in total, across 482 commits on `main` including
merges.

The hours are flattest in the middle of the term and heaviest at both ends, which matches
what the work was. Sprints 2 and 3 are the schema, the pipeline framework and the first
real ingests, where a wrong decision would have been expensive to undo. Sprint 12 is the
demo environment, the poster and the report. Sprint 11 is the Thanksgiving break, with no
sprint open and nothing logged.

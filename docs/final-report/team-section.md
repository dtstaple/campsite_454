# 1. Team Items

**Team 5 — CampSite.** Davis Stapleton, Bleron Balidemaj, Abdulrahman Shaalan, Sahaj Soni.

CampSite scores backcountry campsites 0–100 and shows the reason for the score factor by
factor: distance to water, terrain slope, trail access, land cover, legal camping status,
weather. Live app: three regions, 1,500 mapped campsites, 1.36 GB of data.

---

## 1.1 Analysis and Design

Five design changes during the project. Each row gives what it replaced, why it changed,
and what it changed in the code that shipped.

| # | Design change | What it replaced, and why | Impact on the final implementation |
|---|---|---|---|
| 1 | **One adapter framework for every data source** | A hand-written fetch script per source, fetching fresh on every map load. By Sprint 2 the four scripts each solved projection, deduplication and error handling their own way, and nothing recorded where a row came from. | `pipeline/adapters/base.py` is one abstract base class. A source declares 4 attributes and writes 2 methods (`fetch`, `normalize`). Reprojection, geometry repair, batching, idempotent upsert on `(source, source_id)` and `IngestRun` provenance live on the base class. **9 adapters** run on it; adding one needs no framework change. |
| 2 | **Store the computed answer, not the source data** | The original plan stored all geographic data. USGS 3DEP elevation rasters are gigabytes per region; the slope at a campsite is one number. Storing pixels would have made deployment impossible on a student budget. | Three routes by data type: vectors persisted once; rasters read on demand with only the answer cached in `analysis` and the pixels discarded; weather live and never stored. **Deployed dataset is 1.36 GB**, restores onto a 1 GB instance, and terrain analysis was added in Sprint 8 with no storage change. |
| 3 | **A legal gate and a separate suitability score** | A plain weighted mean. Testing against real PAD-US boundaries in Sprint 5 produced sites scoring well on every physical measure that sat on land where camping is forbidden — a high enough score elsewhere always outvotes one low factor. | A factor can return a **cap** that clamps the total regardless of the other factors. Output now carries `suitability_score` (the mean without legality) alongside `legal_status`, so "good site, not allowed" reads as two facts. The model stayed a transparent weighted mean, not a learned one, so every number stays explainable. |
| 4 | **Terrain tools as a registry, not code** | Slope was a function; drainage started as a second function copying most of the first. Six terrain measures were planned, each needing the same grid, tiling and output scaffolding. | `terrain/tools.yml` is a registry: a tool is a YAML entry naming its grid, neighbourhood and thresholds. `make terrain REGION=<r>` runs every tool and writes per-campsite facts and classified zones. Thresholds are version-controlled instead of being literals in six near-identical functions. |
| 5 | **Environment and deployment described in the repo** | A page of setup instructions, and four machines that differed. Three of us lost time in month one to GDAL and PostGIS installation differences across macOS and Windows. | Docker `campsite_db` (PostgreSQL 16 + PostGIS 3.4), a dev container pinning Python 3.12 and Node 22 to CI's versions, `make doctor`, and `render.yaml` describing database, API and static site. Standing up the live demo environment in Sprint 12 took one evening. |

**The use case model did not change.** Find campsites, see why a site scored what it did,
plan a trip across several nights, save what you found — the same from Sprint 1 to the end.
Every change above came from meeting these use cases against real data, not from a change
in what users wanted.

![Use case diagram](img/use-case.png)

*Use case model, unchanged from Sprint 1.*

![System architecture](img/architecture.png)

*Change 2: the three routes data takes. Vectors persisted, rasters computed then
discarded, weather live.*

![Class diagram](img/class-diagram.png)

*Changes 1 and 3: the adapter hierarchy and the factor hierarchy, each an abstract base
class plus a registry.*

![Sequence diagram](img/sequence.png)

*How one score reaches the screen: stored vectors queried in metres, cached analyses for
terrain, live weather, combined into a score plus its reasons.*

![Sprint timeline](img/timeline.png)

*Where each change landed across the twelve sprint slots.*

---

## 1.2 Story Metrics

All metrics are per Sprint. From the TM05 Jira project, 2026-12-07.

| | |
|---|---|
| Total Stories Complete | **141** |
| Total Stories Rolled | **0** |
| Average Stories Complete | **11.75** |
| Average Stories Rolled | **0.00** |

| Sprint | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | Total |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Completed | 5 | 8 | 13 | 24 | 30 | 10 | 14 | 9 | 9 | 6 | 0 | 11 | **139** |
| Rolled over | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | **0** |

| Member | Davis | Abdulrahman | Bleron | Sahaj | Team |
|---|---|---|---|---|---|
| Completed | 81 | 22 | 20 | 18 | **141** |
| Rolled over | 0 | 0 | 0 | 0 | **0** |

- **Sprint 11 is zero because no Sprint 11 was opened.** The board ran eleven sprints,
  numbered 1–10 and 12; the 18 Nov – 2 Dec window was the Thanksgiving break. The averages
  above divide by twelve slots including the empty one. Over the eleven sprints that ran,
  the average completed is 12.82.
- **139 + 2 = 141.** TM05-1 and TM05-41 are Done but sit in no sprint: the Jira setup
  before Sprint 1 opened, and a tooling fix.
- **Rolled over is zero because of how we closed sprints.** No story carries two sprint
  values in its Jira sprint field, which is the trace a rollover leaves. Unfinished work
  was closed at what was done and re-cut as a new story rather than dragged forward. The
  slippage shows instead in the sprint counts, which swing from 30 down to 6.

---

## 1.3 Team Hours Logged

All metrics are for the entire team combined. From the Jira worklog API, 2026-12-07.

| | |
|---|---|
| Total Logged | **206.95** |
| Average hours per Sprint | **17.25** |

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

Heaviest at both ends: Sprints 2–3 are the schema and the pipeline framework, Sprint 12 is
the demo environment, the poster and this report. Sprint 11 is the break, with no sprint
open and nothing logged.

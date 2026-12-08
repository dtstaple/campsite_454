# 1. Team Items

**Team 5 — CampSite.** Davis Stapleton, Bleron Balidemaj, Abdulrahman Shaalan, Sahaj Soni.

CampSite scores backcountry campsites 0–100 and shows the reason for the score factor by
factor: distance to water, terrain slope, trail access, land cover, legal camping status,
weather. Live app: three regions, 1,500 mapped campsites, 1.36 GB of data.

---

## 1.1 Analysis and Design

Five major updates to the analysis and design, each as original design → final design,
with what forced the change and what it changed in the shipped code.

| # | Area | Original design | Final design | Why it changed, and its impact on the implementation |
|---|---|---|---|---|
| 1 | Data ingestion | A hand-written fetch script per source, fetching fresh on every map load | One abstract base class, `pipeline/adapters/base.py`. A source declares 4 attributes and writes 2 methods (`fetch`, `normalize`) | Four scripts each solved projection, deduplication and error handling their own way, and none recorded where a row came from. Reprojection, geometry repair, batching, idempotent upsert on `(source, source_id)` and `IngestRun` provenance now live on the base class. **9 adapters** run on it; adding a source needs no framework change. |
| 2 | Storage | Fetch, store and query all geographic data the same way | Three routes by data type: vectors persisted once, rasters computed on demand with only the answer cached and the pixels discarded, weather live and never stored | USGS 3DEP rasters are gigabytes per region; the slope at a campsite is one number. Storing pixels would have made deployment impossible on a student budget. **The deployed dataset is 1.36 GB** and restores onto a 1 GB instance; terrain analysis was added in Sprint 8 with no storage change. |
| 3 | Scoring model | A plain weighted mean over the factors | The same transparent weighted mean, plus a legal **cap** and a separate `suitability_score` and `legal_status` | Real PAD-US boundaries produced sites scoring well on every physical measure that sat on land where camping is forbidden; a weighted mean always lets high factors outvote one low one. A cap clamps the total regardless of the rest, and "good site, not allowed" now reads as two facts. The model stayed explainable rather than learned. |
| 4 | Terrain analysis | Slope as a function; drainage starting as a second function copying most of the first | `terrain/tools.yml`, a registry where a tool is a YAML entry naming its grid, neighbourhood and thresholds | Six terrain measures were planned, each needing the same grid, tiling and output scaffolding. `make terrain REGION=<r>` now runs every tool and writes per-campsite facts and classified zones, with thresholds version-controlled instead of buried as literals in six near-identical functions. |
| 5 | Environment and deployment | A page of setup instructions, and four machines that differed | Docker `campsite_db` (PostgreSQL 16 + PostGIS 3.4), a dev container pinning Python 3.12 and Node 22 to CI's versions, `make doctor`, and `render.yaml` | Three of us lost time in month one to GDAL and PostGIS differences across macOS and Windows. The whole deployed stack is now described in the repository, so standing up the live demo environment in Sprint 12 took one evening. |

**The use case model did not change** between Sprint 1 and the end. Every update above came
from meeting the same use cases against real data.

![Use case diagram](img/use-case.png)

*Use case model, unchanged from Sprint 1.*

![System architecture](img/architecture.png)

*Change 2: the three routes data takes.*

![Class diagram](img/class-diagram.png)

*Changes 1 and 3: the adapter and factor hierarchies.*

![Sequence diagram](img/sequence.png)

*How one score reaches the screen.*

![Sprint timeline](img/timeline.png)

*Where each change landed.*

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

- **Sprint 11 is zero because no Sprint 11 was opened** — the 18 Nov – 2 Dec window was the
  Thanksgiving break. The averages divide by twelve slots including the empty one; over the
  eleven sprints that ran, the average completed is 12.82.
- **139 + 2 = 141.** TM05-1 and TM05-41 are Done but sit in no sprint: the Jira setup
  before Sprint 1 opened, and a tooling fix.
- **Rolled over is zero because of how we closed sprints.** No story carries two sprint
  values in its Jira sprint field, the trace a rollover leaves. Unfinished work was closed
  at what was done and re-cut as a new story. The slippage shows instead in the counts,
  which swing from 30 down to 6.
- **The curve tracks the schedule.** Sprints 4–5 are the pipeline, schema and scoring
  engine landing together; the fall to 6 in Sprint 10 is the shift from features to the
  terrain work, the demo and the report.

---

## 1.3 Team Hours Logged

All metrics are for the entire team combined. From the Jira worklog API, 2026-12-07.

| | |
|---|---|
| Total Logged | **206.95** |
| Average hours per Sprint | **17.25** |

| Sprint | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | Total |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Hours | 16.92 | 19.00 | 22.50 | 19.25 | 19.92 | 18.87 | 15.00 | 15.50 | 18.50 | 12.50 | 0.00 | 29.00 | **206.95** |

Each member's own hours are in their section (2.1.2, 2.2.2, 2.3.2, 2.4.2) and sum to this
total. Sprint 11 is the break, with no sprint open and nothing logged.

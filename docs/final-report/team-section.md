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
| Story points\* | 16 | 40 | 43 | 92 | 98 | 30 | 49 | 23 | 31 | 25 | 0 | 52 | **499** |

**Totals.** 141 completed: the 139 above plus two finished before Sprint 1 opened, which
belong to no sprint. 499 story points.

**Averages.** 11.75 stories and 41.6 points per sprint across twelve slots. Sprint 11 is
empty because no Sprint 11 was opened — 18 Nov – 2 Dec was the Thanksgiving break — so
across the eleven sprints that actually ran the averages are 12.82 stories and 45.4 points.

**\* Story points are a relative size, not hours.** They are Fibonacci values (1, 2, 3, 5,
8, 13) assigned per story at planning. The hours in 1.3 are our effort measure; the points
are not convertible to them, and Sprint 5 makes that obvious — 98 points against 19.92
team hours. Sprints 4 and 5 also carry the highest counts because that is where we split
the work most finely: rather than one 13-point story for, say, the trail detail page, we
cut it into several small ones so each carried its own description and acceptance criteria
and could be accepted on its own. That is why those sprints show 24 and 30 stories where
later sprints show 6 to 11. Point totals across those two groups of sprints are therefore
not directly comparable, and the hours are the better guide to effort.

**The shape follows the course calendar more than the backlog.** Sprints 4 and 5 are the
peak, when the pipeline, the schema and the scoring engine all landed in the same
fortnight. The fall to 10 in Sprint 6 is the week of the midterm presentation. Sprints 8
through 10 sit between 6 and 9 as exams and deadlines in our other courses took the
evenings. Sprint 11 is the break. Sprint 12 climbs back to 11 stories and 52 points for the
demo, the poster and this report.

**Rolled over is zero, and that is a measured result rather than an untracked one.** Jira
records every sprint a story has been in, so a story carried from one sprint to the next
ends up holding two sprint values. No story in this project holds more than one.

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

Each member's own hours are in their section (2.1.2, 2.2.2, 2.3.2, 2.4.2).

Across four people and twelve slots this is **4.31 hours per person per sprint**, against
the four hours a week the course asks for. The hours follow the same calendar as the story
counts: the heaviest weeks are Sprint 3, when the schema and the ingestion framework were
being settled and a wrong decision would have been expensive to undo, and Sprint 12, which
is the demo environment, the poster and this report. The lightest is Sprint 10, the run-up
to the break. Hours hold up better than story counts in the quiet sprints — Sprint 8
logged 15.50 hours for 9 stories — because the later work was terrain analysis and routing,
where most of the time goes into getting one thing right rather than into closing tickets.

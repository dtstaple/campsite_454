# 2.1 Davis Stapleton

My area of CampSite was the data pipeline, the architecture and the PostGIS schema: the
ingestion framework and its source adapters, the spatial query layer, the on-demand
analysis layer, and the scoring model. Every code sample below is pasted from the project
repository as it stands on `main`, and `git blame` attributes each quoted line to me.

---

## 2.1.1 Story Metrics

From the TM05 Jira project, 2026-12-07. Stories assigned to me, not counting Sprint
Report subtasks. Two of the 81 were finished before Sprint 1 opened and belong to no
sprint.

| | |
|---|---|
| Total Stories Complete | **81** |
| Total Stories Rolled | **0** |
| Average Stories Complete | **6.75** |
| Average Stories Rolled | **0.00** |


---

## 2.1.2 Hours Logged

Hours as logged in Jira (worklog API, 2026-12-07).

| Sprint | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | Total |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Hours | 5.92 | 9.50 | 11.00 | 8.25 | 6.92 | 5.83 | 6.00 | 5.00 | 5.00 | 5.00 | 0.00 | 14.00 | **82.42** |

| | |
|---|---|
| Total Logged | **82.42** |
| Average hours per Sprint | **6.87** |

---

## 2.1.3 Object-Oriented Programming

### 2.1.3.1 Encapsulation

**`backend/pipeline/aoi.py` — `AreaOfInterest`, a frozen value object that validates
itself.**

A malformed bounding box does not crash, it silently returns the wrong features. So the
box is validated at construction and the object is immutable after it.

```python
@dataclass(frozen=True)
class AreaOfInterest:
    """A named bounding box in EPSG:4326."""

    SRID = 4326

    name: str
    label: str
    bbox: tuple[float, float, float, float]
    states: tuple[str, ...] = ()
    notes: str = ""

    def __post_init__(self):
        if len(self.bbox) != 4:
            raise InvalidAreaOfInterest(
                f"{self.name}: bbox needs 4 values (min_lon, min_lat, max_lon, max_lat), "
                f"got {len(self.bbox)}"
            )

        min_lon, min_lat, max_lon, max_lat = self.bbox

        if not -180 <= min_lon <= 180 or not -180 <= max_lon <= 180:
            raise InvalidAreaOfInterest(
                f"{self.name}: longitude out of range in {self.bbox} (expected -180..180)"
            )
        if not -90 <= min_lat <= 90 or not -90 <= max_lat <= 90:
            raise InvalidAreaOfInterest(
                f"{self.name}: latitude out of range in {self.bbox} (expected -90..90)"
            )
        if min_lon >= max_lon:
            raise InvalidAreaOfInterest(
                f"{self.name}: min_lon {min_lon} must be less than max_lon {max_lon}. "
                "Bbox order is (min_lon, min_lat, max_lon, max_lat)."
            )
        if min_lat >= max_lat:
            raise InvalidAreaOfInterest(
                f"{self.name}: min_lat {min_lat} must be less than max_lat {max_lat}. "
                "Bbox order is (min_lon, min_lat, max_lon, max_lat)."
            )

    @property
    def min_lon(self) -> float:
        return self.bbox[0]
```

Why this is encapsulation:

- **`frozen=True`** — no caller can reassign `bbox`, so the checks in `__post_init__`
  cannot be undone later. An area that exists passed them.
- **The invariants live with the data** — nine adapters read areas of interest and none
  repeats the bbox rules.
- **`SRID` is a class constant, not a field** — the projection is hidden rather than
  configurable, so a typo cannot skew every spatial query silently.
- **Properties expose the corners**, not the tuple's index order.

**`backend/scoring/factors.py` — `FactorResult` and the protected `result()` helper.**

Subclasses never build a result by hand; they call the base class's `result()`.

```python
@dataclass
class FactorResult:
    key: str
    label: str
    status: str
    score: float | None
    measurement: dict | None
    explanation: str
    caps: list[dict] = field(default_factory=list)


class Factor:
    def result(self, status, score, measurement, explanation, caps=None) -> FactorResult:
        return FactorResult(
            key=self.key,
            label=self.label,
            status=status,
            score=None if score is None else max(0.0, min(100.0, score)),
            measurement=measurement,
            explanation=explanation,
            caps=caps or [],
        )
```

The clamp to 0–100 is written once and inherited by all nine factor classes, so none can
emit 130 by accident. `key` and `label` come from the subclass's own attributes, so a
factor cannot mislabel its result either.

---

### 2.1.3.2 Abstraction

**`backend/pipeline/adapters/base.py` — `SourceAdapter`, an abstract base class that
defines the contract for every data source.**

Nine adapters pull from four outside services, over different protocols, in different
projections, with different pagination. None of that reaches the rest of the system. Every
source is the same three steps behind one abstract base class.

```python
class SourceAdapter(ABC):
    """Base class for all source adapters.

    Subclasses declare:
        name: registry key and CLI argument, e.g. "osm"
        source: the geodata SourceRecord.Source value written to each row
        model: the geodata model to write into
        source_srid: the projection the source delivers, if not already 4326

    and implement fetch() and normalize().
    """

    name: str = ""
    source: str = ""
    model: Any = None
    source_srid: int = AreaOfInterest.SRID
    max_tile_degrees: float | None = None
    batch_size: int = DEFAULT_BATCH_SIZE

    @abstractmethod
    def fetch(self, aoi: AreaOfInterest) -> Any:
        """Pull raw data for `aoi`. Return whatever shape the source gives back.

        May return a single blob, or be a generator yielding chunks as they arrive --
        the framework never calls len() on this. Yielding is what keeps memory flat on
        a source like NHD that returns 200k features for one region.
        """

    @abstractmethod
    def normalize(self, raw: Any) -> Iterable[dict]:
        """Convert raw source data into dicts of model field names.

        Each dict needs `source_id` and `geom`; `geom` may be in the adapter's
        source_srid and may be a single geometry where the column expects a Multi.
        The framework handles reprojection, promotion, and validation.
        """
```

`@abstractmethod` means Python refuses to instantiate an adapter that has not written
them. Everything else — provenance, reprojection, geometry repair, batching, idempotent
upsert — is implemented once in the template method `run()`:

```python
    def run(self, aoi: AreaOfInterest) -> IngestRun:
        """fetch -> normalize -> load, wrapped in provenance. Returns the IngestRun."""
        run = IngestRun.objects.create(
            source=self.source,
            region=aoi.name,
            started_at=timezone.now(),
            # Pessimistic: if this process is killed mid-run the row says failed rather
            # than claiming a success that never happened.
            status=IngestRun.Status.FAILED,
            parameters=self.run_parameters(aoi),
        )

        try:
            # Lazy: nothing is fetched until load() starts pulling, and only one
            # batch is resident at a time regardless of how large the source is.
            written, skipped = self.load(self.iter_records(aoi), run)
        except Exception as exc:
            run.finished_at = timezone.now()
            run.status = IngestRun.Status.FAILED
            run.notes = f"{type(exc).__name__}: {exc}"
            run.save(update_fields=["finished_at", "status", "notes"])
            raise

        run.record_count = written
        run.finished_at = timezone.now()
        run.status = IngestRun.Status.PARTIAL if skipped else IngestRun.Status.SUCCESS
```

Template Method: `run()` fixes the order and owns every shared concern, the subclass
supplies the two steps that differ. Adding a source needs no edit to this file, the
registry or the management command — 2.1.5 is the test that proves it.

**A second abstraction: the distance layer, `backend/geodata/distance.py`.**

Scoring asks "how far is the nearest stream?" and should not know about projections, KNN
operators or spatial indexes. Four functions hide all of it behind an answer in metres:

```python
def nearest(queryset: QuerySet, lon: float, lat: float):
    """The feature in `queryset` closest to (lon, lat), with `distance_m` set on it."""
    value = metric_point(lon, lat)
    return (
        queryset.annotate(distance_m=MetricDistance(F("geom_m"), value))
        .order_by(KnnDistance(F("geom_m"), value))
        .first()
    )
```

The caller passes a queryset and a coordinate and gets back a feature with `distance_m`.
That it measures on a projected column, orders with the `<->` operator so PostgreSQL walks
the GiST index outward rather than scanning every row, and projects the query point in the
database rather than in Python, are details the scoring code never sees.

---

### 2.1.3.3 Inheritance

**`backend/pipeline/adapters/nhd.py` — a three-level hierarchy with a shared
intermediate class.**

USGS hydrography comes in two layers, flowlines and waterbodies. Both write to the same
model over the same service with the same paging, and differ in exactly two decisions:
which feature type a record is, and whether the water runs year round.

**Level 2**, an abstract intermediate class, not registered so the pipeline never sees it
as a source:

```python
class NhdAdapter(SourceAdapter):
    """Shared behaviour for the two NHD layers. Not registered; see the subclasses."""

    source = WaterFeature.Source.NHD
    model = WaterFeature
    source_srid = AreaOfInterest.SRID
    max_tile_degrees = 0.5

    layer_id: int = 0
    where_clause: str = "1=1"

    def fetch(self, aoi: AreaOfInterest) -> Iterator[list[dict]]:
        """Page this layer over one tile. Tiling splits the area; paging walks a tile."""
        yield from self.client.iter_pages(aoi, where=self.where_clause)

    def to_record(self, feature: dict) -> dict:
        properties = case_insensitive(feature.get("properties") or {})
        ...
        return {
            "source_id": self.source_id_for(properties),
            "name": (properties.get("gnis_name") or "").strip()[:255],
            "geom": geom,
            "feature_type": self.feature_type_for(properties),
            "perennial": self.perennial_for(properties),
            "raw": properties,
        }

    def feature_type_for(self, properties: dict) -> str:
        raise NotImplementedError

    def perennial_for(self, properties: dict) -> bool | None:
        raise NotImplementedError
```

**Level 3**, the two concrete adapters: each sets the attributes that pick its layer and
overrides the two hook methods.

```python
@register
class NhdFlowlinesAdapter(NhdAdapter):
    """Streams and rivers from NHD layer 6."""

    name = "nhd-flowlines"
    layer_id = 6
    where_clause = f"fcode IN ({','.join(str(code) for code in FLOWLINE_FCODES)})"

    def feature_type_for(self, properties: dict) -> str:
        # The where clause admits only FType 460, so everything here is a stream or river.
        return WaterFeature.FeatureType.STREAM

    def perennial_for(self, properties: dict) -> bool | None:
        code = self.fcode_of(properties)
        try:
            return FLOWLINE_PERENNIAL[code]
        except KeyError:
            raise UnknownFeatureCode(...) from None


@register
class NhdWaterbodiesAdapter(NhdAdapter):
    """Lakes, ponds, reservoirs and wetlands from NHD layer 12."""

    name = "nhd-waterbodies"
    layer_id = 12

    def feature_type_for(self, properties: dict) -> str:
        ftype = properties.get("ftype")
        ...
        return WATERBODY_FEATURE_TYPES[int(ftype)]

    def perennial_for(self, properties: dict) -> bool | None:
        # Unmapped codes resolve to None. That is not a silent default: most waterbody
        # FCodes describe construction rather than flow regime, so "unknown" is the
        # accurate answer for them.
        return WATERBODY_PERENNIAL.get(self.fcode_of(properties))
```

| Level | Class | What it contributes |
|---|---|---|
| 1 | `SourceAdapter` | Provenance, reprojection, geometry repair, batching, upsert — shared by all nine adapters |
| 2 | `NhdAdapter` | The ArcGIS client, paging, tiling, the record shape and the ID rule — shared by the two NHD layers |
| 3 | `NhdFlowlinesAdapter`, `NhdWaterbodiesAdapter` | Which layer, which filter, and the two classification decisions |

Overrides extend the base class rather than replace it. `run_parameters()` calls its
parent and adds to the result, so provenance carries both sets of fields:

```python
    def run_parameters(self, aoi: AreaOfInterest) -> dict:
        parameters = super().run_parameters(aoi)
        parameters.update(
            service_url=self.client.service_url,
            layer_id=self.layer_id,
            where=self.where_clause,
            max_tile_degrees=self.max_tile_degrees,
        )
        return parameters
```

The same shape appears in scoring: `TerrainFactor` sits between `Factor` and the three
factors that read terrain facts, holding the lookup all three share.

```python
class TerrainFactor(Factor):
    def facts_at(self, lon, lat):
        from terrain.models import TerrainFacts

        point = Point(lon, lat, srid=4326)
        return (
            TerrainFacts.objects.filter(campsite__geom__dwithin=(point, 1e-6))
            .order_by("campsite_id")
            .first()
        )

    def evaluate(self, lon, lat):
        facts = self.facts_at(lon, lat)
        if facts is not None:
            return self.from_facts(facts)
        return self.unavailable()

    def from_facts(self, facts) -> FactorResult:
        raise NotImplementedError
```

`DrainageFactor`, `ShelterFactor` and `ViewFactor` implement `from_facts()` and nothing
else. `DrainageFactor` also overrides `evaluate()`, because a point with no campsite facts
can still sit inside a mapped pooling-risk zone.

---

### 2.1.3.4 Polymorphism

**`backend/scoring/engine.py` — the engine scores a location without knowing what any
factor is.**

Nine factor classes measure different things — water, slope, trail access, land cover,
legality, weather, drainage, shelter, view — and reach them different ways: PostGIS
queries, a cached raster analysis, a live weather API. The engine treats them identically:

```python
def build_factors(config: ScoringConfig, stored_only: bool = False):
    unknown = [key for key in config.weights if key not in FACTORS]
    if unknown:
        raise ScoringConfigError(f"weights name unknown factors: {', '.join(unknown)}")
    return [FACTORS[key](config.factor(key), stored_only) for key in config.weights]


def score_location(lon, lat, config=None, stored_only=False, evaluated=None) -> dict:
    ...
    results = [
        evaluated[factor.key] if factor.key in evaluated else factor.evaluate(lon, lat)
        for factor in build_factors(config, stored_only)
    ]
    return combine(results, config, lon, lat)
```

`factor.evaluate(lon, lat)` is the polymorphic call: nine different classes in one list,
each dispatched to its own override, with no branch, no type test and no `isinstance` in
the engine. All return a `FactorResult`, so `combine()` weights and sums them without
knowing which is which:

```python
    for r in results:
        weight = config.weights[r.key]
        effective = weight / total_weight if r.status != NOT_AVAILABLE else 0.0
        contribution = (r.score or 0.0) * effective
        total += contribution
```

- **Which factors run is configuration, not code.** `build_factors()` reads
  `config.weights`, so a user reweighting factors in their profile changes the list this
  loop iterates.
- **Adding a factor touches no existing code.** A class with a `key`, a `label`, an
  `evaluate()` and `@register` appears in `FACTORS` and is scored — which is how the three
  terrain factors landed in Sprint 8 without the engine changing.

The registry is four lines:

```python
FACTORS: dict[str, type[Factor]] = {}


def register(cls: type[Factor]) -> type[Factor]:
    FACTORS[cls.key] = cls
    return cls
```

The pipeline uses the same shape: `@register` puts an adapter in its registry and the
management command calls `run()` on whatever it finds there. One call site, nine
implementations.

**Overloading.** Python has no method overloading in the Java sense — a second definition
replaces the first — so the same job is done with optional parameters, and the engine uses
them at both ends. `score_location(lon, lat, config=None, stored_only=False,
evaluated=None)` is called as `score_location(lon, lat)` from the map endpoint, and with
all five arguments from the batch scorer that already holds a config and some evaluated
factors. `Factor.result(status, score, measurement, explanation, caps=None)` is likewise
called with four arguments by eight of the nine factors and with five by the legal factor,
which is the only one that returns a cap. One definition, several valid call shapes.

---

## 2.1.4 Coding Standards

The standards we worked to:

- Put the unit in the name — `distance_m`, `length_km` — and measure in metres, never in
  degrees of latitude and longitude.
- Comments say *why*, not what the line already says.
- Fail loudly, and put the fix in the error message. No silent defaults.
- Named constants instead of numbers buried in code.
- `ruff` lint and format on every push; `main` refuses a merge while CI is red.

Four examples, from four files.

**1. Metres, never degrees — and the unit in the name (`backend/geodata/distance.py`).**

Geometry is stored in EPSG:4326, where `ST_Distance` returns *degrees*, a unit whose size
changes with latitude — a wrong answer, not a rounding error. Measurement happens on the
projected `geom_m` column, and every variable carrying a distance names its unit:

```python
def nearest_distance_m(queryset: QuerySet, lon: float, lat: float) -> float | None:
    """Metres from (lon, lat) to the nearest feature in `queryset`, or None if empty."""
    feature = nearest(queryset, lon, lat)
    return None if feature is None else feature.distance_m


def within(queryset: QuerySet, lon: float, lat: float, metres: float) -> QuerySet:
    """Features within `metres` of (lon, lat), annotated with `distance_m`, nearest first."""
    value = metric_point(lon, lat)
    return (
        queryset.filter(_DWithin(F("geom_m"), value, Value(metres)))
        .annotate(distance_m=MetricDistance(F("geom_m"), value))
        .order_by("distance_m")
    )
```

`distance_m`, `max_search_m`, `ideal_m`, `half_distance_m`: the suffix is how a reviewer
catches a unit mismatch in a diff without opening the other file.

**2. Comments explain why, not what (`backend/geodata/distance.py`).**

```python
def metric_point(lon: float, lat: float) -> Transform:
    """A WGS84 coordinate projected to METRIC_SRID *by the database*.

    Deliberately not transformed in Python. 4326 -> 5070 includes a WGS84 -> NAD83
    datum step, and the PROJ inside PostGIS and the one GDAL links locally can pick
    different transformations for it -- measured at 0.26 m apart. `geom_m` is projected
    by PostGIS, so the query point must be too, or every distance carries that offset.
    ST_Transform on a constant is folded once per query, so the index is still used.
    """
```

Nothing restates the code. It records a measurement, why the obvious alternative is
wrong, and the performance consequence — what a reader cannot recover from the source.

**3. Fail loudly, with the fix in the message (`backend/pipeline/adapters/base.py`).**

Name both types and say what to change, so the reader does not go hunting:

```python
        raise GeometryTypeMismatch(
            f"{self.name}: {self.model.__name__}.geom is {target} but the source returned "
            f"{actual}. Fix normalize() to emit {target}, or point this adapter at a model "
            "whose geometry column matches."
        )
```

And raise where a silent default would be worse than a crash: an unmapped NHD code feeds
a wrong water classification into the score that nobody would notice.

```python
            raise UnknownFeatureCode(
                f"NHD waterbody returned ftype {ftype}, which has no mapping. Known "
                f"types: {', '.join(str(t) for t in sorted(WATERBODY_FEATURE_TYPES))}. "
                "Map it deliberately rather than defaulting to OTHER, which would hide a "
                "whole class of water from the score."
            ) from None
```

**4. Named constants instead of literals (`backend/pipeline/adapters/base.py`).**

```python
# How many skip reasons to keep in IngestRun.notes before truncating.
MAX_LOGGED_SKIPS = 20

# Rows per bulk_create. Keeps peak memory flat regardless of how much a source returns.
DEFAULT_BATCH_SIZE = 1000

# ST_CollectionExtract type codes, by target column type. After ST_MakeValid a polygon
# can come back as a GeometryCollection holding the repaired polygons plus stray lines or
# points where it collapsed; extracting the target's own dimension keeps what the column
# can hold and drops the rest.
_EXTRACT_TYPE = {
    "POINT": 1,
    "MULTIPOINT": 1,
    "LINESTRING": 2,
    "MULTILINESTRING": 2,
    "POLYGON": 3,
    "MULTIPOLYGON": 3,
}
```

The underscore marks `_EXTRACT_TYPE` as module-internal; `DEFAULT_BATCH_SIZE` is a
class-attribute default an adapter can override rather than a number buried in a loop.

**Enforcement.** `ruff check`, `ruff format --check` and `pytest` run on every push and
pull request in GitHub Actions, and `main` refuses a merge while either job is red.

---

## 2.1.5 Unit Testing

**(a) The abstraction itself, under test (`tests/test_pipeline_adapters.py` → tests
`backend/pipeline/adapters/base.py`, shown in 2.1.3.2).**

2.1.3.2 claims a new source can be added without editing the framework. This proves it:
a throwaway adapter defined inside the test file, run end to end.

```python
class FakeCampsiteAdapter(SourceAdapter):
    """Two fake campsites. Declares four attributes, writes two methods, nothing else."""

    name = "fake-campsites"
    source = Campsite.Source.RIDB
    model = Campsite

    def fetch(self, aoi):
        return [
            {"id": "fake-1", "lon": -74.05, "lat": 44.11, "title": "Marcy Dam"},
            {"id": "fake-2", "lon": -74.00, "lat": 44.05, "title": "Lake Colden"},
        ]

    def normalize(self, raw):
        return [
            {
                "source_id": row["id"],
                "name": row["title"],
                "geom": Point(row["lon"], row["lat"], srid=4326),
                "site_type": Campsite.SiteType.PRIMITIVE,
            }
            for row in raw
        ]


def test_a_new_adapter_runs_end_to_end_with_no_framework_changes(clean_registry):
    clean_registry.register(FakeCampsiteAdapter)

    assert list_adapters() == ["fake-campsites"]
    assert get_adapter("fake-campsites") is FakeCampsiteAdapter

    run = FakeCampsiteAdapter().run(ADK)

    assert run.status == IngestRun.Status.SUCCESS
    assert run.record_count == 2
    assert run.region == "adirondacks"
    assert run.parameters["bbox"] == list(ADK.bbox)

    assert Campsite.objects.count() == 2
    site = Campsite.objects.get(source_id="fake-1")
    assert site.name == "Marcy Dam"
    assert site.source == Campsite.Source.RIDB
    assert site.geom.srid == 4326
    assert site.last_run_id == run.pk
```

If this ever needs an edit to the framework, the abstraction has broken. The provenance
assertions cover the template method: status, record count and `last_run` are written by
`run()`, not by the adapter.

Idempotency gets its own test, since an ingest that duplicates rows on a second run
quietly doubles a dataset:

```python
def test_running_twice_updates_rows_instead_of_duplicating(clean_registry):
    clean_registry.register(FakeCampsiteAdapter)
    adapter = FakeCampsiteAdapter()

    first = adapter.run(ADK)
    second = adapter.run(ADK)

    assert first.pk != second.pk
    assert Campsite.objects.count() == 2, "upsert on (source, source_id) did not dedupe"

    site = Campsite.objects.get(source_id="fake-1")
    assert site.last_run_id == second.pk, "last_run should point at the most recent run"
```

**(b) The distance layer against independent ground truth
(`tests/test_geodata_distance.py` → tests `backend/geodata/distance.py`, shown in 2.1.3.2
and 2.1.4).**

A projection test that checks the projection against itself proves nothing, so these
compare against a geodesic distance computed by PostGIS on `geography`, a different code
path:

```python
def geodesic_m(a: Point, b) -> float:
    """Ground truth: PostGIS spheroidal distance between two 4326 geometries."""
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT ST_Distance(%s::geometry::geography, %s::geometry::geography)",
            [a.ewkt, b.ewkt],
        )
        return cursor.fetchone()[0]


def test_geom_m_is_generated_in_metric_srid():
    water = make_water("w1", north_of(*SITE, 100))
    water.refresh_from_db()

    assert water.geom_m.srid == METRIC_SRID
    assert water.geom_m.distance(db_metric(water.geom)) < 0.001


def test_geom_m_follows_geom_when_it_changes():
    water = make_water("w1", north_of(*SITE, 100))
    water.geom = north_of(*SITE, 900)
    water.save()
    water.refresh_from_db()

    assert water.geom_m.distance(db_metric(water.geom)) < 0.001
```

The second test exists because `geom_m` is a generated column: one that goes stale when
its source changes is right in testing and wrong in production, where re-ingests update
rows.

**(c) The scoring curve, with no database at all (`tests/test_scoring.py` → tests
`backend/scoring/curves.py`).**

The water factor is not "nearer is better" — camping on the bank is worse than sixty
metres away. That shape is a pure function, so it is tested as one, with no database:

```python
class TestPeakCurve:
    params = {"ideal_m": 60, "at_zero": 35, "half_distance_m": 400}

    def test_peaks_at_the_ideal_distance(self):
        assert peak_curve(60, **self.params) == 100

    def test_on_the_bank_is_not_best(self):
        assert peak_curve(0, **self.params) == 35
        assert peak_curve(0, **self.params) < peak_curve(60, **self.params)

    def test_halves_every_half_distance_past_the_ideal(self):
        assert peak_curve(460, **self.params) == pytest.approx(50)
        assert peak_curve(860, **self.params) == pytest.approx(25)

    def test_falls_off_on_both_sides(self):
        below = [peak_curve(d, **self.params) for d in (0, 20, 40, 60)]
        above = [peak_curve(d, **self.params) for d in (60, 200, 800, 3000)]
        assert below == sorted(below)
        assert above == sorted(above, reverse=True)

    def test_rejects_negative_distance(self):
        with pytest.raises(ValueError):
            peak_curve(-1, **self.params)
```

`test_falls_off_on_both_sides` checks the property rather than four more numbers: rises
to the ideal, decays after it, whatever the exact values.

**(d) A factor subclass, through the interface the engine uses (`tests/test_scoring.py` →
tests `WaterFactor` in `backend/scoring/factors.py`, shown in 2.1.3.1 and 2.1.3.4).**

Through `evaluate()`, the same polymorphic entry point the engine calls, checking the
`FactorResult` including its explanation text — an unexplainable score is a product
failure here, not a cosmetic one:

```python
@pytest.mark.django_db
@pytest.mark.integration
class TestWaterFactor:
    def evaluate(self):
        return WaterFactor(shipped().factor("water")).evaluate(LON, LAT)

    def test_ideal_distance_scores_near_100_and_reports_the_measurement(self):
        water(60)
        result = self.evaluate()
        assert result.status == "scored"
        assert result.score == pytest.approx(100, abs=2)
        assert result.measurement["distance_m"] == pytest.approx(60, rel=0.02)
        assert result.measurement["perennial"] is True
        assert "60 m" in result.explanation

    def test_perennial_beats_nearer_intermittent(self):
        water(60, perennial=False)
        water(150, perennial=True)
        result = self.evaluate()
        assert result.measurement["perennial"] is True
        assert result.measurement["nearest_any_m"] == pytest.approx(60, rel=0.02)
        assert "scored lower" in result.explanation

    def test_no_water_nearby_is_no_data_and_scores_zero(self):
        water(5000)  # beyond max_search_m
        result = self.evaluate()
        assert result.status == "no_data"
        assert result.score == 0
        assert result.measurement["distance_m"] is None
```

The last one covers why the status field exists: `no_data` means we looked and there is
no water, which scores zero; `not_available` means we could not look, and drops out of the
weighted mean. Conflating them would push every unanalysed site's score down.

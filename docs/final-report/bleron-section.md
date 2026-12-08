# 2.2 Bleron Balidemaj

Role: Docker, database infrastructure and deployment.

## 2.2.1 Story Metrics

From Jira, 2026-12-07. Subtasks are not counted. No story of mine rolled over.

| | |
|---|---|
| Total Stories Complete | **20** |
| Total Stories Rolled | **0** |
| Average Stories Complete | **1.67** |
| Average Stories Rolled | **0.00** |

## 2.2.2 Hours Logged

| Sprint | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | Total |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Hours | 3.00 | 3.00 | 4.00 | 2.00 | 4.00 | 2.03 | 2.00 | 2.00 | 4.00 | 2.00 | 0.00 | 4.00 | **32.03** |

| | |
|---|---|
| Total Logged | **32.03** |
| Average hours per Sprint | **2.67** |

## Overview — Docker and deployment

I set up the Docker infrastructure that runs CampSite. The backend needs a PostGIS database and the GDAL and GEOS libraries, and Docker makes both work the same on every machine.

This is the local database in docker-compose.yml. It runs PostGIS 16, keeps its data in a volume so nothing is lost on restart, and has a health check so the app waits until the database is ready. The password comes from the .env file, so no secrets are in the code.

```yaml
services:
  db:
    image: postgis/postgis:16-3.4
    restart: unless-stopped
    environment:
      POSTGRES_DB: ${POSTGRES_DB}
      POSTGRES_USER: ${POSTGRES_USER}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
    ports:
      - "${POSTGRES_PORT}:5432"
    volumes:
      - campsite_pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${POSTGRES_USER} -d ${POSTGRES_DB}"]
      interval: 10s
      timeout: 5s
      retries: 5

volumes:
  campsite_pgdata:
```

This is the backend Dockerfile that Render deploys. It installs GDAL and GEOS, installs the Python packages, prepares the static files, and runs the app as a non root user for security.

```dockerfile
# CampSite backend image (TM05-113). Build from the repo root:
#   docker build -f backend/Dockerfile -t campsite-backend .
# GDAL/GEOS come from the distribution's packages, the same recipe as CI
# (.github/workflows/ci.yml). Debian bookworm's GDAL 3.6 is in the range Django 5.1 probes
# for by name, so GDAL_LIBRARY_PATH and GEOS_LIBRARY_PATH stay unset.
FROM python:3.12-slim-bookworm

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      binutils libproj-dev gdal-bin libgdal-dev libgeos-dev \
 && rm -rf /var/lib/apt/lists/*

COPY requirements.txt /tmp/requirements.txt
RUN pip install -r /tmp/requirements.txt

WORKDIR /app
COPY backend/ /app/

# collectstatic only imports settings; these placeholders satisfy its required variables
# and never reach the running container.
RUN DATABASE_URL=postgis://build@localhost/build SECRET_KEY=build-only DEBUG=False \
    python manage.py collectstatic --no-input

RUN useradd --create-home --uid 1000 app && chown -R app /app
USER app
```

This is the .dockerignore. It keeps secrets, database dumps and other large files out of the image.

```
# Keep secrets, dumps and local build output out of the Docker build context (TM05-113).
.env
.env.*
!.env.example
**/.env
dumps/
*.dump
*.sql
*.sql.gz
.git/
.venv/
**/__pycache__/
.pytest_cache/
.ruff_cache/
.coverage
coverage.xml
frontend/
artifacts/
docs/
```

I also did the first live deployment of the app on Render in October 2026.

## 2.2.3 Object-Oriented Programming

### 2.2.3.1 Encapsulation

Two examples, both in my elevation code: a class that keeps its open file handle private,
and a command that keeps all of its checking rules inside one private method.

`MosaicSampler` reads elevation values from a terrain map file for the trail routing
feature.

```python
class MosaicSampler:
    """A `fetch(points) -> (values, source)` over a local DEM, for routing.build.climb.

    Values are bilinear between the four nearest cell centres. A cell with no data drops
    out of the weights; a point with no data around it at all is asked of `fallback`.
    Each thread opens its own raster, since a GDAL dataset is not safe to share.
    """

    def __init__(self, path: Path, fallback: Callable = fetch_elevations, label: str = ""):
        self.path = Path(path)
        self.fallback = fallback
        self.label = label or f"3DEP 1/3 arc-second mosaic {self.path.name}"
        self._local = threading.local()

    def _open(self):
        if not hasattr(self._local, "raster"):
            raster = GDALRaster(str(self.path))
            band = raster.bands[0]
            self._local.raster = raster
            self._local.band = band
            self._local.transform = CoordTransform(SpatialReference(4326), raster.srs)
        return self._local.raster, self._local.band, self._local.transform
```

The open file is stored in the private attribute _local and only created by the private method _open. In Python a leading underscore means private. Outside code never touches the file directly and can only use the public sample method or call the object. This matters because the file is not safe to share between threads, so each thread gets its own copy and no caller can mix them up.

A second example is the private _check method in my build_sample command.

```python
    @staticmethod
    def _check(counts: dict[str, int], size: int) -> None:
        """Raise, leaving the committed fixture untouched, if the dump is not usable."""
        summary = ", ".join(f"{n} {label}" for label, n in counts.items())
        missing = empty_layers(counts)
        if missing:
            raise CommandError(
                f"Sample has no rows for {', '.join(missing)} ({summary}). A sample missing "
                f"a layer looks like a bug to whoever seeds it, so {FIXTURE_PATH.name} was "
                "not changed. Check the ingest output above for a source that returned "
                "nothing, or move SAMPLE_AOI in devdata/sample.py somewhere every layer "
                "has data."
            )
        if size > MAX_FIXTURE_BYTES:
            raise CommandError(
                f"Sample is {size / 1024:.0f} KB, over the {MAX_FIXTURE_BYTES / 1024:.0f} KB "
                f"budget for a committed file ({summary}), so {FIXTURE_PATH.name} was not "
                "changed. Shrink SAMPLE_AOI in devdata/sample.py."
            )
```

All the rules for checking the sample data are kept inside one private method of the class instead of being spread around the code.

### 2.2.3.2 Abstraction

`choose` is the abstraction: one call that returns an elevation source, so the caller asks
for elevations and never learns where they came from. The interface is the call signature
itself — points in, elevations out — and both implementations satisfy it, one as a plain
function and one as a class with `__call__`. My command classes implement a second
interface, the one Django's `BaseCommand` defines: `handle()` is the method the base class
leaves for the subclass to supply, and nothing runs until a subclass supplies it.

```python
    def __call__(self, points) -> tuple[list[float | None], dict]:
        _, _, transform = self._open()
        values: list[float | None] = []
        for p in points:
            q = p.transform(transform, clone=True)
            values.append(self.sample(q.x, q.y))
        datasets = {self.label}
        missing = [i for i, v in enumerate(values) if v is None]
        if missing and self.fallback is not None:
            filled, source = self.fallback([points[i] for i in missing])
            for i, value in zip(missing, filled, strict=True):
                values[i] = value
            datasets.update(source.get("datasets", []))
        return values, {"datasets": sorted(datasets), "fallback_points": len(missing)}


@dataclass
class Choice:
    fetch: Callable
    provenance: dict


def choose(region: str, bbox, mode: str = "auto") -> Choice:
    """The elevation source for a build: the cached mosaic when `mode` allows it and the
    tiles are there, otherwise 3DEP's getSamples. `mode="cache"` insists on the mosaic."""
    if mode not in MODES:
        raise ValueError(f"Unknown elevation source {mode!r}; use one of {', '.join(MODES)}.")
    source = cached_source(region, bbox) if mode != "3dep" else None
    if source is None:
        if mode == "cache":
            raise FileNotFoundError(
                f"No cached 3DEP tiles for {region} in {cache_dir() / '3dep-13'}; "
                f"run `make terrain REGION={region}` first, or use --elevation auto."
            )
        return Choice(fetch_elevations, {"elevation_source": "3dep-getsamples"})
    vrt = dem.build_vrt(source)
    return Choice(
        MosaicSampler(vrt),
        {
            "elevation_source": "dem-cache",
            "mosaic": vrt.name,
            "mosaic_digest": source.digest,
            "tiles": sorted(source.names),
        },
    )
```

The rest of the app only needs to ask for the elevations of some points. The choose function gives back something that answers that one question and hides all the details: whether the data comes from a local file or a web service, the coordinate math, and what happens when data is missing. Because of this I could replace a slow web source with a fast local one without changing any other code.

The abstraction is the shared call signature. Both options answer the same question the same way, so the caller never finds out which one it got.

### 2.2.3.3 Inheritance

Two of my classes inherit from Django's `BaseCommand`, overriding the methods the base
class leaves for the subclass and reusing everything else.

From compare_graph_elevation.py:

```python
class Command(BaseCommand):
    help = "Compare the current graph's elevations with the cached 3DEP mosaic."

    def add_arguments(self, parser):
        parser.add_argument("region")
        parser.add_argument("--trips", type=int, default=50)
        parser.add_argument("--seed", type=int, default=149)

    def handle(self, *args, region, trips, seed, **options):
        try:
            choice = choose(region, get_region(region).bbox, mode="cache")
        except (RegionConfigError, FileNotFoundError) as error:
            raise CommandError(str(error)) from error
        rows = load_rows(region, choice.fetch)
        if not rows:
            raise CommandError(f"No graph has been built for {region}; run build_trail_graph.")
        report = compare(rows, trips=trips, seed=seed)
        report["mosaic"] = choice.provenance["mosaic"]
        self.stdout.write(json.dumps(report, indent=2))
        if not report["ok"]:
            failed = [name for name, ok in report["checks"].items() if not ok]
            raise CommandError(f"Outside tolerance: {', '.join(failed)}")
```

From build_sample.py:

```python
class Command(BaseCommand):
    help = "Rebuild the committed sample fixture from live sources (needs network)."

    def handle(self, *args, **options):
        if feature_count():
            raise CommandError(
                "build_sample must run against an empty database, or rows outside the "
                "sample would be dumped too. Point DATABASE_URL at a scratch database."
            )
```

Each subclass overrides the handle method, which is the work the command does, and compare_graph_elevation also overrides add_arguments for its options. Everything else is inherited from the parent class, including argument parsing, printing output with self.stdout, error handling, and running the tool with python manage.py.

Where two of my classes needed to share behaviour I passed one into the other instead, such as the fallback function handed to MosaicSampler.

### 2.2.3.4 Polymorphism

One call site, three implementations behind it. `choose` returns either the plain function
`fetch_elevations` or a `MosaicSampler` object, and both are called the same way. This is
the line that uses it in compare.py:

```python
    values = []
    for offset in range(0, len(points), 5000):
        chunk = MultiPoint(points[offset : offset + 5000], srid=METRIC_SRID)
        chunk.transform(4326)
        values.extend(sampler([Point(p.x, p.y, srid=4326) for p in chunk])[0])
```

The call sampler(...) works for both types because MosaicSampler defines __call__. The same is true for its fallback, which can be any function with the same inputs and outputs. My tests use this to plug in different versions:

```python
def no_3dep(points):
    raise AssertionError(f"3DEP was asked for {len(points)} points")
```

```python
@pytest.mark.unit
def test_points_the_mosaic_has_no_data_for_are_asked_of_3dep(terrain_cache):
    terrain_cache(hole=True)
    asked = []

    def fallback(points):
        asked.extend(points)
        return [123.0] * len(points), {"datasets": ["NY_LiDAR"]}

    sampler = choose("testland", BBOX, mode="cache").fetch
    sampler.fallback = fallback
    inside_hole = Point(-74.5, 44.5, srid=4326)  # the 20x20-cell hole in each tile
    edge_of_hole = Point(-74.5 - 9.6 / CELLS, 44.5, srid=4326)  # partly valid cells
    outside = Point(-76.5, 44.5, srid=4326)  # off the mosaic altogether
    values, source = sampler([inside_hole, edge_of_hole, outside])
    assert values[0] == 123.0 and values[2] == 123.0
    assert asked == [inside_hole, outside]
    # Next to the hole the valid neighbours carry the value: within a cell's rise.
    assert values[1] == pytest.approx(plane(edge_of_hole.x, edge_of_hole.y), abs=1.0)
    assert source["fallback_points"] == 2 and "NY_LiDAR" in source["datasets"]
```

MosaicSampler calls self.fallback without knowing what it is. In the real app it is the web service. In one test it is no_3dep, which fails if the network is used. In this test it is a function that records which points were requested. Three different versions answer the same call.

**Overriding and overloading.** The overriding is in 2.2.3.3: `handle()` and
`add_arguments()` replace the versions Django's `BaseCommand` supplies. Python has no
overloading in the Java sense, because a second definition of a method simply replaces the
first, so the same need is met with default arguments. `MosaicSampler.__init__(self, path,
fallback=fetch_elevations, label="")` is the example: the routing build calls it with the
path alone, and my tests call it with two or three arguments to swap the fallback in. One
definition, three valid call shapes.

## 2.2.4 Coding Standards

The standards we worked to:

- Type hints and a docstring on anything another person calls.
- Put the unit in the name, such as `length_m`.
- Keep secrets and large files out of the repository and out of the Docker image.
- Commit messages start with the Jira key.
- `ruff` lint and format, 100-character lines, checked on every push.

Examples from five different files:

elevation_source.py, type hints and a docstring:

```python
    def sample(self, x: float, y: float) -> float | None:
        """The elevation at (x, y) in the raster's CRS, or None."""
```

compare.py, a typed dataclass with the unit in the name length_m:

```python
@dataclass
class EdgeRow:
    """One stored edge and what the mosaic says at its samples (None: no data there)."""

    id: int
    u: int
    v: int
    length_m: float
    factor: float
    u_xy: tuple[float, float]
    v_xy: tuple[float, float]
    old: list[float]
    new: list[float | None]
```

sample.py, named constants with a comment explaining why:

```python
# The fixture is committed to git; keep it small enough that nobody minds cloning it.
# build_sample refuses to write anything larger, and the test suite checks it too.
MAX_FIXTURE_BYTES = 1_000_000

COORDINATE_PRECISION = 6
```

settings.py, settings read from the environment so no secret is in the code, and production refuses to start without a secret key:

```python
def env_list(name: str, default: str = "") -> list[str]:
    """A comma-separated environment variable as a list, ignoring blanks and spaces."""
    return [item.strip() for item in os.environ.get(name, default).split(",") if item.strip()]


# TM05-113: production fails closed. DEBUG is off unless .env turns it on, and with DEBUG off
# a missing SECRET_KEY stops Django rather than silently using the dev key. Development
# (DEBUG=True, which .env.example sets) keeps the dev fallback.
DEBUG = os.environ.get("DEBUG", "False") == "True"
SECRET_KEY = os.environ.get("SECRET_KEY", "")
if not SECRET_KEY:
    if not DEBUG:
        raise ImproperlyConfigured(
            "SECRET_KEY is not set. Production needs a long random value; for development, "
            "set DEBUG=True in .env (see .env.example)."
        )
    SECRET_KEY = "django-insecure-dev-only-change-me"
```

landmarks.ts, the same standards in TypeScript with doc comments and return types:

```typescript
/** A usable elevation in metres, or null for missing or non-numeric values. */
function elevationOf(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** "4,322 ft", or null when there is no elevation. */
export function elevationLabel(elevationM: unknown): string | null {
  const metres = elevationOf(elevationM);
  return metres === null ? null : `${metresToFeet(metres).toLocaleString("en-US")} ft`;
}
```

Three of my commit messages, each starting with the Jira key:

```
c508ac5 TM05-9 add docker-compose with PostgreSQL 16 and PostGIS 3.4
9b9a4f2 TM05-113 add backend Dockerfile with system GDAL/GEOS, gunicorn and whitenoise
e6ea3a6 TM05-113 collectstatic at build, migrate then gunicorn on $PORT at start
```

## 2.2.5 Unit Testing

Tests for MosaicSampler and choose, from section 2.2.3.1 and 2.2.3.2. The test map is a flat tilted surface, so every correct elevation is known exactly.

```python
def plane(lon: float, lat: float) -> float:
    return 1000.0 + 100.0 * (lon + 75.0) + 50.0 * (lat - 44.0)
```

```python
@pytest.mark.unit
def test_no_cache_falls_back_to_3dep(tmp_path, monkeypatch):
    monkeypatch.setenv("TERRAIN_CACHE_DIR", str(tmp_path))
    choice = choose("testland", BBOX)
    assert choice.fetch is elevation_source.fetch_elevations
    assert choice.provenance == {"elevation_source": "3dep-getsamples"}
    with pytest.raises(FileNotFoundError, match="make terrain"):
        choose("testland", BBOX, mode="cache")
```

```python
@pytest.mark.unit
def test_the_mosaic_is_sampled_bilinearly_across_tiles(terrain_cache):
    terrain_cache()
    sampler = choose("testland", BBOX, mode="cache").fetch
    sampler.fallback = no_3dep
    # Points in both tiles, on the seam between them, and between cell centres.
    points = [
        Point(-74.5, 44.5, srid=4326),
        Point(-73.6123, 44.2877, srid=4326),
        Point(-74.0, 44.75, srid=4326),
        Point(-74.00417, 44.30833, srid=4326),
    ]
    values, source = sampler(points)
    for p, value in zip(points, values, strict=True):
        # NAD83 and WGS84 differ by about a metre here, far under a cell: the plane
        # rises 100 m per degree (~80 km), so a metre is about a millimetre of height.
        assert value == pytest.approx(plane(p.x, p.y), abs=0.01)
    assert source["fallback_points"] == 0
    assert any("mosaic" in d for d in source["datasets"])
```

```python
@pytest.mark.unit
def test_an_unknown_mode_is_refused():
    with pytest.raises(ValueError, match="auto, cache, 3dep"):
        choose("testland", BBOX, mode="lidar")
```

The first test checks that the app falls back to the web service when there is no local file. The second checks the elevation math is accurate to 1 cm and that the network is never used. The third checks that a bad input is rejected.

Tests for the build_sample command, from section 2.2.3.1 and 2.2.3.3. The network is replaced with a fake so the tests are fast.

```python
@pytest.mark.django_db
def test_build_sample_fails_and_keeps_fixture_when_a_layer_is_empty(monkeypatch, tmp_path):
    no_campsites = {**EVERY_LAYER, "geodata.campsite": 0}
    _, fixture = _stub_build(monkeypatch, tmp_path, counts=no_campsites)

    with pytest.raises(CommandError, match="no rows for geodata.campsite"):
        call_command("build_sample")

    assert fixture.read_text() == "[]"
    assert not list(tmp_path.glob("*.tmp"))


@pytest.mark.django_db
def test_build_sample_fails_and_keeps_fixture_when_too_large(monkeypatch, tmp_path):
    _, fixture = _stub_build(monkeypatch, tmp_path, size=MAX_FIXTURE_BYTES + 1)

    with pytest.raises(CommandError, match="budget"):
        call_command("build_sample")

    assert fixture.read_text() == "[]"
    assert not list(tmp_path.glob("*.tmp"))


@pytest.mark.django_db
def test_build_sample_refuses_non_empty_database():
    WaterFeature.objects.create(source="nhd", source_id="x", geom=Point(0, 0, srid=4326))
    with pytest.raises(CommandError, match="empty database"):
        call_command("build_sample")
```

Each test covers one case of the private _check method. They check that bad data raises an error and that the saved file is left unchanged.

Tests for the production settings, from section 2.2.4. Each test runs the settings in a fresh Python process with different environment variables.

```python
def test_debug_off_without_secret_key_refuses_to_start():
    result = run_settings()
    assert result.returncode != 0
    assert "SECRET_KEY is not set" in result.stderr


def test_debug_is_off_by_default():
    result = run_settings(SECRET_KEY="test-only-key")
    debug, *_ = json.loads(result.stdout)
    assert debug is False


def test_https_hardening_only_behind_a_tls_proxy():
    plain = json.loads(run_settings(SECRET_KEY="test-only-key").stdout)
    proxied = json.loads(run_settings(SECRET_KEY="test-only-key", BEHIND_TLS_PROXY="True").stdout)
    assert plain[4:] == [False, None]
    assert proxied[4:] == [True, ["HTTP_X_FORWARDED_PROTO", "https"]]
```

These make sure the live site never runs in debug mode by accident, never starts without a secret key, and only uses HTTPS redirects behind Render's proxy.

Frontend tests for the peak labels on the map:

```typescript
test("metres convert to whole feet", () => {
  assert.equal(metresToFeet(1629), 5344); // Mount Marcy
  assert.equal(metresToFeet(1317.4), 4322);
  assert.equal(metresToFeet(0), 0);
});

test("a peak with no elevation shows just its name", () => {
  assert.equal(peakLabel("Noonmark Mountain", null), "Noonmark Mountain");
  assert.equal(peakLabel("Noonmark Mountain", undefined), "Noonmark Mountain");
  assert.equal(peakLabel("Noonmark Mountain", Number.NaN), "Noonmark Mountain");
  assert.equal(peakLabel("Noonmark Mountain", "1100"), "Noonmark Mountain");
  assert.equal(elevationLabel(null), null);
});
```

The function being tested:

```typescript
export function peakLabel(name: unknown, elevationM: unknown): string {
  const title = typeof name === "string" ? name.trim() : "";
  const elevation = elevationLabel(elevationM);
  return [title, elevation].filter(Boolean).join(" · ");
}
```

The conversion is checked against a real value, Mount Marcy at 1,629 m or 5,344 ft. Missing or bad elevations show just the name instead of a broken label.

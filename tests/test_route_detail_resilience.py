"""
The trail detail must not 500 at the demo (TM05-198).

Two real failures, both found by clicking trails: a local database behind the code
(Elk Lake - Marcy Trail; the migration guard at the end of this file) and a
self-intersecting terrain zone that made PostGIS raise a GEOS TopologyException for the
Northville-Placid Trail. And the rule they led to: when a derived part of the detail cannot
be produced, the trail is still served, the failure is logged, and the response says which
part is unavailable.

Geometry is built in EPSG:5070 metres along a straight east-west line, as in
test_api_routes.py. 3DEP and Open-Meteo are stubbed, so nothing touches the network.
"""

import copy
import importlib.util
import json
import logging
from pathlib import Path

import pytest
from django.contrib.gis.geos import LineString, MultiLineString, MultiPolygon, Point, Polygon
from django.db.migrations.recorder import MigrationRecorder
from rest_framework.test import APIClient

from analysis.analyses import elevation
from geodata.models import METRIC_SRID, Campsite, TrailRoute
from terrain.along import route_terrain
from terrain.models import TerrainZone

pytestmark = [pytest.mark.django_db, pytest.mark.integration]

X0, Y0 = 1_770_000.0, 2_550_000.0
ROOT = Path(__file__).resolve().parent.parent
FORECAST = json.loads((Path(__file__).parent / "fixtures" / "open_meteo_forecast.json").read_text())


@pytest.fixture(autouse=True)
def no_network(monkeypatch):
    monkeypatch.setattr(
        "analysis.analyses.weather.fetch_json", lambda url, params: copy.deepcopy(FORECAST)
    )
    monkeypatch.setattr(
        elevation,
        "post_samples",
        lambda points: {
            "samples": [
                {"locationId": i, "value": "500", "resolution": 1, "attributes": {}}
                for i in range(len(points))
            ]
        },
    )


def metric_line(*coords):
    return LineString([(X0 + x, Y0 + y) for x, y in coords], srid=METRIC_SRID)


def make_route(osm_id=1, length=4000):
    geom = MultiLineString(metric_line((0, 0), (length, 0)), srid=METRIC_SRID)
    return TrailRoute.objects.create(
        source=TrailRoute.Source.OSM,
        source_id=f"relation/{osm_id}",
        osm_id=osm_id,
        name="Test Trail",
        geom=geom.transform(4326, clone=True),
        length_m=length,
        member_way_ids=[10, 11],
    )


def make_site(source_id, along, off=60):
    return Campsite.objects.create(
        source=Campsite.Source.OSM,
        source_id=source_id,
        name=source_id,
        geom=Point(X0 + along, Y0 + off, srid=METRIC_SRID).transform(4326, clone=True),
    )


def self_intersecting_zone(layer="exposure"):
    """A zone whose ring crosses itself where the trail runs through it: the shape of the
    100 merged zones that the 5070 -> 4326 -> 5070 round trip left invalid in the
    Adirondacks data. Its two lobes straddle the trail at 500-1000 m along it."""
    ring = [
        (X0 + 500, Y0 - 50),
        (X0 + 1000, Y0 - 50),
        (X0 + 500, Y0 + 80),
        (X0 + 1000, Y0 + 80),
        (X0 + 500, Y0 - 50),
    ]
    polygon = Polygon(ring, srid=METRIC_SRID)
    assert not polygon.valid, "the fixture must reproduce an invalid zone"
    return TerrainZone.objects.create(
        region="adirondacks",
        layer=layer,
        zone_class="high",
        tile="",
        area_m2=abs(polygon.area),
        geom=MultiPolygon(polygon, srid=METRIC_SRID).transform(4326, clone=True),
    )


# --- the Northville-Placid failure: an invalid terrain zone ----------------------------


def test_a_self_intersecting_zone_still_gives_terrain_along():
    self_intersecting_zone()

    result = route_terrain(metric_line((0, 0), (4000, 0)))

    assert result["status"] == "ok"
    exposed = next(t for t in result["totals"] if t["layer"] == "exposure")
    assert exposed["length_m"] > 0


def test_a_route_through_a_self_intersecting_zone_is_served():
    make_route()
    make_site("site", along=1500)
    self_intersecting_zone()

    response = APIClient().get("/api/routes/1/")

    assert response.status_code == 200
    body = response.json()
    assert body["terrain_along"]["status"] == "ok"
    assert body["unavailable"] == []


# --- missing derived data: what a half-built local database looks like -----------------


def test_a_trail_with_no_derived_data_is_served_with_each_part_marked():
    # No CampsiteFacts, no TerrainFacts, no access, no terrain zones: what a database
    # has before enrich_campsites, make terrain and compute_access have run.
    make_route()
    make_site("raw", along=1000)

    response = APIClient().get("/api/routes/1/")

    assert response.status_code == 200
    body = response.json()
    assert body["name"] == "Test Trail"
    assert body["profile"]["status"] == "ok"
    assert body["terrain_along"]["status"] == "unavailable"
    assert body["unavailable"] == []
    (site,) = body["campsites"]["items"]
    assert site["id"] == "raw"
    assert (site["score"], site["score_status"]) == (None, "pending")
    assert site["terrain"] is None
    assert site["access"] is None


def test_a_derived_part_that_fails_is_logged_and_marked_unavailable(monkeypatch, caplog):
    def broken(*args, **kwargs):
        raise RuntimeError("simulated failure")

    monkeypatch.setattr("api.routes.connections", broken)
    monkeypatch.setattr("api.routes.route_terrain", broken)
    monkeypatch.setattr("api.routes.terrain_payload.badges", broken)
    make_route()
    make_site("a", along=1000)
    make_site("b", along=2000)

    with caplog.at_level(logging.ERROR, logger="api.routes"):
        response = APIClient().get("/api/routes/1/")

    assert response.status_code == 200
    body = response.json()
    # The trail itself, and every part that did work, are still there.
    assert body["name"] == "Test Trail"
    assert body["profile"]["status"] == "ok"
    assert [site["id"] for site in body["campsites"]["items"]] == ["a", "b"]
    assert body["campsites"]["items"][0]["distance_along_m"] == pytest.approx(1000, abs=1)
    # The parts that failed are empty in their usual shape, and named.
    assert body["connections"] == []
    assert body["terrain_along"]["status"] == "unavailable"
    for site in body["campsites"]["items"]:
        assert site["score_status"] == "not_available"
        assert site["terrain"] is None and site["access"] is None
    sections = {entry["section"]: entry for entry in body["unavailable"]}
    assert set(sections) == {"connections", "terrain_along", "campsites"}
    assert sections["campsites"]["campsites"] == ["a", "b"]
    # And logged with the traceback, not swallowed.
    logged = [r for r in caplog.records if r.exc_info]
    assert {r.getMessage().split(":")[0] for r in logged} >= {"route 1 connections"}
    assert any("simulated failure" in str(r.exc_info[1]) for r in logged)


def test_the_way_trail_endpoint_degrades_the_same_way(monkeypatch):
    monkeypatch.setattr(
        "api.routes.connections", lambda *a: (_ for _ in ()).throw(RuntimeError("down"))
    )
    route = make_route()
    from geodata.models import Trail

    Trail.objects.create(
        source=Trail.Source.OSM,
        source_id="way/10",
        name="Test Trail",
        geom=route.geom,
    )

    response = APIClient().get("/api/trails/way/10/trail/")

    assert response.status_code == 200
    assert [entry["section"] for entry in response.json()["unavailable"]] == ["connections"]


# --- the Elk Lake - Marcy failure: a database behind the code ---------------------------


def load_guard():
    spec = importlib.util.spec_from_file_location(
        "require_migrations", ROOT / "scripts" / "require_migrations.py"
    )
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_the_guard_passes_when_every_migration_is_applied(capsys):
    assert load_guard().main() == 0


def test_the_guard_names_an_unapplied_migration_and_refuses(monkeypatch, capsys):
    # The state that served the 500: enrichment.0004_campsite_access not applied.
    applied = MigrationRecorder.applied_migrations

    def behind(self):
        rows = applied(self)
        rows.pop(("enrichment", "0004_campsite_access"), None)
        return rows

    monkeypatch.setattr(MigrationRecorder, "applied_migrations", behind)

    assert load_guard().main() == 1
    out = capsys.readouterr().out
    assert "enrichment.0004_campsite_access" in out
    assert "manage.py migrate" in out


@pytest.mark.parametrize("target", ["backend", "dev", "dev-phone"])
def test_every_make_target_that_starts_django_checks_migrations_first(target):
    makefile = (ROOT / "Makefile").read_text()
    recipe = makefile.split(f"\n{target}:", 1)[1].split("\n\n", 1)[0]
    # Lines that run something, not the @echo banners that mention runserver.
    commands = [line for line in recipe.splitlines() if line.strip() and "@echo" not in line]
    guard = next(i for i, line in enumerate(commands) if "scripts/require_migrations.py" in line)
    server = next(i for i, line in enumerate(commands) if "manage.py runserver" in line)
    assert guard < server

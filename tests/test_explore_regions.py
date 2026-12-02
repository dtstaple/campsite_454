"""
The map's region and area selector: the `areas` in regions.yml and what GET /api/regions/
serves for them. An area is one PAD-US unit, so its extent, interior point and outline come
from the public land table, and a unit that is not loaded is left out rather than guessed.
"""

import pytest
import yaml
from django.contrib.gis.geos import MultiPolygon, Polygon
from django.utils import timezone
from rest_framework.test import APIClient

from geodata.models import IngestRun, PublicLand
from pipeline.regions import RegionConfigError, load_areas, load_regions


def write_config(tmp_path, regions):
    path = tmp_path / "regions.yml"
    path.write_text(yaml.safe_dump({"regions": regions}))
    return path


def test_shipped_areas_belong_to_shipped_regions_with_unique_ids():
    areas = load_areas()
    assert set(areas) == set(load_regions())
    assert areas["adirondacks"][0].label == "High Peaks"
    assert areas["adirondacks"][0].padus == "High Peaks Wilderness"
    for region in areas.values():
        ids = [area.id for area in region]
        assert len(ids) == len(set(ids))


def test_a_region_without_areas_has_none(tmp_path):
    path = write_config(tmp_path, {"testland": {"bbox": [-74, 44, -73, 45]}})
    assert load_areas(path) == {"testland": ()}


@pytest.mark.parametrize(
    "areas, message",
    [
        ("High Peaks", "must be a list"),
        ([{"id": "a", "label": "A"}], "needs id, label and padus"),
        (
            [{"id": "a", "label": "A", "padus": "X"}, {"id": "a", "label": "B", "padus": "Y"}],
            "repeats",
        ),
    ],
)
def test_malformed_areas_are_rejected(tmp_path, areas, message):
    path = write_config(tmp_path, {"testland": {"bbox": [-74, 44, -73, 45], "areas": areas}})
    with pytest.raises(RegionConfigError, match=message):
        load_areas(path)


def make_unit(name, west, south, east, north, source_id="padus/1"):
    square = Polygon.from_bbox((west, south, east, north))
    square.srid = 4326
    return PublicLand.objects.create(
        source=PublicLand.Source.PADUS,
        source_id=source_id,
        name=name,
        geom=MultiPolygon(square, srid=4326),
        manager="State Department of Conservation",
        designation="State Wilderness",
        public_access=PublicLand.Access.OPEN,
        gap_status=PublicLand.GapStatus.PERMANENT_NATURAL,
    )


@pytest.mark.django_db
@pytest.mark.integration
def test_regions_serve_loaded_areas_from_their_padus_units():
    make_unit("High Peaks Wilderness", -74.2, 44.0, -73.8, 44.3)
    IngestRun.objects.create(
        source="padus", region="adirondacks", started_at=timezone.now(), status="partial"
    )

    by_id = {region["id"]: region for region in APIClient().get("/api/regions/").json()}
    adirondacks = by_id["adirondacks"]

    assert adirondacks["loaded"] is True
    assert by_id["maine"]["loaded"] is False
    west, south, east, north = load_regions()["adirondacks"].bbox
    assert adirondacks["center"] == [(west + east) / 2, (south + north) / 2]

    # Only the unit that is loaded: the other configured areas are left out.
    [area] = adirondacks["areas"]
    assert (area["id"], area["label"], area["unit"]) == (
        "high-peaks",
        "High Peaks",
        "High Peaks Wilderness",
    )
    assert area["bbox"] == [-74.2, 44.0, -73.8, 44.3]
    lon, lat = area["center"]
    assert -74.2 < lon < -73.8 and 44.0 < lat < 44.3
    assert area["outline"]["type"] in {"Polygon", "MultiPolygon"}


@pytest.mark.django_db
@pytest.mark.integration
def test_a_unit_outside_its_region_is_not_its_area():
    # A unit of the same name somewhere else entirely is not the Adirondack one.
    make_unit("High Peaks Wilderness", -120.2, 40.0, -119.8, 40.3)
    by_id = {region["id"]: region for region in APIClient().get("/api/regions/").json()}
    assert by_id["adirondacks"]["areas"] == []
    assert by_id["adirondacks"]["loaded"] is False

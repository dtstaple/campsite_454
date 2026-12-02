"""
Roadmap regions (TM05-199): regions.yml entries marked `status: planned`.

The map's region picker lists them, disabled, under "Coming soon"; nothing else may treat
one as a region with data. So the loader keeps them out of everything the pipeline and
the Discover filters iterate, get_region() refuses them, and GET /api/regions/ serves them
last, never `loaded`.
"""

import pytest
import yaml
from django.core.management import call_command
from django.utils import timezone
from rest_framework.test import APIClient

from geodata.models import IngestRun
from pipeline.regions import (
    PlannedRegionError,
    RegionConfigError,
    UnknownRegionError,
    get_region,
    list_regions,
    load_areas,
    load_planned,
    load_regions,
)

ROADMAP = ["colorado-rockies", "wind-river-wy", "chugach-ak", "scottish-highlands"]
LABELS = ["Colorado Rockies", "Wind River Range, Wyoming", "Chugach, Alaska", "Scottish Highlands"]


def write_config(tmp_path, regions):
    tmp_path.mkdir(parents=True, exist_ok=True)
    path = tmp_path / "regions.yml"
    path.write_text(yaml.safe_dump({"regions": regions}, sort_keys=False))
    return path


@pytest.mark.unit
def test_the_shipped_roadmap_is_the_four_planned_regions():
    planned = load_planned()
    assert list(planned) == ROADMAP
    assert [aoi.label for aoi in planned.values()] == LABELS
    for aoi in planned.values():
        assert aoi.notes, f"{aoi.name} documents what promoting it would need"


@pytest.mark.unit
def test_planned_regions_are_kept_out_of_everything_the_pipeline_iterates():
    assert not set(ROADMAP) & set(load_regions())
    assert not set(ROADMAP) & set(list_regions())
    assert not set(ROADMAP) & set(load_areas())


@pytest.mark.unit
@pytest.mark.parametrize("name", ROADMAP)
def test_get_region_refuses_a_planned_region_and_says_how_to_promote_it(name):
    with pytest.raises(PlannedRegionError) as err:
        get_region(name)
    assert isinstance(err.value, UnknownRegionError)  # so every caller's handling still applies
    assert "status: planned" in str(err.value)


@pytest.mark.unit
def test_a_planned_box_never_overlaps_a_live_one():
    """regionAt() in the frontend assumes the boxes do not overlap; promotion must keep that."""
    live = load_regions().values()
    for planned in load_planned().values():
        w, s, e, n = planned.bbox
        for aoi in live:
            lw, ls, le, ln = aoi.bbox
            assert e <= lw or w >= le or n <= ls or s >= ln, f"{planned.name} overlaps {aoi.name}"


@pytest.mark.unit
def test_promoting_a_region_is_deleting_its_status_line(tmp_path):
    body = {"label": "Testland", "bbox": [-74.0, 44.0, -73.0, 45.0]}
    marked = {**body, "status": "planned"}
    planned = write_config(tmp_path / "a", {"live": body, "testland": marked})
    promoted = write_config(tmp_path / "b", {"live": body, "testland": body})

    assert list(load_regions(planned)) == ["live"] and list(load_planned(planned)) == ["testland"]
    assert list(load_regions(promoted)) == ["live", "testland"] and load_planned(promoted) == {}
    assert get_region("testland", promoted).label == "Testland"


@pytest.mark.unit
def test_an_unknown_status_is_a_config_error(tmp_path):
    path = write_config(tmp_path, {"x": {"bbox": [-74, 44, -73, 45], "status": "soon"}})
    with pytest.raises(RegionConfigError, match="status 'soon'"):
        load_regions(path)


@pytest.mark.unit
def test_the_ingest_command_refuses_a_planned_region():
    with pytest.raises(Exception, match="planned"):
        call_command("ingest", "osm-trails", "scottish-highlands")


@pytest.mark.django_db
@pytest.mark.integration
def test_the_regions_endpoint_serves_the_roadmap_last_and_never_loaded():
    # Even a stray run recorded under a planned name does not make it selectable.
    IngestRun.objects.create(
        source="padus", region="chugach-ak", started_at=timezone.now(), status="success"
    )
    regions = APIClient().get("/api/regions/").json()

    statuses = [r["status"] for r in regions]
    assert statuses == ["live"] * len(load_regions()) + ["planned"] * len(ROADMAP)
    planned = [r for r in regions if r["status"] == "planned"]
    assert [r["label"] for r in planned] == LABELS
    for entry in planned:
        assert (entry["loaded"], entry["trails"], entry["areas"]) == (False, 0, [])
        assert len(entry["bbox"]) == 4 and len(entry["center"]) == 2

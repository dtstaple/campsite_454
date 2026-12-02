"""
The configured regions (TM05-102), for the Discover page's region selector and the map's
region and area selector.

    GET /api/regions/

From backend/pipeline/regions.yml, the same config the ingest reads, with how many named
trails each one holds, so a page can show which regions have data yet. `loaded` says whether
any ingest has run for the region (an IngestRun that succeeded, fully or in part), which is
what the map's selector offers; a region with none would fly the map to a blank area.

Each region also carries its `center` (the middle of its box, where the map's weather strip
asks for a region-wide forecast) and its `areas`: the smaller places in regions.yml, each
one PAD-US unit. An area's `bbox`, `center` (a point inside the unit, never outside a
crescent-shaped one) and simplified `outline` come from that unit's geometry in PostGIS.
An area whose unit is not loaded is left out rather than guessed.

`status` is "live", or "planned" for a roadmap region (TM05-199): those come after the live
ones, with no trails, no areas and `loaded` false, and the picker lists them disabled under
"Coming soon". A planned region is never `loaded`, whatever runs exist, so no client that
offers loaded regions can offer one.
"""

import json

from django.db import connection
from rest_framework.decorators import api_view
from rest_framework.response import Response

from api.layers import envelope
from geodata.models import IngestRun, PublicLand, TrailRoute
from pipeline.regions import LIVE, PLANNED, load_areas, load_planned, load_regions

#: Outline simplification in degrees (~200 m): enough to draw the area's edge at the zooms
#: the selector flies to, at a few kilobytes per area.
OUTLINE_TOLERANCE_DEG = 0.002
#: Coordinate decimals in the outline (~1 m).
OUTLINE_DECIMALS = 5


def _area_geometry(units: list[str], bbox) -> dict[str, dict]:
    """Extent, interior point and simplified outline of each named PAD-US unit inside
    `bbox`, keyed by unit name. One query for the whole region."""
    if not units:
        return {}
    table = PublicLand._meta.db_table
    sql = f"""
        SELECT name, ST_XMin(ext), ST_YMin(ext), ST_XMax(ext), ST_YMax(ext),
               ST_X(inside), ST_Y(inside), ST_AsGeoJSON(outline, %s)
        FROM (
            SELECT name,
                   ST_Extent(geom)::geometry AS ext,
                   ST_PointOnSurface(ST_Collect(geom)) AS inside,
                   ST_SimplifyPreserveTopology(
                       ST_CollectionExtract(ST_Collect(geom), 3), %s
                   ) AS outline
            FROM "{table}"
            WHERE name = ANY(%s) AND geom && ST_MakeEnvelope(%s, %s, %s, %s, 4326)
            GROUP BY name
        ) units
    """
    with connection.cursor() as cursor:
        cursor.execute(sql, [OUTLINE_DECIMALS, OUTLINE_TOLERANCE_DEG, units, *bbox])
        rows = cursor.fetchall()
    return {
        name: {
            "bbox": [round(v, 5) for v in (west, south, east, north)],
            "center": [round(lon, 5), round(lat, 5)],
            "outline": json.loads(outline),
        }
        for name, west, south, east, north, lon, lat, outline in rows
    }


def _centre(bbox) -> list[float]:
    west, south, east, north = bbox
    return [round((west + east) / 2, 5), round((south + north) / 2, 5)]


def _planned(name: str, area) -> dict:
    return {
        "id": name,
        "label": area.label,
        "status": PLANNED,
        "bbox": list(area.bbox),
        "center": _centre(area.bbox),
        "states": list(area.states),
        "trails": 0,
        "loaded": False,
        "areas": [],
    }


@api_view(["GET"])
def regions_view(request):
    configured = load_areas()
    loaded = set(
        IngestRun.objects.filter(
            status__in=[IngestRun.Status.SUCCESS, IngestRun.Status.PARTIAL]
        ).values_list("region", flat=True)
    )
    out = []
    for name, area in load_regions().items():
        trails = TrailRoute.objects.exclude(name="").filter(geom__bboverlaps=envelope(area.bbox))
        explore = configured.get(name, ())
        found = _area_geometry([unit.padus for unit in explore], area.bbox)
        out.append(
            {
                "id": name,
                "label": area.label,
                "status": LIVE,
                "bbox": list(area.bbox),
                "center": _centre(area.bbox),
                "states": list(area.states),
                "trails": trails.count(),
                "loaded": name in loaded,
                "areas": [
                    {"id": unit.id, "label": unit.label, "unit": unit.padus, **found[unit.padus]}
                    for unit in explore
                    if unit.padus in found
                ],
            }
        )
    out.extend(_planned(name, area) for name, area in load_planned().items())
    return Response(out)

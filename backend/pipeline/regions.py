"""
Loader for the region config.

Regions come from regions.yml so that adding an area of interest is a config change
rather than a code change -- the rule in CLAUDE.md section 7 that areas of interest never
come from hardcoded bounding boxes.

Results are cached per file path. Tests that need a different config pass an explicit
path, which caches separately and leaves the shipped config untouched.

A region marked `status: planned` (TM05-199) is on the roadmap: the map's region picker lists
it under "Coming soon", and nothing else sees it. load_regions(), list_regions() and
load_areas() leave it out, so the ingests, the terrain and routing builds, the viewshed and
the Discover filters never run against an area with no data, and get_region() refuses it
with PlannedRegionError. Promoting one is deleting that line; load_planned() lists them.
"""

from dataclasses import dataclass
from functools import cache
from pathlib import Path

import yaml

from pipeline.aoi import AreaOfInterest

DEFAULT_CONFIG_PATH = Path(__file__).resolve().parent / "regions.yml"


class RegionConfigError(Exception):
    """The region config is missing, unreadable, or structurally wrong."""


class UnknownRegionError(RegionConfigError):
    """A region was requested that the config does not define."""


class PlannedRegionError(UnknownRegionError):
    """A region was requested that the config lists as planned: it has no data yet."""


LIVE = "live"
PLANNED = "planned"
STATUSES = (LIVE, PLANNED)


def _status(name: str, body: dict, path: Path) -> str:
    status = body.get("status", LIVE)
    if status not in STATUSES:
        raise RegionConfigError(
            f"{path}: region '{name}' has status {status!r}; expected one of {', '.join(STATUSES)}"
        )
    return status


def _parse(raw: object, path: Path) -> dict[str, tuple[AreaOfInterest, str]]:
    if not isinstance(raw, dict) or "regions" not in raw:
        raise RegionConfigError(f"{path}: expected a top-level 'regions:' mapping")

    entries = raw["regions"]
    if not isinstance(entries, dict) or not entries:
        raise RegionConfigError(f"{path}: 'regions' must be a non-empty mapping")

    areas: dict[str, tuple[AreaOfInterest, str]] = {}
    for name, body in entries.items():
        if not isinstance(body, dict):
            raise RegionConfigError(f"{path}: region '{name}' must be a mapping")
        if "bbox" not in body:
            raise RegionConfigError(f"{path}: region '{name}' is missing 'bbox'")

        aoi = AreaOfInterest(
            name=name,
            label=body.get("label", name),
            bbox=tuple(body["bbox"]),
            states=tuple(body.get("states", ())),
            notes=(body.get("notes") or "").strip(),
        )
        areas[name] = (aoi, _status(name, body, path))
    return areas


@cache
def _load(path: Path | str | None = None) -> dict[str, tuple[AreaOfInterest, str]]:
    """Every configured region with its status, keyed by name. Cached per path."""
    config_path = Path(path) if path is not None else DEFAULT_CONFIG_PATH
    try:
        raw = yaml.safe_load(config_path.read_text())
    except FileNotFoundError as exc:
        raise RegionConfigError(f"No region config at {config_path}") from exc
    except yaml.YAMLError as exc:
        raise RegionConfigError(f"{config_path} is not valid YAML: {exc}") from exc

    return _parse(raw, config_path)


@cache
def load_regions(path: Path | str | None = None) -> dict[str, AreaOfInterest]:
    """Every live region (not `status: planned`), keyed by name, in config order."""
    return {name: aoi for name, (aoi, status) in _load(path).items() if status == LIVE}


@cache
def load_planned(path: Path | str | None = None) -> dict[str, AreaOfInterest]:
    """The roadmap regions (`status: planned`), keyed by name, in config order."""
    return {name: aoi for name, (aoi, status) in _load(path).items() if status == PLANNED}


def get_region(name: str, path: Path | str | None = None) -> AreaOfInterest:
    """One live region by name, or UnknownRegionError listing what is available
    (PlannedRegionError for a roadmap region, which has no data to work on)."""
    areas = load_regions(path)
    if name in load_planned(path):
        raise PlannedRegionError(
            f"Region '{name}' is planned (status: planned in regions.yml) and has no data. "
            "Delete that line to make it live, then ingest it."
        )
    try:
        return areas[name]
    except KeyError:
        raise UnknownRegionError(
            f"Unknown region '{name}'. Available: {', '.join(sorted(areas))}"
        ) from None


@dataclass(frozen=True)
class ExploreArea:
    """A smaller place inside a region, for the map's region selector. Not an ingest
    extent: its boundary is the PAD-US unit named `padus` (see regions.yml)."""

    id: str
    label: str
    padus: str


@cache
def load_areas(path: Path | str | None = None) -> dict[str, tuple[ExploreArea, ...]]:
    """Each live region's `areas`, in config order, keyed by region name (empty when none)."""
    config_path = Path(path) if path is not None else DEFAULT_CONFIG_PATH
    live = load_regions(path)  # The same file, so the same errors for a missing or broken one.
    raw = yaml.safe_load(config_path.read_text())["regions"]
    areas: dict[str, tuple[ExploreArea, ...]] = {}
    for name, body in raw.items():
        if name not in live:
            continue
        entries = body.get("areas") or []
        if not isinstance(entries, list):
            raise RegionConfigError(f"{config_path}: region '{name}' areas must be a list")
        parsed = []
        for entry in entries:
            if not isinstance(entry, dict) or not {"id", "label", "padus"} <= set(entry):
                raise RegionConfigError(
                    f"{config_path}: every area in '{name}' needs id, label and padus"
                )
            parsed.append(ExploreArea(str(entry["id"]), str(entry["label"]), str(entry["padus"])))
        ids = [area.id for area in parsed]
        if len(ids) != len(set(ids)):
            raise RegionConfigError(f"{config_path}: region '{name}' repeats an area id")
        areas[name] = tuple(parsed)
    return areas


def list_regions(path: Path | str | None = None) -> list[str]:
    """Configured region names, sorted."""
    return sorted(load_regions(path))

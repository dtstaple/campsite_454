"""
Refuse to start the dev server against a database that is behind the code (TM05-198).

`make backend`, `make dev` and `make dev-phone` run this first. Django's runserver only
prints a warning for unapplied migrations, easy to miss among the startup lines; the
server then runs code that selects columns the database doesn't have, and the first
request that touches them is a 500. That is how the trail panel broke after TM05-171
added the campsite access columns: enrichment.0004_campsite_access was never applied.

Exits 0 when every migration is applied, 1 (naming them, with the fix) when not.
`make doctor` reports the same thing among its other checks.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parent.parent / "backend"
FIX = ".venv/bin/python backend/manage.py migrate"


def unapplied() -> list[str]:
    """`app.migration` for each migration the database has not applied, in plan order."""
    from django.db import connection
    from django.db.migrations.executor import MigrationExecutor

    executor = MigrationExecutor(connection)
    plan = executor.migration_plan(executor.loader.graph.leaf_nodes())
    return [f"{migration.app_label}.{migration.name}" for migration, _ in plan]


def _setup_django() -> None:
    from django.conf import settings

    if settings.configured:
        return
    sys.path.insert(0, str(BACKEND))
    os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
    import django

    django.setup()


def main() -> int:
    _setup_django()
    pending = unapplied()
    if not pending:
        return 0
    print(f"The database is {len(pending)} migration(s) behind the code:")
    for name in pending:
        print(f"  {name}")
    print("The server would answer requests that touch them with HTTP 500.")
    print(f"FIX: {FIX}")
    return 1


if __name__ == "__main__":
    sys.exit(main())

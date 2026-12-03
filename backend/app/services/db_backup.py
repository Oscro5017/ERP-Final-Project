"""Nightly SQLite backups of the live database, their retention, and restore.

Backups are taken with SQLite's online backup API, so the service can keep running
in WAL mode while a copy is made. Each copy is written under a temporary name,
checked with ``PRAGMA integrity_check`` and only then given its final name, so a
crash never leaves a half-written file that looks like a good backup.

Encrypted columns stay encrypted inside a backup. Restoring one is only useful
with the same ENCRYPTION_KEY, which is why restore checks the encryption canary.
"""

from __future__ import annotations

import logging
import os
import re
import shutil
import sqlite3
from dataclasses import dataclass
from datetime import date, datetime
from pathlib import Path
from urllib.parse import quote

from sqlalchemy import create_engine
from sqlalchemy.engine import URL

from ..config import SQLITE_PREFIX, Settings
from ..migrations import _best_effort_secure_backup_path
from .encryption_canary import encryption_canary_status

logger = logging.getLogger("erp.backup")

AUTO_TAG = "auto"
# Taken by deploy/install-release.sh before new code (and its migrations) starts. Kept apart from
# the nightly copies so that an update never pushes a nightly copy out of retention, or the reverse.
PRE_UPDATE_TAG = "pre-update"
PRE_RESTORE_TAG = "pre-restore"
PARTIAL_SUFFIX = ".partial"
_STAMP_FORMAT = "%Y%m%d-%H%M%S"
_TAGGED_NAME = re.compile(r"^(?P<stem>.+)-(?P<tag>auto|pre-update)-(?P<stamp>\d{8}-\d{6})\.db$")
DEFAULT_KEEP_PRE_UPDATE = 5
# Keep this much free space beyond the size of the copy itself.
_FREE_SPACE_MARGIN_BYTES = 64 * 1024 * 1024


class BackupError(RuntimeError):
    pass


@dataclass(frozen=True)
class BackupFile:
    path: Path
    taken_at: datetime


@dataclass(frozen=True)
class BackupResult:
    path: Path
    size_bytes: int
    removed: list[Path]


def database_path_from_url(database_url: str) -> Path | None:
    """The file behind a sqlite:/// URL, or None for in-memory or non-SQLite databases."""
    if not database_url.startswith(SQLITE_PREFIX):
        return None
    raw = database_url[len(SQLITE_PREFIX):]
    if not raw or raw.startswith(":memory:") or raw.startswith("file:"):
        return None
    return Path(raw).expanduser().resolve()


def _restrict_file(path: Path) -> None:
    if os.name != "nt":
        path.chmod(0o600)
    else:
        _best_effort_secure_backup_path(path, is_directory=False)


def _integrity_ok(path: Path) -> bool:
    connection = sqlite3.connect(path)
    try:
        row = connection.execute("PRAGMA integrity_check").fetchone()
    except sqlite3.DatabaseError:
        return False
    finally:
        connection.close()
    return row is not None and row[0] == "ok"


def _copy_database(source: Path, destination: Path) -> None:
    """Online copy of source into destination, including committed WAL content."""
    source_connection = sqlite3.connect(f"file:{quote(source.as_posix(), safe='/:')}?mode=ro", uri=True)
    try:
        destination_connection = sqlite3.connect(destination)
        try:
            source_connection.backup(destination_connection)
            # The copy is a standalone file: keep it in rollback-journal mode so it never needs -wal/-shm.
            destination_connection.execute("PRAGMA journal_mode=DELETE")
        finally:
            destination_connection.close()
    finally:
        source_connection.close()


def _check_free_space(source: Path, backup_dir: Path) -> None:
    needed = source.stat().st_size + _FREE_SPACE_MARGIN_BYTES
    free = shutil.disk_usage(backup_dir).free
    if free < needed:
        raise BackupError(
            f"Not enough free space in the backup folder: {free // (1024 * 1024)} MB free, "
            f"about {needed // (1024 * 1024)} MB needed."
        )


def _snapshot(source: Path, backup_dir: Path, tag: str, now: datetime) -> Path:
    if not source.is_file():
        raise BackupError(f"Database file not found: {source}")
    backup_dir.mkdir(parents=True, exist_ok=True)
    _best_effort_secure_backup_path(backup_dir)
    _check_free_space(source, backup_dir)

    final = backup_dir / f"{source.stem}-{tag}-{now.strftime(_STAMP_FORMAT)}.db"
    if final.exists():
        raise BackupError(f"A backup with this name already exists: {final.name}")
    partial = final.with_name(final.name + PARTIAL_SUFFIX)
    try:
        _copy_database(source, partial)
        _restrict_file(partial)
        if not _integrity_ok(partial):
            raise BackupError("The backup copy failed SQLite integrity_check.")
        os.replace(partial, final)
    except BackupError:
        partial.unlink(missing_ok=True)
        raise
    except Exception as exc:
        partial.unlink(missing_ok=True)
        raise BackupError(f"Database backup failed: {type(exc).__name__}") from exc
    return final


def list_backups(backup_dir: Path, stem: str | None = None, tag: str = AUTO_TAG) -> list[BackupFile]:
    """Nightly ("auto") or pre-update backups in backup_dir, newest first. Migration and pre-restore copies are never listed."""
    if not backup_dir.is_dir():
        return []
    found = []
    for path in backup_dir.iterdir():
        match = _TAGGED_NAME.match(path.name)
        if not match or not path.is_file() or match["tag"] != tag:
            continue
        if stem is not None and match["stem"] != stem:
            continue
        found.append(BackupFile(path, datetime.strptime(match["stamp"], _STAMP_FORMAT)))
    return sorted(found, key=lambda item: item.taken_at, reverse=True)


def list_auto_backups(backup_dir: Path, stem: str | None = None) -> list[BackupFile]:
    return list_backups(backup_dir, stem, AUTO_TAG)


def backups_to_keep(backups: list[BackupFile], keep_daily: int, keep_weekly: int) -> set[Path]:
    """Newest copy of each of the latest keep_daily days, plus of each of the latest keep_weekly ISO weeks."""
    ordered = sorted(backups, key=lambda item: item.taken_at, reverse=True)
    keep: set[Path] = set()
    days: set[date] = set()
    weeks: set[tuple[int, int]] = set()
    for item in ordered:
        day = item.taken_at.date()
        if day not in days and len(days) < keep_daily:
            days.add(day)
            keep.add(item.path)
        week = tuple(item.taken_at.isocalendar())[:2]
        if week not in weeks and len(weeks) < keep_weekly:
            weeks.add(week)
            keep.add(item.path)
    return keep


def prune_backups(backup_dir: Path, stem: str, keep_daily: int, keep_weekly: int) -> list[Path]:
    """Delete nightly backups outside the retention window and stale partial files. Returns what was removed."""
    backups = list_auto_backups(backup_dir, stem)
    keep = backups_to_keep(backups, keep_daily, keep_weekly)
    removed = []
    for item in backups:
        if item.path not in keep:
            item.path.unlink(missing_ok=True)
            removed.append(item.path)
    for partial in backup_dir.glob(f"{stem}-*.db{PARTIAL_SUFFIX}"):
        partial.unlink(missing_ok=True)
        removed.append(partial)
    return removed


def create_backup(
    database: Path,
    backup_dir: Path,
    keep_daily: int,
    keep_weekly: int,
    now: datetime | None = None,
) -> BackupResult:
    database = Path(database).resolve()
    backup_dir = Path(backup_dir).expanduser().resolve()
    if backup_dir == database.parent:
        raise BackupError("BACKUP_DIR must not be the folder that holds the live database.")
    path = _snapshot(database, backup_dir, AUTO_TAG, now or datetime.now())
    removed = prune_backups(backup_dir, database.stem, keep_daily, keep_weekly)
    return BackupResult(path=path, size_bytes=path.stat().st_size, removed=removed)


def create_pre_update_backup(
    database: Path,
    backup_dir: Path,
    keep: int = DEFAULT_KEEP_PRE_UPDATE,
    now: datetime | None = None,
) -> BackupResult:
    """Backup before installing new code; keeps the newest `keep` pre-update copies and never touches nightly ones."""
    database = Path(database).resolve()
    backup_dir = Path(backup_dir).expanduser().resolve()
    if backup_dir == database.parent:
        raise BackupError("BACKUP_DIR must not be the folder that holds the live database.")
    path = _snapshot(database, backup_dir, PRE_UPDATE_TAG, now or datetime.now())
    removed = []
    for item in list_backups(backup_dir, database.stem, PRE_UPDATE_TAG)[max(keep, 1):]:
        item.path.unlink(missing_ok=True)
        removed.append(item.path)
    return BackupResult(path=path, size_bytes=path.stat().st_size, removed=removed)


def run_scheduled_backup(settings: Settings) -> BackupResult | None:
    """Entry point for the nightly job; logs and returns None when backups are not configured."""
    database = database_path_from_url(settings.database_url)
    if database is None:
        logger.info("Nightly backup skipped: DATABASE_URL is not a SQLite file.")
        return None
    if not settings.backup_dir:
        level = logging.ERROR if settings.app_env.strip().lower() == "production" else logging.INFO
        logger.log(level, "Nightly backup skipped: BACKUP_DIR is not set.")
        return None
    result = create_backup(
        database,
        Path(settings.backup_dir),
        settings.backup_keep_daily,
        settings.backup_keep_weekly,
    )
    logger.info(
        "Nightly backup written to %s (%s KB); removed %s old file(s).",
        result.path.name,
        result.size_bytes // 1024,
        len(result.removed),
    )
    return result


def canary_status(path: Path) -> str:
    """Encryption canary of a database file, read-only, checked against the configured key."""
    url = URL.create(
        "sqlite",
        database=f"file:{quote(Path(path).resolve().as_posix(), safe='/:')}",
        query={"mode": "ro", "uri": "true"},
    )
    engine = create_engine(url)
    try:
        with engine.connect() as connection:
            return encryption_canary_status(connection)
    finally:
        engine.dispose()


def verify_backup(path: Path) -> str:
    """Raise BackupError unless path is a sound SQLite file whose canary matches the key. Returns the canary status."""
    path = Path(path).resolve()
    if not path.is_file():
        raise BackupError(f"Backup file not found: {path}")
    if not _integrity_ok(path):
        raise BackupError("The backup failed SQLite integrity_check.")
    status = canary_status(path)
    if status == "ไม่ตรง":
        raise BackupError("ENCRYPTION_KEY does not match this backup; restoring it would leave encrypted data unreadable.")
    return status


def restore_backup(source: Path, database: Path, backup_dir: Path, now: datetime | None = None) -> Path:
    """Replace the database with a verified backup. The service must be stopped first.

    The current database (with any WAL content) is copied into backup_dir as a
    pre-restore file before it is replaced. Returns the path of that copy.
    """
    source = Path(source).resolve()
    database = Path(database).resolve()
    backup_dir = Path(backup_dir).expanduser().resolve()
    if source == database:
        raise BackupError("The backup and the live database are the same file.")
    status = verify_backup(source)
    if status != "ปกติ":
        logger.warning("Restoring a backup without an encryption canary; its encrypted data was not key-checked.")

    pre_restore = _snapshot(database, backup_dir, PRE_RESTORE_TAG, now or datetime.now()) if database.exists() else None

    staged = database.with_name(database.name + ".restore" + PARTIAL_SUFFIX)
    try:
        _copy_database(source, staged)
        if not _integrity_ok(staged):
            raise BackupError("The staged restore copy failed SQLite integrity_check.")
        for suffix in ("-wal", "-shm"):
            Path(str(database) + suffix).unlink(missing_ok=True)
        os.replace(staged, database)
    except BackupError:
        staged.unlink(missing_ok=True)
        raise
    except Exception as exc:
        staged.unlink(missing_ok=True)
        raise BackupError(f"Restore failed: {type(exc).__name__}") from exc
    if os.name != "nt":
        database.chmod(0o600)
    return pre_restore

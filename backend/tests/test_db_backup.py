import io
import sqlite3
from datetime import datetime, timedelta
from pathlib import Path

import pytest
from apscheduler.schedulers.background import BackgroundScheduler
from cryptography.fernet import Fernet

from app import main
from app.config import Settings
from app.services import db_backup, secure_fields
from app.services.db_backup import (
    BackupError,
    BackupFile,
    backups_to_keep,
    create_backup,
    list_auto_backups,
    prune_backups,
    restore_backup,
    run_scheduled_backup,
    verify_backup,
)
from app.services.encryption_canary import ENCRYPTION_CANARY_KEY, ENCRYPTION_CANARY_PLAINTEXT
from scripts import db_backup as backup_cli


@pytest.fixture
def key(monkeypatch):
    value = Fernet.generate_key()
    monkeypatch.setattr(secure_fields, "_fernet", lambda: Fernet(value))
    return value


def make_database(path: Path, key: bytes, rows=("first",)) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(path)
    connection.execute("PRAGMA journal_mode=WAL")
    connection.execute("CREATE TABLE system_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)")
    connection.execute(
        "INSERT INTO system_meta VALUES (?, ?)",
        (ENCRYPTION_CANARY_KEY, Fernet(key).encrypt(ENCRYPTION_CANARY_PLAINTEXT.encode()).decode()),
    )
    connection.execute("CREATE TABLE notes (id INTEGER PRIMARY KEY, body TEXT)")
    connection.executemany("INSERT INTO notes (body) VALUES (?)", [(row,) for row in rows])
    connection.commit()
    connection.close()
    return path


def note_bodies(path: Path) -> list[str]:
    connection = sqlite3.connect(path)
    try:
        return [row[0] for row in connection.execute("SELECT body FROM notes ORDER BY id")]
    finally:
        connection.close()


def make_settings(key: bytes, database: Path, backup_dir: Path | None, **extra) -> Settings:
    return Settings(
        _env_file=None,
        encryption_key=key.decode("ascii"),
        database_url=f"sqlite:///{database.as_posix()}",
        backup_dir=str(backup_dir) if backup_dir else None,
        **extra,
    )


def test_backup_copies_committed_wal_data_while_the_database_is_open(tmp_path, key):
    database = make_database(tmp_path / "live" / "erp.db", key)
    holder = sqlite3.connect(database)
    holder.execute("INSERT INTO notes (body) VALUES ('still in the wal')")
    holder.commit()
    try:
        assert Path(str(database) + "-wal").exists()
        result = create_backup(database, tmp_path / "backups", 7, 8, now=datetime(2026, 12, 4, 2, 30))
    finally:
        holder.close()

    assert result.path.name == "erp-auto-20261204-023000.db"
    assert note_bodies(result.path) == ["first", "still in the wal"]
    assert not list((tmp_path / "backups").glob("*.partial"))
    assert not Path(str(result.path) + "-wal").exists()
    assert verify_backup(result.path) == "ปกติ"


def test_backup_refuses_the_live_database_folder(tmp_path, key):
    database = make_database(tmp_path / "erp.db", key)
    with pytest.raises(BackupError, match="must not be the folder"):
        create_backup(database, tmp_path, 7, 8)


def test_retention_keeps_newest_per_recent_day_and_week():
    start = datetime(2026, 12, 4, 2, 30)
    backups = [BackupFile(Path(f"b{i}.db"), start - timedelta(days=i)) for i in range(60)]
    backups.append(BackupFile(Path("same-day-older.db"), start - timedelta(hours=1)))

    keep = backups_to_keep(backups, keep_daily=7, keep_weekly=4)

    daily = {Path(f"b{i}.db") for i in range(7)}
    assert daily <= keep
    assert Path("same-day-older.db") not in keep
    # 2026-12-04 is a Friday. The daily copies already cover this ISO week and the last one
    # (b5 is Sunday 29 Nov), so the weekly rule adds the Sundays of the two weeks before.
    assert keep - daily == {Path("b12.db"), Path("b19.db")}


def test_prune_only_touches_nightly_files_of_this_database(tmp_path):
    backup_dir = tmp_path / "backups"
    backup_dir.mkdir()
    start = datetime(2026, 12, 4, 2, 30)
    for day in range(10):
        (backup_dir / f"erp-auto-{(start - timedelta(days=day)):%Y%m%d-%H%M%S}.db").write_bytes(b"x")
    untouched = [
        "erp-pre-phase1e-20261020-200045-507381.db",
        "erp-pre-restore-20261101-090000.db",
        "other-auto-20260101-023000.db",
    ]
    for name in untouched:
        (backup_dir / name).write_bytes(b"x")
    (backup_dir / "erp-auto-20261205-023000.db.partial").write_bytes(b"half")

    removed = prune_backups(backup_dir, "erp", keep_daily=3, keep_weekly=0)

    assert len(removed) == 8
    assert [item.taken_at.day for item in list_auto_backups(backup_dir, "erp")] == [4, 3, 2]
    for name in untouched:
        assert (backup_dir / name).exists()


def test_scheduled_backup_skips_without_backup_dir_and_runs_with_it(tmp_path, key, caplog):
    database = make_database(tmp_path / "live" / "erp.db", key)
    assert run_scheduled_backup(make_settings(key, database, None)) is None
    assert "BACKUP_DIR is not set" in caplog.text

    result = run_scheduled_backup(make_settings(key, database, tmp_path / "backups"))
    assert result is not None and result.path.exists()


def test_verify_rejects_corrupt_files_and_a_different_key(tmp_path, key, monkeypatch):
    broken = tmp_path / "broken.db"
    broken.write_bytes(b"not a database" * 100)
    with pytest.raises(BackupError, match="integrity"):
        verify_backup(broken)

    database = make_database(tmp_path / "erp.db", key)
    other = Fernet.generate_key()
    monkeypatch.setattr(secure_fields, "_fernet", lambda: Fernet(other))
    with pytest.raises(BackupError, match="ENCRYPTION_KEY does not match"):
        verify_backup(database)


def test_restore_replaces_the_database_and_keeps_the_previous_one(tmp_path, key):
    database = make_database(tmp_path / "live" / "erp.db", key, rows=("old",))
    backup = create_backup(database, tmp_path / "backups", 7, 8, now=datetime(2026, 12, 1, 2, 30)).path
    connection = sqlite3.connect(database)
    connection.execute("INSERT INTO notes (body) VALUES ('after backup')")
    connection.commit()
    connection.close()

    saved = restore_backup(backup, database, tmp_path / "backups", now=datetime(2026, 12, 4, 9, 0))

    assert note_bodies(database) == ["old"]
    assert saved.name == "erp-pre-restore-20261204-090000.db"
    assert note_bodies(saved) == ["old", "after backup"]
    assert not Path(str(database) + "-wal").exists()
    assert not list(database.parent.glob("*.partial"))


def test_restore_with_the_wrong_key_leaves_the_database_alone(tmp_path, key, monkeypatch):
    database = make_database(tmp_path / "live" / "erp.db", key, rows=("current",))
    foreign = make_database(tmp_path / "elsewhere" / "erp.db", Fernet.generate_key(), rows=("foreign",))

    with pytest.raises(BackupError, match="ENCRYPTION_KEY"):
        restore_backup(foreign, database, tmp_path / "backups")
    assert note_bodies(database) == ["current"]
    assert not (tmp_path / "backups").exists()


def test_cli_restore_needs_yes_and_create_lists_the_backup(tmp_path, key):
    database = make_database(tmp_path / "live" / "erp.db", key)
    settings = make_settings(key, database, tmp_path / "backups")

    output = io.StringIO()
    assert backup_cli.run(["create"], settings, output) == 0
    backup = list_auto_backups(tmp_path / "backups")[0].path

    output = io.StringIO()
    assert backup_cli.run(["list"], settings, output) == 0
    assert backup.name in output.getvalue()

    output = io.StringIO()
    assert backup_cli.run(["verify", str(backup)], settings, output) == 0
    assert output.getvalue().isascii() and "matches the key" in output.getvalue()

    output = io.StringIO()
    assert backup_cli.run(["restore", str(backup)], settings, output) == 2
    assert "--yes" in output.getvalue()
    assert not list((tmp_path / "backups").glob("*pre-restore*"))

    output = io.StringIO()
    assert backup_cli.run(["restore", str(backup), "--yes"], settings, output) == 0
    assert list((tmp_path / "backups").glob("*pre-restore*"))


def test_backup_job_is_registered_at_the_configured_time(tmp_path, key):
    settings = make_settings(key, tmp_path / "erp.db", tmp_path / "backups", backup_hour=3, backup_minute=15)
    scheduler = BackgroundScheduler()
    main.register_backup_jobs(scheduler, settings)
    job = scheduler.get_job("database_backup_daily")
    assert job is not None
    fields = {field.name: str(field) for field in job.trigger.fields}
    assert fields["hour"] == "3" and fields["minute"] == "15"


def test_backup_job_logs_instead_of_raising(monkeypatch, caplog):
    def boom(_settings):
        raise BackupError("disk full")

    monkeypatch.setattr(main, "run_scheduled_backup", boom)
    assert main.run_database_backup_job() is None
    assert "Nightly database backup failed" in caplog.text


def test_pre_update_backups_and_nightly_ones_never_prune_each_other(tmp_path, key):
    from app.services.db_backup import PRE_UPDATE_TAG, create_pre_update_backup, list_backups

    database = make_database(tmp_path / "live" / "erp.db", key)
    backups = tmp_path / "backups"
    nightly = create_backup(database, backups, 1, 0, now=datetime(2026, 12, 4, 2, 30)).path
    for minute in range(4):
        create_pre_update_backup(database, backups, keep=2, now=datetime(2026, 12, 4, 10, minute))
    later_nightly = create_backup(database, backups, 1, 0, now=datetime(2026, 12, 4, 23, 0))

    assert nightly.exists() is False  # replaced by the later nightly copy of the same day, as retention says
    assert later_nightly.path.exists()
    pre_update = list_backups(backups, "erp", PRE_UPDATE_TAG)
    assert [item.taken_at.minute for item in pre_update] == [3, 2]
    assert [item.path for item in list_auto_backups(backups, "erp")] == [later_nightly.path]

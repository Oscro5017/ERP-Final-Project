"""Back up, list, verify and restore the SQLite database by hand.

Run from backend/; settings come from the .env at the repository root.

  python -m scripts.db_backup create             # same as the nightly job
  python -m scripts.db_backup create --pre-update # before installing new code (install-release.sh)
  python -m scripts.db_backup list
  python -m scripts.db_backup verify FILE        # integrity + encryption canary
  python -m scripts.db_backup restore FILE --yes # stop the service first

Only file names, sizes, dates and statuses are printed, never row data.
"""

import argparse
import sys
from pathlib import Path
from typing import TextIO

from app.config import Settings, get_settings
from app.services.db_backup import (
    BackupError,
    AUTO_TAG,
    PRE_UPDATE_TAG,
    create_backup,
    create_pre_update_backup,
    database_path_from_url,
    list_backups,
    restore_backup,
    verify_backup,
)


# The canary service reports Thai labels for the UI; consoles such as Windows cp1252 cannot print them.
_CANARY_LABELS = {"ปกติ": "matches the key", "ยังไม่มี": "missing (encrypted data not key-checked)"}


def _paths(settings: Settings) -> tuple[Path, Path]:
    database = database_path_from_url(settings.database_url)
    if database is None:
        raise BackupError("DATABASE_URL is not a SQLite file.")
    if not settings.backup_dir:
        raise BackupError("BACKUP_DIR is not set in .env.")
    return database, Path(settings.backup_dir).expanduser().resolve()


def run(argv: list[str], settings: Settings, output: TextIO) -> int:
    parser = argparse.ArgumentParser(prog="python -m scripts.db_backup", description=__doc__.splitlines()[0])
    commands = parser.add_subparsers(dest="command", required=True)
    create = commands.add_parser("create", help="take a backup now and apply retention")
    create.add_argument("--pre-update", action="store_true", help="name it as a pre-update copy, kept apart from the nightly ones")
    commands.add_parser("list", help="list nightly and pre-update backups, newest first")
    verify = commands.add_parser("verify", help="check a backup file")
    verify.add_argument("file")
    restore = commands.add_parser("restore", help="replace the database with a backup (service must be stopped)")
    restore.add_argument("file")
    restore.add_argument("--yes", action="store_true", help="confirm the service is stopped and the database may be replaced")
    args = parser.parse_args(argv)

    try:
        if args.command == "verify":
            status = verify_backup(Path(args.file))
            print(f"OK: integrity ok, encryption canary {_CANARY_LABELS.get(status, status)}", file=output)
            return 0

        database, backup_dir = _paths(settings)
        if args.command == "create":
            if args.pre_update:
                result = create_pre_update_backup(database, backup_dir)
            else:
                result = create_backup(database, backup_dir, settings.backup_keep_daily, settings.backup_keep_weekly)
            print(f"Created {result.path.name} ({result.size_bytes // 1024} KB); removed {len(result.removed)} old file(s).", file=output)
        elif args.command == "list":
            backups = list_backups(backup_dir, database.stem, AUTO_TAG) + list_backups(backup_dir, database.stem, PRE_UPDATE_TAG)
            if not backups:
                print(f"No nightly or pre-update backups in {backup_dir}", file=output)
            for item in sorted(backups, key=lambda backup: backup.taken_at, reverse=True):
                print(f"{item.taken_at:%Y-%m-%d %H:%M:%S}  {item.path.stat().st_size // 1024:>8} KB  {item.path.name}", file=output)
        elif args.command == "restore":
            if not args.yes:
                print(
                    "Stop the service first (sudo systemctl stop organic-farm), then rerun with --yes.\n"
                    f"This replaces {database} with {Path(args.file).name}; the current database is saved to {backup_dir} first.",
                    file=output,
                )
                return 2
            saved = restore_backup(Path(args.file), database, backup_dir)
            if saved:
                print(f"Previous database saved as {saved.name}.", file=output)
            print("Restored. Start the service again (sudo systemctl start organic-farm).", file=output)
    except BackupError as exc:
        print(f"Error: {exc}", file=output)
        return 1
    return 0


def main() -> int:
    return run(sys.argv[1:], get_settings(), sys.stdout)


if __name__ == "__main__":
    raise SystemExit(main())

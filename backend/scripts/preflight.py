"""Check that a .env and this machine are ready to run the farm ERP in production.

Run from backend/ before the first start and after every change to .env:

  python -m scripts.preflight                      # checks the .env at the repository root
  python -m scripts.preflight --env-file prod.env  # checks another file, e.g. before copying it to the Pi

Each line is PASS, WARN or FAIL; the exit code is 1 when anything FAILs.
Secret values are never printed, only which setting a finding is about.
"""

from __future__ import annotations

import argparse
import hashlib
import ipaddress
import os
import sqlite3
import stat
import sys
import tempfile
import time
from dataclasses import dataclass
from pathlib import Path
from typing import TextIO
from urllib.parse import quote, urlparse

from cryptography.fernet import Fernet, InvalidToken
from pydantic import ValidationError

from app.config import PROJECT_ROOT, Settings
from app.services.db_backup import database_path_from_url
from app.services.encryption_canary import ENCRYPTION_CANARY_KEY, ENCRYPTION_CANARY_PLAINTEXT

PASS, WARN, FAIL = "PASS", "WARN", "FAIL"
# Settings whose value in the process environment silently beats the one in .env.
_OVERRIDABLE = ("APP_ENV", "DATABASE_URL", "ENCRYPTION_KEY", "JWT_SECRET", "BACKUP_DIR", "TRUSTED_PROXY_IPS")
_LOOPBACK = (ipaddress.ip_network("127.0.0.0/8"), ipaddress.ip_network("::1/128"))
_SLOW_LOGIN_SECONDS = 1.0


@dataclass(frozen=True)
class Finding:
    level: str
    message: str


def _writable_dir(path: Path) -> bool:
    try:
        with tempfile.NamedTemporaryFile(dir=path, prefix=".preflight-"):
            return True
    except OSError:
        return False


def _is_inside(path: Path, folder: Path) -> bool:
    try:
        path.relative_to(folder)
        return True
    except ValueError:
        return False


def _group_or_world_access(path: Path) -> bool:
    return os.name != "nt" and bool(path.stat().st_mode & (stat.S_IRWXG | stat.S_IRWXO))


def _read_only(database: Path) -> sqlite3.Connection:
    return sqlite3.connect(f"file:{quote(database.as_posix(), safe='/:')}?mode=ro", uri=True)


def _has_table(connection: sqlite3.Connection, name: str) -> bool:
    return connection.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?", (name,)).fetchone() is not None


def _user_count(database: Path) -> int | None:
    """Number of accounts, or None when the users table does not exist yet."""
    connection = _read_only(database)
    try:
        if not _has_table(connection, "users"):
            return None
        return connection.execute("SELECT COUNT(*) FROM users").fetchone()[0]
    finally:
        connection.close()


def _accounts_on_initial_password(database: Path) -> list[str] | None:
    """Active accounts that never changed their first password; None before the account columns exist."""
    connection = _read_only(database)
    try:
        if not _has_table(connection, "users"):
            return None
        columns = {row[1] for row in connection.execute("PRAGMA table_info(users)")}
        if not {"is_active", "password_changed_at"} <= columns:
            return None
        rows = connection.execute(
            "SELECT username FROM users WHERE is_active = 1 AND password_changed_at IS NULL ORDER BY username"
        ).fetchall()
        return [row[0] for row in rows]
    finally:
        connection.close()


def _canary(database: Path, encryption_key: str) -> str:
    """match, mismatch or missing, checked with the key from the .env under test (not the app's own)."""
    connection = _read_only(database)
    try:
        if not _has_table(connection, "system_meta"):
            return "missing"
        row = connection.execute("SELECT value FROM system_meta WHERE key = ?", (ENCRYPTION_CANARY_KEY,)).fetchone()
    finally:
        connection.close()
    if row is None:
        return "missing"
    try:
        plaintext = Fernet(encryption_key.encode("ascii")).decrypt(row[0].encode("ascii")).decode("utf-8")
    except (InvalidToken, UnicodeError, ValueError, TypeError, AttributeError):
        return "mismatch"
    return "match" if plaintext == ENCRYPTION_CANARY_PLAINTEXT else "mismatch"


def check_env_file(env_file: Path, environ: dict[str, str]) -> list[Finding]:
    findings = []
    if not env_file.is_file():
        return [Finding(FAIL, f"{env_file} not found")]
    if _group_or_world_access(env_file):
        findings.append(Finding(FAIL, f"{env_file.name} is readable by other users; run chmod 600 {env_file.name}"))
    overridden = [name for name in _OVERRIDABLE if name in environ]
    if overridden:
        findings.append(Finding(WARN, "set in the process environment and overriding .env: " + ", ".join(overridden)))
    return findings


def load_settings(env_file: Path) -> tuple[Settings | None, list[Finding]]:
    try:
        return Settings(_env_file=env_file), []
    except ValidationError as exc:
        # Pydantic errors can carry the rejected value; print only where and why.
        return None, [
            Finding(FAIL, f"{'.'.join(str(part) for part in error['loc']) or 'settings'}: {error['msg']}")
            for error in exc.errors()
        ]


def check_settings(settings: Settings, environ: dict[str, str]) -> list[Finding]:
    findings = []
    production = settings.app_env.strip().lower() == "production"
    findings.append(Finding(PASS, "APP_ENV is production") if production else Finding(FAIL, "APP_ENV is not production"))
    if settings.docs_enabled:
        findings.append(Finding(WARN, "API docs are enabled (ENABLE_DOCS); anyone reaching the tunnel can read them"))

    workers = environ.get("WEB_CONCURRENCY", "")
    if workers.isdigit() and int(workers) > 1:
        findings.append(Finding(FAIL, "WEB_CONCURRENCY > 1: every worker runs the scheduler, so jobs and backups run twice"))

    findings += _check_proxies(settings)
    findings += _check_cors(settings)
    findings += _check_database(settings)
    findings += _check_backup_dir(settings)
    findings += _check_files(settings)
    findings.append(_measure_password_hash(settings))
    findings.append(Finding(WARN, "not checkable here: keep a copy of ENCRYPTION_KEY somewhere other than this disk; backups are unreadable without it"))
    return findings


def _check_proxies(settings: Settings) -> list[Finding]:
    entries = settings.trusted_proxy_ip_list
    if not entries:
        return [Finding(WARN, "TRUSTED_PROXY_IPS is empty: behind the tunnel every login attempt counts as one client (127.0.0.1/32 when cloudflared runs on this Pi)")]
    findings = []
    for entry in entries:
        try:
            network = ipaddress.ip_network(entry, strict=False)
        except ValueError:
            findings.append(Finding(FAIL, f"TRUSTED_PROXY_IPS entry is not an IP or network: {entry}"))
            continue
        too_broad = network.prefixlen < (24 if network.version == 4 else 64)
        if too_broad:
            findings.append(Finding(FAIL, f"TRUSTED_PROXY_IPS entry {entry} is too broad; anyone in it could fake CF-Connecting-IP"))
        elif not any(network.subnet_of(loopback) for loopback in _LOOPBACK if loopback.version == network.version):
            findings.append(Finding(WARN, f"TRUSTED_PROXY_IPS entry {entry} is not loopback; confirm it is the tunnel's direct peer"))
    if not findings:
        findings.append(Finding(PASS, "TRUSTED_PROXY_IPS lists loopback only"))
    return findings


def _check_cors(settings: Settings) -> list[Finding]:
    findings = []
    for origin in settings.cors_origin_list:
        parsed = urlparse(origin)
        if parsed.scheme == "http" and parsed.hostname not in {"localhost", "127.0.0.1"}:
            findings.append(Finding(WARN, f"CORS origin uses plain http: {origin}"))
    return findings


def _check_database(settings: Settings) -> list[Finding]:
    database = database_path_from_url(settings.database_url)
    if database is None:
        return [Finding(FAIL, "DATABASE_URL is not a SQLite file; backups and these checks need one")]
    findings = []
    if not database.parent.is_dir() or not _writable_dir(database.parent):
        return [Finding(FAIL, f"the database folder {database.parent} is missing or not writable")]

    initial_set = bool(settings.initial_owner_password and settings.initial_developer_password)
    if not database.exists():
        findings.append(Finding(PASS, "no database yet; it is created on first start"))
        users = None
    else:
        status = _canary(database, settings.encryption_key)
        if status == "mismatch":
            findings.append(Finding(FAIL, "ENCRYPTION_KEY does not match the database (canary mismatch); the service will refuse to start"))
        elif status == "missing":
            findings.append(Finding(WARN, "database has no encryption canary yet; run python -m scripts.check_decrypt on it before the first production start"))
        else:
            findings.append(Finding(PASS, "ENCRYPTION_KEY matches the database"))
        if _group_or_world_access(database):
            findings.append(Finding(FAIL, f"{database.name} is readable by other users; run chmod 600 on it"))
        users = _user_count(database)

    if not users:
        if initial_set:
            findings.append(Finding(PASS, "INITIAL_OWNER_PASSWORD and INITIAL_DEVELOPER_PASSWORD are set for the first start"))
        else:
            findings.append(Finding(FAIL, "no accounts yet: set INITIAL_OWNER_PASSWORD and INITIAL_DEVELOPER_PASSWORD for the first start"))
    elif settings.initial_owner_password or settings.initial_developer_password:
        findings.append(Finding(WARN, "accounts exist, so INITIAL_*_PASSWORD is no longer used; remove it from .env"))
    if users:
        unchanged = _accounts_on_initial_password(database)
        if unchanged:
            findings.append(Finding(WARN, "still on their first password: " + ", ".join(unchanged) + " (change it in Settings, or python -m scripts.users reset-password)"))
    return findings


def _check_backup_dir(settings: Settings) -> list[Finding]:
    if not settings.backup_dir:
        return [Finding(FAIL, "BACKUP_DIR is not set: no nightly backups, and migrations that need a backup will stop")]
    backup_dir = Path(settings.backup_dir).expanduser().resolve()
    database = database_path_from_url(settings.database_url)
    if _is_inside(backup_dir, PROJECT_ROOT.resolve()):
        return [Finding(FAIL, "BACKUP_DIR is inside the repository; move it outside")]
    if database is not None and backup_dir == database.parent:
        return [Finding(FAIL, "BACKUP_DIR is the database folder; use a folder of its own")]
    if not backup_dir.is_dir():
        return [Finding(FAIL, f"BACKUP_DIR {backup_dir} does not exist; create it with mkdir -m 700")]
    if not _writable_dir(backup_dir):
        return [Finding(FAIL, f"BACKUP_DIR {backup_dir} is not writable by this user")]
    findings = [Finding(PASS, f"BACKUP_DIR {backup_dir} exists and is writable")]
    if _group_or_world_access(backup_dir):
        findings.append(Finding(WARN, "BACKUP_DIR is open to other users; run chmod 700 on it"))
    return findings


def _check_files(settings: Settings) -> list[Finding]:
    findings = []
    if (Path(settings.frontend_dir) / "index.html").is_file():
        findings.append(Finding(PASS, "web app is built"))
    else:
        findings.append(Finding(WARN, f"web app not built: {settings.frontend_dir}/index.html is missing; only the API will be served"))
    if settings.fcm_credentials_file and not Path(settings.fcm_credentials_file).is_file():
        findings.append(Finding(FAIL, "FCM_CREDENTIALS_FILE is set but the file does not exist"))
    log_dir = Path(settings.log_dir)
    if log_dir.exists() and not _writable_dir(log_dir):
        findings.append(Finding(FAIL, f"LOG_DIR {log_dir} is not writable"))
    return findings


def _measure_password_hash(settings: Settings) -> Finding:
    iterations = settings.password_hash_iterations
    started = time.perf_counter()
    hashlib.pbkdf2_hmac("sha256", b"preflight", os.urandom(16), iterations)
    seconds = time.perf_counter() - started
    message = f"one password hash takes {seconds:.2f} s at PASSWORD_HASH_ITERATIONS={iterations}"
    return Finding(WARN, message + "; logins will feel slow") if seconds > _SLOW_LOGIN_SECONDS else Finding(PASS, message)


def run(env_file: Path, environ: dict[str, str], output: TextIO) -> int:
    findings = check_env_file(env_file, environ)
    if env_file.is_file():
        settings, errors = load_settings(env_file)
        findings += errors
        if settings is not None:
            findings += check_settings(settings, environ)
    for finding in findings:
        print(f"[{finding.level}] {finding.message}", file=output)
    failures = sum(finding.level == FAIL for finding in findings)
    warnings = sum(finding.level == WARN for finding in findings)
    print(f"{failures} failure(s), {warnings} warning(s)", file=output)
    return 1 if failures else 0


def main() -> int:
    parser = argparse.ArgumentParser(prog="python -m scripts.preflight", description=__doc__.splitlines()[0])
    parser.add_argument("--env-file", type=Path, default=PROJECT_ROOT / ".env", help="the .env to check (default: repository root)")
    args = parser.parse_args()
    return run(args.env_file.expanduser().resolve(), dict(os.environ), sys.stdout)


if __name__ == "__main__":
    raise SystemExit(main())

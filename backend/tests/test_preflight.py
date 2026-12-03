import io
import sqlite3
from pathlib import Path

import pytest
from cryptography.fernet import Fernet
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.pool import StaticPool

from app import main
from app.config import PROJECT_ROOT, Settings
from app.services.encryption_canary import ENCRYPTION_CANARY_KEY, ENCRYPTION_CANARY_PLAINTEXT
from scripts import preflight

JWT = "j" * 48


@pytest.fixture(autouse=True)
def clean_environment(monkeypatch):
    for name in (*preflight._OVERRIDABLE, "WEB_CONCURRENCY", "INITIAL_OWNER_PASSWORD", "INITIAL_DEVELOPER_PASSWORD",
                 "CORS_ORIGINS", "ENABLE_DOCS", "FRONTEND_DIR", "LOG_DIR", "FCM_CREDENTIALS_FILE"):
        monkeypatch.delenv(name, raising=False)


@pytest.fixture
def farm(tmp_path):
    """A production-ready layout outside the repository: app folder, backup folder, built web app."""
    key = Fernet.generate_key().decode()
    (tmp_path / "app").mkdir()
    (tmp_path / "backups").mkdir()
    (tmp_path / "web").mkdir()
    (tmp_path / "web" / "index.html").write_text("<html></html>")
    values = {
        "APP_ENV": "production",
        "JWT_SECRET": JWT,
        "ENCRYPTION_KEY": key,
        "DATABASE_URL": f"sqlite:///{(tmp_path / 'app' / 'erp.db').as_posix()}",
        "BACKUP_DIR": str(tmp_path / "backups"),
        "TRUSTED_PROXY_IPS": "127.0.0.1/32",
        "CORS_ORIGINS": "https://farm.example.com",
        "INITIAL_OWNER_PASSWORD": "first-owner-pass-123",
        "INITIAL_DEVELOPER_PASSWORD": "first-dev-pass-123",
        "FRONTEND_DIR": str(tmp_path / "web"),
        "LOG_DIR": str(tmp_path / "logs"),
    }
    return tmp_path, values


def write_env(folder: Path, values: dict) -> Path:
    path = folder / ".env"
    path.write_text("".join(f"{name}={value}\n" for name, value in values.items()))
    path.chmod(0o600)
    return path


def run_preflight(env_file: Path, environ=None) -> tuple[int, str]:
    output = io.StringIO()
    code = preflight.run(env_file, environ or {}, output)
    return code, output.getvalue()


def make_database(path: Path, key: str, users: int = 0) -> None:
    connection = sqlite3.connect(path)
    connection.execute("CREATE TABLE system_meta (key TEXT PRIMARY KEY, value TEXT)")
    connection.execute(
        "INSERT INTO system_meta VALUES (?, ?)",
        (ENCRYPTION_CANARY_KEY, Fernet(key.encode()).encrypt(ENCRYPTION_CANARY_PLAINTEXT.encode()).decode()),
    )
    connection.execute("CREATE TABLE users (id INTEGER PRIMARY KEY, username TEXT)")
    connection.executemany("INSERT INTO users (username) VALUES (?)", [(f"u{i}",) for i in range(users)])
    connection.commit()
    connection.close()


def test_ready_setup_passes_and_never_prints_secrets(farm):
    folder, values = farm
    code, output = run_preflight(write_env(folder, values))
    assert code == 0, output
    assert "[FAIL]" not in output
    for secret in ("JWT_SECRET", "ENCRYPTION_KEY", "INITIAL_OWNER_PASSWORD"):
        assert values[secret] not in output


def test_development_env_fails(farm):
    folder, values = farm
    code, output = run_preflight(write_env(folder, values | {"APP_ENV": "development"}))
    assert code == 1
    assert "[FAIL] APP_ENV is not production" in output


def test_invalid_settings_are_reported_without_their_value(farm):
    folder, values = farm
    code, output = run_preflight(write_env(folder, values | {"JWT_SECRET": "short-secret-value"}))
    assert code == 1
    assert "JWT_SECRET must be at least 32" in output
    assert "short-secret-value" not in output


def test_existing_database_is_checked_against_the_env_key(farm):
    folder, values = farm
    make_database(folder / "app" / "erp.db", values["ENCRYPTION_KEY"], users=2)
    code, output = run_preflight(write_env(folder, values))
    assert "[PASS] ENCRYPTION_KEY matches the database" in output
    assert "[WARN] accounts exist" in output
    assert code == 0

    other = Fernet.generate_key().decode()
    code, output = run_preflight(write_env(folder, values | {"ENCRYPTION_KEY": other}))
    assert code == 1
    assert "does not match the database" in output


def test_first_start_needs_initial_passwords(farm):
    folder, values = farm
    values = {name: value for name, value in values.items() if not name.startswith("INITIAL_")}
    code, output = run_preflight(write_env(folder, values))
    assert code == 1
    assert "set INITIAL_OWNER_PASSWORD and INITIAL_DEVELOPER_PASSWORD" in output


@pytest.mark.parametrize(
    "backup_dir, expected",
    [
        ("", "BACKUP_DIR is not set"),
        (str(PROJECT_ROOT / "backups"), "inside the repository"),
        ("{tmp}/missing", "does not exist"),
        ("{tmp}/app", "is the database folder"),
    ],
)
def test_backup_dir_problems_fail(farm, backup_dir, expected):
    folder, values = farm
    code, output = run_preflight(write_env(folder, values | {"BACKUP_DIR": backup_dir.format(tmp=folder.as_posix())}))
    assert code == 1
    assert expected in output


@pytest.mark.parametrize(
    "proxies, level, expected",
    [
        ("", "WARN", "TRUSTED_PROXY_IPS is empty"),
        ("0.0.0.0/0", "FAIL", "too broad"),
        ("not-an-ip", "FAIL", "not an IP"),
        ("10.0.0.5", "WARN", "is not loopback"),
    ],
)
def test_trusted_proxy_checks(farm, proxies, level, expected):
    folder, values = farm
    code, output = run_preflight(write_env(folder, values | {"TRUSTED_PROXY_IPS": proxies}))
    assert f"[{level}]" in output and expected in output
    assert code == (1 if level == "FAIL" else 0)


def test_process_environment_problems(farm):
    folder, values = farm
    code, output = run_preflight(write_env(folder, values), {"ENCRYPTION_KEY": "x", "WEB_CONCURRENCY": "2"})
    assert code == 1
    assert "overriding .env: ENCRYPTION_KEY" in output
    assert "WEB_CONCURRENCY > 1" in output


def test_missing_env_file_fails(tmp_path):
    code, output = run_preflight(tmp_path / ".env")
    assert code == 1 and "not found" in output


def test_health_reports_ok_when_the_database_opens(monkeypatch):
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    monkeypatch.setattr(main, "engine", engine)
    settings = Settings(_env_file=None, encryption_key=Fernet.generate_key().decode(), frontend_dir="missing-web")
    response = TestClient(main.create_app(settings)).get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}

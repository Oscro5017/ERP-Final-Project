import io
import sqlite3
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, inspect, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.config import Settings
from app.database import Base, get_db
from app.main import app
from app.migrations import migrate_user_accounts
from app.models import Role, User
from app.routers import auth
from app.security import hash_password, verify_password
from app.services.accounts import AccountError, create_account, set_active, set_role
from scripts import users as users_cli

OWNER_PASSWORD = "owner-start-pass"
NEW_PASSWORD = "a-much-better-passphrase"


@pytest.fixture
def client_and_db():
    engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(bind=engine)
    SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    with SessionLocal() as db:
        db.add_all([
            User(username="owner", password_hash=hash_password(OWNER_PASSWORD), role=Role.owner),
            User(username="dev1", password_hash=hash_password("dev1-start-pass"), role=Role.developer),
        ])
        db.commit()

    def override_get_db():
        with SessionLocal() as db:
            yield db

    auth.reset_login_attempts()
    app.dependency_overrides[get_db] = override_get_db
    try:
        yield TestClient(app), SessionLocal
    finally:
        app.dependency_overrides.pop(get_db, None)
        auth.reset_login_attempts()


def login(client, username, password):
    return client.post("/auth/login", json={"username": username, "password": password})


def bearer(token):
    return {"Authorization": f"Bearer {token}"}


def test_change_password_ends_other_sessions_and_returns_a_working_token(client_and_db):
    client, SessionLocal = client_and_db
    phone = login(client, "owner", OWNER_PASSWORD).json()["access_token"]
    laptop = login(client, "owner", OWNER_PASSWORD).json()["access_token"]

    response = client.post(
        "/auth/change-password",
        json={"current_password": OWNER_PASSWORD, "new_password": NEW_PASSWORD},
        headers=bearer(laptop),
    )
    assert response.status_code == 200
    fresh = response.json()["access_token"]

    assert client.get("/auth/me", headers=bearer(phone)).status_code == 401
    assert client.get("/auth/me", headers=bearer(laptop)).status_code == 401
    me = client.get("/auth/me", headers=bearer(fresh))
    assert me.status_code == 200 and me.json()["username"] == "owner"
    assert me.json()["password_changed_at"].endswith(("Z", "+00:00"))
    assert login(client, "owner", OWNER_PASSWORD).status_code == 401
    auth.reset_login_attempts()  # the failed login above holds the next one back for a second
    assert login(client, "owner", NEW_PASSWORD).status_code == 200


def test_change_password_rejects_wrong_current_with_400_and_weak_new_passwords(client_and_db):
    client, _ = client_and_db
    token = login(client, "owner", OWNER_PASSWORD).json()["access_token"]

    def attempt(current, new):
        return client.post("/auth/change-password", json={"current_password": current, "new_password": new}, headers=bearer(token))

    # 400 rather than 401, so the web app does not log the user out for a typo.
    assert attempt("wrong-password", NEW_PASSWORD).status_code == 400
    auth.reset_login_attempts()
    for weak in ("short", "owner-is-my-name", "password123", OWNER_PASSWORD):
        response = attempt(OWNER_PASSWORD, weak)
        assert response.status_code == 400, weak
        assert response.json()["detail"]
    assert client.get("/auth/me", headers=bearer(token)).status_code == 200


def test_change_password_is_throttled_after_repeated_wrong_guesses(client_and_db):
    client, _ = client_and_db
    token = login(client, "owner", OWNER_PASSWORD).json()["access_token"]
    statuses = [
        client.post("/auth/change-password", json={"current_password": f"guess-{n}", "new_password": NEW_PASSWORD}, headers=bearer(token)).status_code
        for n in range(3)
    ]
    assert statuses[0] == 400 and 429 in statuses


def test_logout_everywhere_and_disabled_accounts(client_and_db):
    client, SessionLocal = client_and_db
    token = login(client, "dev1", "dev1-start-pass").json()["access_token"]
    assert client.post("/auth/logout-everywhere", headers=bearer(token)).status_code == 204
    assert client.get("/auth/me", headers=bearer(token)).status_code == 401

    token = login(client, "dev1", "dev1-start-pass").json()["access_token"]
    with SessionLocal() as db:
        set_active(db, db.scalar(select(User).where(User.username == "dev1")), False)
        db.commit()
    assert client.get("/auth/me", headers=bearer(token)).status_code == 401
    response = login(client, "dev1", "dev1-start-pass")
    assert response.status_code == 401
    assert response.json()["detail"] == "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง"


def test_login_ignores_username_case_and_spaces(client_and_db):
    client, _ = client_and_db
    assert login(client, "  Owner ", OWNER_PASSWORD).status_code == 200


def test_tokens_without_a_version_still_work_until_the_first_revocation(client_and_db):
    from datetime import UTC, datetime, timedelta

    from jose import jwt

    from app.config import get_settings

    client, _ = client_and_db
    login(client, "owner", OWNER_PASSWORD)
    legacy = jwt.encode(
        {"sub": "1", "role": "owner", "exp": datetime.now(UTC) + timedelta(minutes=5)},
        get_settings().jwt_secret,
        algorithm="HS256",
    )
    assert client.get("/auth/me", headers=bearer(legacy)).status_code == 200


def test_last_active_owner_cannot_be_disabled_or_demoted(client_and_db):
    _, SessionLocal = client_and_db
    with SessionLocal() as db:
        owner = db.scalar(select(User).where(User.username == "owner"))
        with pytest.raises(AccountError, match="last active owner"):
            set_active(db, owner, False)
        with pytest.raises(AccountError, match="last active owner"):
            set_role(db, owner, Role.developer)
        create_account(db, "owner2", Role.owner, "second-owner-passphrase")
        db.flush()
        set_active(db, owner, False)
        assert owner.is_active is False


def test_migration_adds_columns_to_an_existing_users_table(tmp_path):
    database = tmp_path / "old.db"
    connection = sqlite3.connect(database)
    connection.execute("CREATE TABLE users (id INTEGER PRIMARY KEY, username VARCHAR(80), password_hash VARCHAR(256), role VARCHAR(9))")
    connection.execute("INSERT INTO users VALUES (1, 'owner', 'x', 'owner')")
    connection.commit()
    connection.close()

    engine = create_engine(f"sqlite:///{database.as_posix()}")
    migrate_user_accounts(engine)
    migrate_user_accounts(engine)  # idempotent
    columns = {column["name"] for column in inspect(engine).get_columns("users")}
    assert {"is_active", "token_version", "password_changed_at"} <= columns
    with engine.connect() as connection:
        assert connection.exec_driver_sql("SELECT is_active, token_version FROM users").fetchone() == (1, 0)
    engine.dispose()


def cli_settings(database: Path) -> Settings:
    return Settings(_env_file=None, database_url=f"sqlite:///{database.as_posix()}")


def run_cli(database: Path, *argv: str, passwords=()):
    answers = iter(passwords)
    output = io.StringIO()
    code = users_cli.run(list(argv), cli_settings(database), output, read_password=lambda _prompt: next(answers))
    return code, output.getvalue()


def test_cli_manages_accounts_without_passwords_on_the_command_line(tmp_path):
    database = tmp_path / "erp.db"
    engine = create_engine(f"sqlite:///{database.as_posix()}")
    Base.metadata.create_all(bind=engine)
    with sessionmaker(bind=engine)() as db:
        db.add(User(username="owner", password_hash=hash_password(OWNER_PASSWORD), role=Role.owner))
        db.commit()

    assert run_cli(database, "add", "Dev2", "--role", "developer", passwords=["green-oak-table-7", "green-oak-table-7"])[0] == 0
    code, text = run_cli(database, "add", "dev3", "--role", "developer", passwords=["one-passphrase", "another-passphrase"])
    assert code == 1 and "differ" in text
    code, text = run_cli(database, "add", "dev3", "--role", "developer", passwords=["short", "short"])
    assert code == 1 and "at least" in text

    code, text = run_cli(database, "reset-password", "owner", "--generate")
    assert code == 0
    generated = text.split(": ", 1)[1].splitlines()[0]

    assert run_cli(database, "disable", "dev2")[0] == 0
    code, text = run_cli(database, "disable", "owner")
    assert code == 1 and "last active owner" in text
    code, text = run_cli(database, "list")
    assert code == 0 and "dev2" in text and "DISABLED" in text and "dev3" not in text

    with sessionmaker(bind=engine)() as db:
        owner = db.scalar(select(User).where(User.username == "owner"))
        assert verify_password(generated, owner.password_hash) and owner.token_version == 1
        dev2 = db.scalar(select(User).where(User.username == "dev2"))
        assert dev2.role == Role.developer and dev2.is_active is False
    engine.dispose()
    assert run_cli(database, "enable", "nobody")[0] == 1


def test_preflight_names_accounts_still_on_their_first_password(tmp_path):
    from datetime import UTC, datetime

    from scripts import preflight

    database = tmp_path / "erp.db"
    engine = create_engine(f"sqlite:///{database.as_posix()}")
    Base.metadata.create_all(bind=engine)
    with sessionmaker(bind=engine)() as db:
        db.add_all([
            User(username="owner", password_hash="x", role=Role.owner),
            User(username="dev1", password_hash="x", role=Role.developer, password_changed_at=datetime.now(UTC)),
            User(username="old", password_hash="x", role=Role.developer, is_active=False),
        ])
        db.commit()
    engine.dispose()
    assert preflight._accounts_on_initial_password(database) == ["owner"]

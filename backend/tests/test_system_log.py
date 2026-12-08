from datetime import date, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base, get_db
from app.main import app
from app.models import CropCycle, CycleStatus, Role, SystemEvent, User, utc_now
from app.routers import auth
from app.security import hash_password
from app.services import system_log

PASSWORD = "owner-start-pass"


def _cycle():
    # Foreign keys are not enforced on this test engine, so placeholder ids are enough.
    return CropCycle(table_id=1, batch_id=1, crop_type_id=1, nursery_start=date(2026, 12, 1), cycle_code="A1", status=CycleStatus.nursery)


@pytest.fixture
def setup():
    engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(bind=engine)
    SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    with SessionLocal() as db:
        db.add(User(username="owner", password_hash=hash_password(PASSWORD), role=Role.owner))
        db.commit()

    def override_get_db():
        with SessionLocal() as db:
            yield db

    auth.reset_login_attempts()
    app.dependency_overrides[get_db] = override_get_db
    try:
        client = TestClient(app)
        token = client.post("/auth/login", json={"username": "owner", "password": PASSWORD}).json()["access_token"]
        yield client, {"Authorization": f"Bearer {token}"}, engine, SessionLocal
    finally:
        app.dependency_overrides.pop(get_db, None)
        auth.reset_login_attempts()
        engine.dispose()


def test_a_write_returns_an_event_id_and_the_event_says_what_changed(setup):
    client, headers, _, _ = setup
    response = client.post("/auth/logout-everywhere", headers=headers)
    assert response.status_code == 204
    event_id = response.headers["X-System-Event"]

    # The token was just revoked, so log in again to read the log.
    token = client.post("/auth/login", json={"username": "owner", "password": PASSWORD}).json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}
    event = client.get(f"/system-events/{event_id}", headers=headers).json()
    assert event["source"] == "request"
    assert event["username"] == "owner"
    assert event["title"] == "ออกจากระบบทุกเครื่อง (บัญชี)"
    assert event["summary"] == ["แก้ไขบัญชีผู้ใช้ 1 รายการ"]
    assert event["changes"] == [{
        "table": "users", "table_label": "บัญชีผู้ใช้", "id": 1, "action": "update",
        "status_from": None, "status_to": None, "fields": ["token_version"],
        "field_labels": ["เซสชันที่ใช้อยู่"], "link": "/settings?focus=users-1",
    }]
    assert event["link"] == "/settings?focus=users-1"
    assert event["created_at"].endswith(("Z", "+00:00"))

    listed = client.get("/system-events", headers=headers).json()
    assert [row["id"] for row in listed] == [int(event_id)] and listed[0]["changes"] is None


def test_reads_failed_writes_and_logins_leave_no_event(setup):
    client, headers, _, SessionLocal = setup
    assert "X-System-Event" not in client.get("/auth/me", headers=headers).headers
    bad = client.post("/auth/change-password", json={"current_password": "wrong-one", "new_password": "another-long-passphrase"}, headers=headers)
    assert bad.status_code == 400 and "X-System-Event" not in bad.headers
    assert "X-System-Event" not in client.post("/auth/login", json={"username": "owner", "password": PASSWORD}).headers
    with SessionLocal() as db:
        assert db.scalars(select(SystemEvent)).all() == []


def test_rolled_back_changes_are_not_logged(setup):
    _, _, engine, SessionLocal = setup
    with system_log.capture_request("POST", "/test") as capture:
        with SessionLocal() as db:
            db.add(User(username="ghost", password_hash="x", role=Role.developer))
            db.flush()
            db.rollback()
        with SessionLocal() as db:
            db.add(_cycle())
            db.commit()
    assert [change["table"] for change in capture.changes] == ["crop_cycles"]
    # New rows keep their id, so the log can link to them.
    assert capture.changes[0]["id"] is not None and capture.changes[0]["action"] == "create"


def test_status_changes_merge_and_word_well(setup):
    _, _, _, SessionLocal = setup
    with SessionLocal() as db:
        cycle = _cycle()
        db.add(cycle)
        db.commit()
        cycle_id = cycle.id
    with system_log.capture_request("POST", f"/crop-cycles/{cycle_id}/status") as capture:
        with SessionLocal() as db:
            cycle = db.get(CropCycle, cycle_id)
            cycle.status = CycleStatus.bushed
            db.commit()
            cycle.status = CycleStatus.ready_to_harvest
            db.commit()
    changes = system_log.merge_changes(capture.changes)
    assert changes == [{"table": "crop_cycles", "id": cycle_id, "action": "status", "from": "nursery", "to": "ready_to_harvest"}]
    assert system_log.summarize(changes) == [f"รอบปลูก #{cycle_id}: อนุบาล → พร้อมเก็บเกี่ยว"]


def test_merge_keeps_create_and_drops_rows_made_and_removed():
    changes = system_log.merge_changes([
        {"table": "activities", "id": 1, "action": "create"},
        {"table": "activities", "id": 1, "action": "status", "from": "pending", "to": "done"},
        {"table": "activities", "id": 2, "action": "create"},
        {"table": "activities", "id": 2, "action": "delete"},
        {"table": "stock_movements", "id": 7, "action": "update", "fields": ["quantity"]},
        {"table": "stock_movements", "id": 7, "action": "void"},
    ])
    assert changes == [
        {"table": "activities", "id": 1, "action": "create"},
        {"table": "stock_movements", "id": 7, "action": "void"},
    ]
    assert system_log.summarize(changes) == ["สร้างงาน 1 รายการ", "ยกเลิกรายการเคลื่อนไหวสต็อก 1 รายการ"]


@pytest.mark.parametrize(("source", "action", "title"), [
    ("request", "POST /activities", "บันทึกกิจกรรม"),
    ("request", "POST /crop-cycles/{cycle_id}/status", "เปลี่ยนสถานะ (รอบปลูก)"),
    ("request", "POST /crop-cycles/{cycle_id}/harvests", "บันทึกเก็บเกี่ยว"),
    ("request", "DELETE /crop-cycles/harvests/{entry_id}", "ลบบันทึกเก็บเกี่ยว"),
    ("request", "POST /trade/documents/{document_id}/void", "ยกเลิก (เอกสารรับเข้า-ส่งออก)"),
    ("request", "POST /tables/{table_id}/retire", "เลิกใช้ (โต๊ะปลูก)"),
    ("job", "crop stage update", "เลื่อนระยะรอบปลูกตามวัน"),
])
def test_titles(source, action, title):
    assert system_log.describe_action(source, action) == title


def test_jobs_are_logged_even_when_nothing_changed_and_failures_are_marked(setup):
    _, _, engine, SessionLocal = setup
    with system_log.capture_job("crop stage update", engine):
        pass
    with pytest.raises(RuntimeError):
        with system_log.capture_job("morning reminders", engine):
            raise RuntimeError("boom")
    with SessionLocal() as db:
        rows = db.scalars(select(SystemEvent).order_by(SystemEvent.id)).all()
        assert [(row.source, row.action, row.status, row.error, row.summary) for row in rows] == [
            ("job", "crop stage update", "ok", None, ["ไม่มีข้อมูลที่ต้องเปลี่ยน"]),
            ("job", "morning reminders", "error", "RuntimeError", ["ไม่มีข้อมูลที่ต้องเปลี่ยน"]),
        ]


def test_scheduled_job_runner_logs_what_it_changed(setup, monkeypatch):
    from app import main

    _, _, engine, SessionLocal = setup
    monkeypatch.setattr(main, "SessionLocal", SessionLocal)
    monkeypatch.setattr(main, "engine", engine)
    with SessionLocal() as db:
        db.add(_cycle())
        db.commit()

    def advance(db):
        cycle = db.scalars(select(CropCycle)).one()
        cycle.status = CycleStatus.bushed
        db.commit()
        return 1

    assert main._run_scheduled_job("crop stage update", advance) == 1
    with SessionLocal() as db:
        row = db.scalars(select(SystemEvent)).one()
        assert row.source == "job" and row.status == "ok"
        assert row.summary == ["รอบปลูก #1: อนุบาล → สร้างพุ่ม", "ประมวลผล 1 รายการ"]


def test_old_job_events_are_pruned(setup):
    _, _, engine, SessionLocal = setup
    with SessionLocal() as db:
        db.add(SystemEvent(source="job", action="weather sync", summary=[], changes=[], created_at=utc_now() - timedelta(days=400)))
        db.commit()
    with system_log.capture_job("weather sync", engine):
        pass
    with SessionLocal() as db:
        assert len(db.scalars(select(SystemEvent)).all()) == 1


def test_tables_read_as_added_and_retired():
    changes = [{"table": "tables", "id": 51, "action": "create"}, {"table": "tables", "id": 3, "action": "void"}]
    assert system_log.summarize(changes) == ["เพิ่มโต๊ะปลูก 1 รายการ", "เลิกใช้โต๊ะปลูก 1 รายการ"]


def test_changes_link_to_the_page_that_shows_them(setup):
    from app.models import Activity

    client, headers, _, SessionLocal = setup
    with SessionLocal() as db:
        cycle = _cycle()
        db.add(cycle)
        db.flush()
        activity = Activity(title="x", kind="general", planned_date=date(2026, 12, 9), status="pending")
        db.add(activity)
        db.flush()
        db.add(SystemEvent(source="request", action="POST /activities", summary=["x"], changes=[
            {"table": "notifications", "id": 3, "action": "create"},
            {"table": "activities", "id": activity.id, "action": "create"},
            {"table": "crop_cycles", "id": cycle.id, "action": "status", "from": "nursery", "to": "bushed"},
            {"table": "users", "id": 1, "action": "update", "fields": ["token_version", "password_hash"]},
            {"table": "products", "id": 9, "action": "delete"},
        ]))
        db.commit()
        activity_id, cycle_id = activity.id, cycle.id

    listed = client.get("/system-events", headers=headers).json()[0]
    assert listed["link"] == f"/activities?date=2026-12-09&focus=activities-{activity_id}"
    detail = client.get(f"/system-events/{listed['id']}", headers=headers).json()
    assert [change["link"] for change in detail["changes"]] == [
        "/?focus=notifications-3",
        f"/activities?date=2026-12-09&focus=activities-{activity_id}",
        f"/plots/{cycle_id}",
        "/settings?focus=users-1",
        None,
    ]
    assert detail["changes"][3]["field_labels"] == ["เซสชันที่ใช้อยู่", "รหัสผ่าน"]


def test_events_can_be_filtered_by_the_row_they_touched(setup):
    client, headers, _, SessionLocal = setup
    with SessionLocal() as db:
        db.add_all([
            SystemEvent(source="request", action="POST /activities", summary=["a"], changes=[{"table": "activities", "id": 12, "action": "create"}]),
            SystemEvent(source="request", action="POST /activities", summary=["b"], changes=[{"table": "activities", "id": 120, "action": "create"}]),
            SystemEvent(source="request", action="PATCH /tasks/{task_id}", summary=["c"], changes=[
                {"table": "stock_movements", "id": 4, "action": "create"},
                {"table": "activities", "id": 12, "action": "status", "from": "pending", "to": "done"},
            ]),
        ])
        db.commit()
    rows = client.get("/system-events?entity=activities-12", headers=headers).json()
    assert [row["summary"] for row in rows] == [["c"], ["a"]]
    assert client.get("/system-events?entity=bad value", headers=headers).status_code == 422

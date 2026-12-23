"""Taking back what the system added on its own: income, a closed order, and tasks of a new planting."""
import pytest
from sqlalchemy import select

from app.main import app
from app.models import Activity, CropCycleOption, FinanceEntry, Role, SalesOrder, SystemEvent, User
from app.services.order_supply import today_bangkok
from tests.test_user_choices import Choices


@pytest.fixture
def env():
    environment = Choices()
    yield environment
    app.dependency_overrides.clear()


def event_of(response):
    assert response.status_code in (200, 201), response.text
    return int(response.headers["X-System-Event"])


def delivery(env, **body):
    order = env.priced_order()
    response = env.client.post(f"/sales-orders/{order['id']}/deliver", json={
        "lines": [{"line_id": order["lines"][0]["id"], "quantity": 10, "use_order_price": True}], **body})
    return order, event_of(response)


def status_of(env, event_id):
    return env.get(f"/system-events/{event_id}")["undo"]


def test_delivery_extras_can_be_taken_back_once(env):
    order, event_id = delivery(env)
    undo = status_of(env, event_id)
    assert undo["status"] == "available"
    assert undo["items"] == ["ยกเลิกรายรับที่ลงให้ 1 รายการ", "เปิดออเดอร์กลับเป็นเปิดอยู่"]

    result = env.client.post(f"/system-events/{event_id}/undo")
    assert result.status_code == 200 and result.json()["undo"]["status"] == "done"
    with env.Session() as db:
        assert db.get(SalesOrder, order["id"]).status == "open"
        assert db.scalars(select(FinanceEntry).where(FinanceEntry.status == "posted")).all() == []
    # The delivery itself stays, and taking it back is logged too.
    assert env.balance() == -10
    assert env.get(f"/system-events/{event_id}")["undo"]["items"] == []
    assert env.client.post(f"/system-events/{event_id}/undo").status_code == 409
    undo_event = env.get(f"/system-events/{int(result.headers['X-System-Event'])}")
    assert undo_event["title"] == "ย้อนกลับ (บันทึกระบบ)"
    assert "ยกเลิกรายการรับ-จ่าย 1 รายการ" in undo_event["summary"]


def test_choices_the_user_made_by_hand_have_nothing_to_undo(env):
    _, event_id = delivery(env, record_finance=False, close_when_complete=False)
    assert status_of(env, event_id)["status"] == "none"
    assert env.client.post(f"/system-events/{event_id}/undo").status_code == 409


def test_an_order_cancelled_since_is_not_reopened(env):
    order, event_id = delivery(env, record_finance=False)
    with env.Session() as db:
        db.get(SalesOrder, order["id"]).status = "cancelled"
        db.commit()
    assert status_of(env, event_id)["status"] == "done"


def test_stock_document_income_can_be_taken_back(env):
    response = env.client.post("/trade/outbound", json={
        "purpose": "sale", "lines": [{"product_id": env.product, "quantity": 2, "unit_price": 20}]})
    event_id = event_of(response)
    assert status_of(env, event_id)["items"] == ["ยกเลิกรายรับที่ลงให้ 1 รายการ"]
    assert env.client.post(f"/system-events/{event_id}/undo").status_code == 200
    assert env.finance() == []
    assert env.balance() == -2


def test_other_events_never_offer_an_undo(env):
    # A hand-made finance entry is not something the system did on its own.
    response = env.client.post("/finance/entries", json={
        "entry_date": str(today_bangkok()), "direction": "income", "category": "sale", "amount": "100"})
    assert status_of(env, event_of(response))["status"] == "none"


def test_tasks_of_a_planting_are_cancelled_while_pending_and_started_ones_stay(env):
    order = env.order()
    env.done(order)
    url = f"/sales-orders/lines/{order['lines'][0]['id']}/planting"
    response = env.client.post(url, json={"table_ids": [1, 2], "nursery_start": str(today_bangkok())})
    event_id = event_of(response)
    undo = status_of(env, event_id)
    assert undo["status"] == "available" and len(undo["items"]) == 1 and "2 งาน" in undo["items"][0]

    with env.Session() as db:
        first = db.scalars(select(Activity).where(Activity.cycle_id.is_not(None)).order_by(Activity.id)).first()
        first.status = "in_progress"
        db.commit()
    undo = status_of(env, event_id)
    assert undo["status"] == "partial" and "1 งาน" in undo["items"][0] and len(undo["kept"]) == 1

    assert env.client.post(f"/system-events/{event_id}/undo").status_code == 200
    with env.Session() as db:
        live = db.scalars(select(Activity).where(Activity.cycle_id.is_not(None), Activity.deleted_at.is_(None))).all()
        assert [task.status for task in live] == ["in_progress"]
        assert all(not option.create_tasks for option in db.scalars(select(CropCycleOption)))
    assert status_of(env, event_id)["status"] == "blocked"


def test_only_the_owner_or_the_person_who_did_it_may_undo(env):
    _, event_id = delivery(env)
    with env.Session() as db:
        db.add(User(id=2, username="someone-else", password_hash="unused", role=Role.owner))
        db.flush()
        db.get(SystemEvent, event_id).user_id = 2
        db.commit()
    env.role = Role.developer
    assert env.client.post(f"/system-events/{event_id}/undo").status_code == 403

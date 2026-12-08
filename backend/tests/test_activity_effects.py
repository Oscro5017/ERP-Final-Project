"""The activity form shows what will happen when the work is done; the card shows what it is tied to."""
from decimal import Decimal

from sqlalchemy import func, select

from app.models import Activity, InputCatalog, StockMovement
from tests.test_activities_api import API, add_product, make_db


def _add_stock(client, product_id, quantity):
    response = client.post(f"/products/{product_id}/adjustments", json={"counted_quantity": quantity})
    assert response.status_code in (200, 201), response.text


def test_preview_says_what_will_be_cut_and_posted_without_saving_anything():
    _, Session = make_db()
    with API(Session) as client:
        product_id = add_product(client, unit="kg", name="ปุ๋ยหมัก")
        _add_stock(client, product_id, 3)
        body = {
            "kind": "fertilize", "planned_date": "2025-02-01", "cycle_ids": [1, 2],
            "items": [
                {"item_name": "ปุ๋ยหมัก", "quantity": 5, "unit": "kg", "product_id": product_id},
                {"item_name": "น้ำหมักชีวภาพ", "quantity": 1, "unit": "ลิตร"},
            ],
            "labor_cost": "300", "worker_count": 2, "extra_cost": "100",
        }
        response = client.post("/activities/preview", json=body)
        assert response.status_code == 200, response.text
        preview = response.json()

    assert preview["stock"] == [{
        "product_id": product_id, "name": "ปุ๋ยหมัก", "quantity": 5.0, "unit": "kg", "entered_unit": "kg",
        "on_hand": 3.0, "after": -2.0, "short": True, "direction": "out",
    }]
    assert preview["not_linked"] == ["น้ำหมักชีวภาพ"]
    assert Decimal(preview["expense_total"]) == Decimal("400.00")
    # 150 and 50 plants: three quarters to cycle 1.
    assert [(row["crop_cycle_id"], Decimal(row["amount"])) for row in preview["expenses"]] == [(1, Decimal("300.00")), (2, Decimal("100.00"))]
    assert preview["expenses"][0]["label"] == "โต๊ะ 1 · รอบ 250101"
    with Session() as db:
        assert db.scalar(select(func.count()).select_from(Activity)) == 0
        assert db.scalar(select(func.count()).select_from(InputCatalog)) == 0
        assert db.scalar(select(func.count()).select_from(StockMovement)) == 1  # only the stock count above


def test_preview_without_cycles_posts_one_farm_expense_and_rejects_unknown_cycles():
    _, Session = make_db()
    with API(Session) as client:
        preview = client.post("/activities/preview", json={"labor_cost": "120"}).json()
        assert [(row["crop_cycle_id"], row["label"]) for row in preview["expenses"]] == [(None, "ค่าใช้จ่ายรวมของฟาร์ม")]
        assert client.post("/activities/preview", json={"cycle_ids": [99]}).status_code == 404


def test_links_show_targets_items_and_expenses_before_and_after_done():
    _, Session = make_db()
    with API(Session) as client:
        product_id = add_product(client, unit="kg")
        created = client.post("/activities", json={
            "kind": "fertilize", "status": "pending", "planned_date": "2025-02-01", "cycle_ids": [1],
            "items": [{"item_name": "Fertilizer A", "quantity": 2, "unit": "kg", "product_id": product_id},
                      {"item_name": "Water", "quantity": 1, "unit": "l"}],
            "labor_cost": "50",
        }).json()
        before = client.get(f"/activities/{created['id']}/links").json()
        assert [item["stock"] for item in before["items"]] == ["on_done", "not_linked"]
        assert before["cost"] == "on_done" and before["expenses"] == []
        assert [(t["crop_cycle_id"], t["table_number"]) for t in before["targets"]] == [(1, 1)]

        client.post(f"/activities/{created['id']}/status", json={"status": "done", "on_date": "2025-02-01"})
        after = client.get(f"/activities/{created['id']}/links").json()
        assert after["done"] is True and after["cost"] == "posted"
        assert after["items"][0]["stock"] == "deducted" and after["items"][0]["movement_id"] is not None
        assert [(row["crop_cycle_id"], Decimal(row["amount"])) for row in after["expenses"]] == [(1, Decimal("50.00"))]
        assert client.get("/activities/999/links").status_code == 404

    with API(Session, user_id=2) as client:
        masked = client.get(f"/activities/{created['id']}/links").json()
        assert masked["is_masked"] is True and masked["expenses"][0]["amount"] != "50.00"


def test_task_list_says_how_many_cycles_an_activity_covers():
    _, Session = make_db()
    with API(Session) as client:
        both = client.post("/activities", json={"status": "pending", "planned_date": "2025-02-01", "cycle_ids": [1, 2]}).json()
        one = client.post("/activities", json={"status": "pending", "planned_date": "2025-02-01", "cycle_ids": [1]}).json()
        tasks = {task["id"]: task for task in client.get("/tasks").json()}

    assert (tasks[both["id"]]["cycle_count"], tasks[both["id"]]["cycle_info"]) == (2, None)
    assert tasks[one["id"]]["cycle_count"] == 1
    assert tasks[one["id"]]["cycle_info"]["id"] == 1

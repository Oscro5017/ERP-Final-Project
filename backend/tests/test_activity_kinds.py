"""Purchases, sales, waste and watering recorded from the activity form, planned or done."""
from decimal import Decimal

from sqlalchemy import select

from app.models import Activity, FinanceEntry, StockDocument, StockMovement
from app.services.products_stock import on_hand
from app.services.secure_fields import decrypt_number
from app.services.source_types import ACTIVITY, STOCK_DOCUMENT
from tests.test_activities_api import API, add_product, make_db


def _supplier(client, name="ร้านปุ๋ย"):
    response = client.post("/suppliers", json={"name": name})
    assert response.status_code == 201, response.text
    return response.json()["id"]


def _customer(client, name="ลูกค้าประจำ"):
    response = client.post("/customers", json={"name": name})
    assert response.status_code == 201, response.text
    return response.json()["id"]


def _stock(client, product_id, quantity):
    response = client.post(f"/products/{product_id}/adjustments", json={"counted_quantity": quantity})
    assert response.status_code in (200, 201), response.text


def _documents(Session):
    with Session() as db:
        return db.scalars(select(StockDocument).order_by(StockDocument.id)).all()


def _finance(Session, status="posted"):
    with Session() as db:
        rows = db.scalars(select(FinanceEntry).where(
            FinanceEntry.source_type == STOCK_DOCUMENT, FinanceEntry.status == status,
        ).order_by(FinanceEntry.id)).all()
        return [(row.direction, row.category, decrypt_number(row.amount_encrypted), row.source_id) for row in rows]


def _balance(Session, product_id):
    with Session() as db:
        return on_hand(db, product_id)


def _purchase(client, product_id, supplier_id=None, status="done", quantity=10, price="25", **extra):
    body = {
        "kind": "purchase", "status": status, "planned_date": "2025-02-01",
        "items": [{"item_name": "ปุ๋ยหมัก", "quantity": quantity, "unit": "kg", "product_id": product_id, "unit_price": price}],
        **extra,
    }
    if status == "done":
        body["done_on"] = "2025-02-01"
    if supplier_id is not None:
        body["supplier_id"] = supplier_id
    return client.post("/activities", json=body)


def test_finished_purchase_posts_an_inbound_document_stock_and_expense():
    _, Session = make_db()
    with API(Session) as client:
        product_id = add_product(client)
        supplier_id = _supplier(client)
        response = _purchase(client, product_id, supplier_id)
        assert response.status_code == 201, response.text
        body = response.json()

    assert body["kind"] == "purchase" and body["title"] == "ซื้อของเข้า"
    assert body["supplier_id"] == supplier_id
    assert Decimal(str(body["items"][0]["unit_price"])) == Decimal("25")
    [document] = _documents(Session)
    assert body["stock_document"] == {"id": document.id, "doc_no": document.doc_no, "status": "posted"}
    assert document.doc_type == "inbound" and document.supplier_id == supplier_id
    assert document.reference_no == f"กิจกรรม #{body['id']}"
    assert _balance(Session, product_id) == 10
    assert _finance(Session) == [("expense", "purchase", Decimal("250.00"), document.id)]


def test_finished_sale_posts_an_outbound_document_and_income():
    _, Session = make_db()
    with API(Session) as client:
        product_id = add_product(client)
        _stock(client, product_id, 20)
        customer_id = _customer(client)
        response = client.post("/activities", json={
            "kind": "sale", "done_on": "2025-02-03", "customer_id": customer_id, "cycle_ids": [1],
            "items": [{"item_name": "ผักสลัด", "quantity": 4, "unit": "kg", "product_id": product_id, "unit_price": "80"}],
        })
        assert response.status_code == 201, response.text

    [document] = _documents(Session)
    assert document.doc_type == "outbound" and document.customer_id == customer_id and document.crop_cycle_id == 1
    assert _balance(Session, product_id) == 16
    assert _finance(Session) == [("income", "sale", Decimal("320.00"), document.id)]


def test_planned_purchase_does_nothing_until_done_then_uses_the_confirmed_figures():
    _, Session = make_db()
    with API(Session) as client:
        product_id = add_product(client)
        created = _purchase(client, product_id, status="pending", quantity=10, price="25").json()
        assert _documents(Session) == []

        response = client.post(f"/activities/{created['id']}/status", json={
            "status": "done", "on_date": "2025-02-05",
            "items": [{"item_name": "ปุ๋ยหมัก", "quantity": 12, "unit": "kg", "product_id": product_id, "unit_price": "24"}],
        })
        assert response.status_code == 200, response.text

    [document] = _documents(Session)
    assert str(document.doc_date) == "2025-02-05"
    assert _balance(Session, product_id) == 12
    assert _finance(Session) == [("expense", "purchase", Decimal("288.00"), document.id)]


def test_marking_done_without_actual_figures_keeps_the_plan():
    _, Session = make_db()
    with API(Session) as client:
        product_id = add_product(client)
        created = _purchase(client, product_id, status="pending", quantity=10, price="25").json()
        response = client.post(f"/activities/{created['id']}/status", json={"status": "done", "on_date": "2025-02-05"})
        assert response.status_code == 200, response.text

    assert _balance(Session, product_id) == 10
    assert _finance(Session)[0][2] == Decimal("250.00")


def test_actual_labor_figures_replace_the_plan_for_general_work():
    _, Session = make_db()
    with API(Session) as client:
        created = client.post("/activities", json={
            "kind": "general", "status": "pending", "planned_date": "2025-02-01", "labor_cost": "300", "worker_count": 2,
        }).json()
        response = client.post(f"/activities/{created['id']}/status", json={"status": "done", "labor_cost": "450", "worker_count": 3})
        assert response.status_code == 200, response.text
        assert response.json()["worker_count"] == 3
        assert client.post(f"/activities/{created['id']}/status", json={"status": "pending", "labor_cost": "1"}).status_code == 422

    with Session() as db:
        [entry] = db.scalars(select(FinanceEntry).where(FinanceEntry.status == "posted")).all()
        assert decrypt_number(entry.amount_encrypted) == Decimal("450.00")


def test_editing_a_finished_purchase_reissues_one_document_and_one_expense():
    _, Session = make_db()
    with API(Session) as client:
        product_id = add_product(client)
        created = _purchase(client, product_id).json()
        unchanged = client.patch(f"/activities/{created['id']}", json={"note": "ส่งถึงฟาร์ม"})
        assert unchanged.status_code == 200
        assert len(_documents(Session)) == 1

        response = client.patch(f"/activities/{created['id']}", json={
            "items": [{"item_name": "ปุ๋ยหมัก", "quantity": 8, "unit": "kg", "product_id": product_id, "unit_price": "25"}],
        })
        assert response.status_code == 200, response.text

    first, second = _documents(Session)
    assert first.status == "void" and second.status == "posted"
    assert response.json()["stock_document"]["id"] == second.id
    assert _balance(Session, product_id) == 8
    assert _finance(Session) == [("expense", "purchase", Decimal("200.00"), second.id)]
    assert [row[3] for row in _finance(Session, "void")] == [first.id]


def test_undoing_or_deleting_a_trade_activity_voids_its_document_and_money():
    _, Session = make_db()
    with API(Session) as client:
        product_id = add_product(client)
        created = _purchase(client, product_id).json()
        assert client.post(f"/activities/{created['id']}/status", json={"status": "pending"}).status_code == 200
        assert [doc.status for doc in _documents(Session)] == ["void"]
        assert _balance(Session, product_id) == 0 and _finance(Session) == []

        assert client.post(f"/activities/{created['id']}/status", json={"status": "done"}).status_code == 200
        assert [doc.status for doc in _documents(Session)] == ["void", "posted"]
        assert client.delete(f"/activities/{created['id']}").status_code == 204

    assert [doc.status for doc in _documents(Session)] == ["void", "void"]
    assert _balance(Session, product_id) == 0 and _finance(Session) == []


def test_a_document_voided_on_the_warehouse_page_stays_void_until_the_trade_changes():
    _, Session = make_db()
    with API(Session) as client:
        product_id = add_product(client)
        created = _purchase(client, product_id).json()
        document_id = created["stock_document"]["id"]
        assert client.post(f"/trade/documents/{document_id}/void", json={"reason": "ซ้ำ"}).status_code == 200

        client.patch(f"/activities/{created['id']}", json={"note": "แก้หมายเหตุเท่านั้น"})
        assert [doc.status for doc in _documents(Session)] == ["void"]
        assert client.get(f"/activities/{created['id']}").json()["stock_document"]["status"] == "void"

        client.patch(f"/activities/{created['id']}", json={
            "items": [{"item_name": "ปุ๋ยหมัก", "quantity": 5, "unit": "kg", "product_id": product_id, "unit_price": "25"}],
        })
    assert [doc.status for doc in _documents(Session)] == ["void", "posted"]
    assert _balance(Session, product_id) == 5


def test_waste_cuts_stock_as_an_adjustment_without_money():
    _, Session = make_db()
    with API(Session) as client:
        product_id = add_product(client)
        _stock(client, product_id, 10)
        response = client.post("/activities", json={
            "kind": "waste", "done_on": "2025-02-01", "waste_reason": "spoiled",
            "items": [{"item_name": "ผักเน่า", "quantity": 3, "unit": "kg", "product_id": product_id}],
        })
        assert response.status_code == 201, response.text
        assert response.json()["waste_reason"] == "spoiled"

    with Session() as db:
        [movement] = db.scalars(select(StockMovement).where(StockMovement.source_type == ACTIVITY)).all()
        assert movement.movement_type == "adjustment" and movement.quantity_delta == -3
        assert db.scalars(select(FinanceEntry)).all() == []
    assert _documents(Session) == []


def test_stock_kinds_need_stock_items_the_right_partner_and_no_labor():
    _, Session = make_db()
    with API(Session) as client:
        product_id = add_product(client)
        supplier_id = _supplier(client)
        customer_id = _customer(client)
        unlinked = client.post("/activities", json={
            "kind": "waste", "done_on": "2025-02-01", "items": [{"item_name": "ของไม่มีในคลัง", "quantity": 1}],
        })
        assert unlinked.status_code == 422
        assert _purchase(client, product_id, labor_cost="100").status_code == 422
        assert client.post("/activities", json={"kind": "sale", "done_on": "2025-02-01", "supplier_id": supplier_id}).status_code == 422
        assert client.post("/activities", json={"kind": "purchase", "done_on": "2025-02-01", "customer_id": customer_id}).status_code == 422
        assert client.post("/activities", json={"kind": "general", "done_on": "2025-02-01", "waste_reason": "other"}).status_code == 422
        assert _purchase(client, product_id, supplier_id=999).status_code == 422
        general = client.post("/activities", json={"kind": "general", "done_on": "2025-02-01", "supplier_id": supplier_id, "extra_cost": "50"})
        assert general.status_code == 201, general.text

    with Session() as db:
        assert db.scalars(select(Activity)).all()[-1].supplier_id == supplier_id


def test_watering_is_ordinary_farm_work():
    _, Session = make_db()
    with API(Session) as client:
        response = client.post("/activities", json={"kind": "water", "done_on": "2025-02-01", "cycle_ids": [1, 2]})
        assert response.status_code == 201, response.text
        assert response.json()["title"] == "รดน้ำ"


def test_developer_sees_unit_prices_masked():
    _, Session = make_db()
    with API(Session) as client:
        product_id = add_product(client)
        created = _purchase(client, product_id).json()
    with API(Session, user_id=2) as client:
        item = client.get(f"/activities/{created['id']}").json()["items"][0]
    assert item["unit_price"] != "25" and Decimal(str(created["items"][0]["unit_price"])) == Decimal("25")
    assert "25" not in str(item["unit_price"])


def test_preview_shows_stock_in_and_the_purchase_expense():
    _, Session = make_db()
    with API(Session) as client:
        product_id = add_product(client)
        _stock(client, product_id, 2)
        body = {
            "kind": "purchase",
            "items": [{"item_name": "ปุ๋ยหมัก", "quantity": 10, "unit": "kg", "product_id": product_id, "unit_price": "25"}],
        }
        preview = client.post("/activities/preview", json=body).json()
        sale = client.post("/activities/preview", json={**body, "kind": "sale"}).json()

    assert preview["stock"][0]["direction"] == "in" and preview["stock"][0]["after"] == 12
    assert Decimal(preview["expense_total"]) == Decimal("250.00") and preview["income"] == []
    assert sale["stock"][0]["direction"] == "out" and sale["stock"][0]["short"] is True
    assert Decimal(sale["income_total"]) == Decimal("250.00") and sale["expenses"] == []


def test_links_say_trade_items_moved_through_the_document():
    _, Session = make_db()
    with API(Session) as client:
        product_id = add_product(client)
        created = _purchase(client, product_id).json()
        links = client.get(f"/activities/{created['id']}/links").json()
    assert [item["stock"] for item in links["items"]] == ["in_document"]
    assert links["stock_document"]["doc_no"].startswith("IN-") and links["stock_document"]["status"] == "posted"

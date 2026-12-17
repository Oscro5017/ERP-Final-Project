"""Long lists must not repeat whole-farm work for every row (SRS NFR-01, NFR-02)."""
import logging
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from datetime import timedelta

import pytest
from cryptography.fernet import Fernet, InvalidToken
from sqlalchemy import event

from app import query_helpers
from app.main import app
from app.models import Activity, CropCycle, CycleStatus, Product, SalesOrderCycle
from app.query_helpers import one_at_a_time
from app.services import secure_fields
from app.services.order_supply import today_bangkok
from tests.test_order_supply import Linked

TODAY = today_bangkok()


@pytest.fixture
def env():
    environment = Linked()
    yield environment
    app.dependency_overrides.clear()


@contextmanager
def statements(env):
    seen = []

    def record(_conn, _cursor, statement, *_args):
        seen.append(statement)

    event.listen(env.engine, "before_cursor_execute", record)
    try:
        yield seen
    finally:
        event.remove(env.engine, "before_cursor_execute", record)


def harvested_cycle(env, **values):
    """A finished cycle that gives the crop a known yield per plant."""
    with env.Session() as db:
        cycle = CropCycle(**{
            "table_id": 1, "batch_id": 1, "crop_type_id": 1, "nursery_start": TODAY - timedelta(days=60),
            "harvest_date": TODAY - timedelta(days=10), "harvest_quantity_kg": 10, "plant_count": 200,
            "status": CycleStatus.harvested, **values,
        })
        db.add(cycle)
        db.commit()
        return cycle.id


def test_order_list_reads_the_tables_once(env):
    harvested_cycle(env)
    orders = [env.order(days=60) for _ in range(4)]

    with statements(env) as seen:
        listed = env.get("/sales-orders")["items"]

    assert len(listed) == len(orders)
    assert all(order["lines"][0]["tables_needed"] for order in listed)
    assert sum("FROM tables" in statement for statement in seen) == 1


def test_order_coverage_does_not_load_finished_cycles_of_other_orders(env):
    for _ in range(3):
        harvested_cycle(env)
    own = harvested_cycle(env, harvest_quantity_kg=4)
    order = env.order(days=60)
    with env.Session() as db:
        db.add(SalesOrderCycle(line_id=order["lines"][0]["id"], cycle_id=own))
        db.commit()
    loaded = []

    def record(target, _context):
        loaded.append(target.id)

    event.listen(CropCycle, "load", record)
    try:
        with env.Session() as db:
            from app.services.order_supply import open_coverage
            coverage = open_coverage(db)[order["lines"][0]["id"]]
    finally:
        event.remove(CropCycle, "load", record)

    assert coverage.from_stock == 4  # the order's own harvest still counts
    assert loaded == [own]


def test_table_board_loads_only_cycles_still_on_a_table(env):
    cleaned = harvested_cycle(env)
    waiting = harvested_cycle(env, table_id=2)
    growing = env.cycle(0, table=3)["id"]
    env.post("/activities", {"kind": "cleanup", "status": "done", "done_on": str(TODAY), "table_ids": [1]})
    loaded = []

    def record(target, _context):
        loaded.append(target.id)

    event.listen(CropCycle, "load", record)
    try:
        board = env.get("/tables/board")
    finally:
        event.remove(CropCycle, "load", record)

    assert [table["state"] for table in board] == ["ready", "needs_cleaning", "full"]
    assert sorted(loaded) == sorted([waiting, growing]) and cleaned not in loaded


def test_activity_list_query_count_does_not_grow_with_the_list(env):
    def add(table):
        cycle = env.cycle(0, table=table, plant_count=10)["id"]
        env.post("/activities", {"kind": "general", "status": "done", "done_on": str(TODAY), "cycle_ids": [cycle]})

    add(1)
    with statements(env) as few:
        env.get("/activities?kind=general")
    add(2)
    add(3)
    with statements(env) as many:
        activities = env.get("/activities?kind=general")

    assert sorted(a["targets"][0]["table_number"] for a in activities if a["source"] == "manual") == [1, 2, 3]
    assert len(many) == len(few)


def test_product_page_only_decrypts_its_own_rows(env, caplog):
    second = env.post("/products", {"category": "seed", "name": "เมล็ด", "unit": "เมล็ด"})["id"]
    with env.Session() as db:
        db.get(Product, second).name_encrypted = b"damaged"
        db.commit()

    with caplog.at_level(logging.ERROR):
        page = env.get("/products?limit=1")

    assert page["total"] == 2 and [item["name"] for item in page["items"]] == ["กรีนโอ๊ค"]
    assert "decryption failed" not in caplog.text


def test_reading_the_same_value_again_does_not_decrypt_again(monkeypatch):
    calls = []
    original = Fernet.decrypt

    def counting(self, token, ttl=None):
        calls.append(token)
        return original(self, token, ttl)

    monkeypatch.setattr(Fernet, "decrypt", counting)
    token = secure_fields.encrypt_text("ลูกค้าลับ")

    assert [secure_fields.decrypt_text(token) for _ in range(3)] == ["ลูกค้าลับ"] * 3
    assert len(calls) == 1


def test_remembered_values_are_not_readable_with_another_key(monkeypatch):
    token = secure_fields.encrypt_text("ลูกค้าลับ")
    assert secure_fields.decrypt_text(token) == "ลูกค้าลับ"

    other = secure_fields.get_settings().model_copy(update={"encryption_key": Fernet.generate_key().decode()})
    monkeypatch.setattr(secure_fields, "get_settings", lambda: other)

    with pytest.raises(InvalidToken):
        secure_fields.decrypt_text(token)


@pytest.mark.parametrize("path", ["/crop-cycles", "/tasks"])
def test_full_lists_read_columns_instead_of_whole_records(env, path):
    cycle = env.cycle(0)["id"]
    env.post("/activities", {"kind": "general", "status": "done", "done_on": str(TODAY), "cycle_ids": [cycle]})
    loaded = []

    def record(target, _context):
        loaded.append(target)

    for model in (Activity, CropCycle):
        event.listen(model, "load", record)
    try:
        rows = env.get(path)
    finally:
        for model in (Activity, CropCycle):
            event.remove(model, "load", record)

    assert rows
    assert loaded == []


def test_listed_task_matches_the_single_task(env):
    cycles = [env.cycle(0, table=table, plant_count=10)["id"] for table in (1, 2)]
    for number in (0, 1, 2):
        env.post("/activities", {
            "kind": "general", "title": f"งาน {number}", "status": "pending", "planned_date": str(TODAY),
            "cycle_ids": cycles[:number], "labor_cost": 50,
        })
    env.order(days=60)

    listed = env.get("/tasks?status=pending")

    assert {task["cycle_count"] for task in listed} >= {0, 1, 2}
    for task in listed:
        single = env.patch(f"/tasks/{task['id']}", {"status": "pending"})
        assert {**single, "order_line_id": None, "planting_ready": False} == {
            **task, "order_line_id": None, "planting_ready": False}


def test_listed_cycle_matches_the_single_cycle(env):
    cycle = env.cycle(-20, plant_count=10, seed_count=12)
    single = env.patch(f"/crop-cycles/{cycle['id']}", {"plant_count": 11})
    [listed] = env.get("/crop-cycles")
    assert {**single, "warnings": []} == listed


def test_heavy_lists_take_turns():
    running, most, guard = 0, 0, threading.Lock()

    @one_at_a_time
    def build_list(value):
        nonlocal running, most
        with guard:
            running += 1
            most = max(most, running)
        time.sleep(0.02)
        with guard:
            running -= 1
        return value

    with ThreadPoolExecutor(4) as pool:
        assert list(pool.map(build_list, range(4))) == [0, 1, 2, 3]
    assert most == 1


def test_a_failed_heavy_list_lets_the_next_one_run():
    @one_at_a_time
    def build_list(fail):
        if fail:
            raise ValueError("broken")
        return "ok"

    with pytest.raises(ValueError):
        build_list(True)
    with ThreadPoolExecutor(1) as pool:
        assert pool.submit(build_list, False).result(timeout=2) == "ok"


@pytest.mark.parametrize("path", [
    "/crop-cycles", "/tables/board", "/tasks", "/activities", "/sales-orders", "/customers",
])
def test_long_lists_wait_for_their_turn(env, path):
    with ThreadPoolExecutor(1) as pool:
        with query_helpers.heavy_list_turn:
            request = pool.submit(env.client.get, path)
            with pytest.raises(TimeoutError):
                request.result(timeout=0.3)
        assert request.result(timeout=5).status_code == 200


def test_long_answers_are_compressed_for_slow_connections(env):
    for _ in range(5):
        harvested_cycle(env)

    plain = env.client.get("/crop-cycles", headers={"Accept-Encoding": "identity"})
    packed = env.client.get("/crop-cycles", headers={"Accept-Encoding": "gzip"})

    assert "content-encoding" not in plain.headers
    assert packed.headers["content-encoding"] == "gzip"
    assert int(packed.headers["content-length"]) < int(plain.headers["content-length"]) / 2
    assert packed.json() == plain.json()

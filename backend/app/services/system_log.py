"""A log of what the system changed, for the small notices in the app and the history page.

Every request that writes (POST, PUT, PATCH, DELETE) and every scheduled job runs inside a
capture. While it runs, each committed flush adds the rows it created, changed, voided or
deleted to the capture; rows of a transaction that rolls back are dropped. At the end, one
``SystemEvent`` row holds the list, so the app can show "the system also cut seed stock
and made 2 tasks" right after the owner saves, and the history shows what the nightly
jobs did while nobody was looking.

Only table names, row ids, field names and status codes are stored, never names, notes or
money, so the log needs no encryption and developers can read it to study the system.
"""
from __future__ import annotations

import logging
import threading
from contextlib import contextmanager
from contextvars import ContextVar
from dataclasses import dataclass, field
from datetime import timedelta

from sqlalchemy import delete, event, inspect
from sqlalchemy.orm import Session

from ..models import SystemEvent, utc_now

logger = logging.getLogger(__name__)

KEEP_DAYS = 365
MAX_CHANGES = 300
_PENDING = "system_log_pending"

# Tables worth showing, with the Thai noun used in the summary. Others (weather, sensor
# readings, change notes, link tables) are details of these or too frequent to be useful.
TABLES = {
    "activities": "งาน",
    "crop_cycles": "รอบปลูก",
    "harvest_entries": "บันทึกเก็บเกี่ยว",
    "stock_movements": "รายการเคลื่อนไหวสต็อก",
    "stock_documents": "เอกสารรับเข้า-ส่งออก",
    "stock_waste": "รายการของเสีย",
    "finance_entries": "รายการรับ-จ่าย",
    "sales_orders": "ออเดอร์",
    "sales_order_deliveries": "การส่งของ",
    "notifications": "การแจ้งเตือน",
    "products": "สินค้า",
    "customers": "ลูกค้า",
    "suppliers": "ซัพพลายเออร์",
    "users": "บัญชีผู้ใช้",
    "automation_preferences": "การตั้งค่าอัตโนมัติ",
    "insights": "ข้อมูลเชิงลึก",
    "recommendations": "คำแนะนำ",
    "input_applications": "การใช้ปัจจัยการผลิต",
    "product_shelf_life": "อายุของสด",
    "tables": "โต๊ะปลูก",
}
# Reading a reminder is not something the system did.
_CREATE_ONLY = {"notifications"}
_STATUS_FIELD = {
    "activities": "status",
    "crop_cycles": "status",
    "sales_orders": "status",
    "stock_documents": "status",
    "finance_entries": "status",
    "insights": "status",
    "recommendations": "status",
    "users": "is_active",
}
_VOID_FIELDS = ("deleted_at", "voided_at", "retired_at")
_QUIET_FIELDS = {"updated_at", "created_at"}

STATUS_LABELS = {
    "crop_cycles": {
        "nursery": "อนุบาล", "bushed": "สร้างพุ่ม", "ready_to_harvest": "พร้อมเก็บเกี่ยว",
        "harvesting": "กำลังเก็บเกี่ยว", "harvested": "เก็บเกี่ยวแล้ว",
    },
    "activities": {"pending": "รอทำ", "in_progress": "กำลังทำ", "done": "เสร็จแล้ว"},
    "sales_orders": {"open": "เปิดอยู่", "delivered": "ส่งครบแล้ว", "cancelled": "ยกเลิก", "closed": "ปิดแล้ว"},
    "stock_documents": {"posted": "บันทึกแล้ว", "void": "ยกเลิก"},
    "finance_entries": {"posted": "บันทึกแล้ว", "void": "ยกเลิก"},
    "users": {"true": "ใช้งานได้", "false": "ปิดใช้งาน"},
}
_VERBS = {"create": "สร้าง", "update": "แก้ไข", "void": "ยกเลิก", "delete": "ลบ"}
# Where the general verb reads wrong, e.g. a table is taken out of use, not cancelled.
_VERB_FOR = {("void", "tables"): "เลิกใช้", ("create", "tables"): "เพิ่ม"}

# Scheduled jobs, by the label main.py logs them under.
JOB_LABELS = {
    "weather sync": "ดึงสภาพอากาศเมื่อวาน",
    "weather catch-up": "เติมสภาพอากาศย้อนหลัง",
    "forecast snapshot": "เก็บพยากรณ์อากาศ",
    "startup forecast snapshot": "เก็บพยากรณ์อากาศตอนเปิดระบบ",
    "order replan": "วางแผนปลูกตามออเดอร์ใหม่",
    "crop stage update": "เลื่อนระยะรอบปลูกตามวัน",
    "morning reminders": "สร้างการแจ้งเตือนตอนเช้า",
    "database backup": "สำรองฐานข้อมูล",
}

# First path segment of a request, and what it is about.
_SECTIONS = {
    "activities": "กิจกรรม", "tasks": "งาน", "crop-cycles": "รอบปลูก", "products": "สินค้า",
    "stock": "สต็อก", "trade": "เอกสารรับเข้า-ส่งออก", "sales-orders": "ออเดอร์", "finance": "การเงิน",
    "customers": "ลูกค้า", "suppliers": "ซัพพลายเออร์", "auth": "บัญชี", "preferences": "การตั้งค่าอัตโนมัติ",
    "notifications": "การแจ้งเตือน", "insights": "ข้อมูลเชิงลึก", "freshness": "ของสด",
    "weather": "สภาพอากาศ", "tables": "โต๊ะปลูก", "crop-types": "ชนิดพืช",
    "harvests": "บันทึกเก็บเกี่ยว", "waste": "ของเสีย", "system-events": "บันทึกระบบ",
}
_ACTION_WORDS = {
    "status": "เปลี่ยนสถานะ", "void": "ยกเลิก", "deliver": "ส่งของ", "close": "ปิด", "harvests": "บันทึกเก็บเกี่ยว",
    "planting": "สร้างรอบปลูก", "adjustments": "ปรับยอด", "inbound": "รับเข้า", "outbound": "ส่งออก",
    "waste": "บันทึกของเสีย", "change-password": "เปลี่ยนรหัสผ่าน", "logout-everywhere": "ออกจากระบบทุกเครื่อง",
    "expiry": "แก้วันหมดอายุ", "sync-yesterday": "ดึงข้อมูล", "retire": "เลิกใช้", "restore": "นำกลับมาใช้",
    "undo": "ย้อนกลับ",
}
_METHOD_VERBS = {"POST": "บันทึก", "PUT": "ตั้งค่า", "PATCH": "แก้ไข", "DELETE": "ลบ"}


@dataclass
class Capture:
    source: str  # "request" or "job"
    action: str
    user_id: int | None = None
    status: str = "ok"
    error: str | None = None
    note: str | None = None
    bind: object = None
    changes: list[dict] = field(default_factory=list)
    lock: threading.Lock = field(default_factory=threading.Lock, repr=False)


_current: ContextVar[Capture | None] = ContextVar("system_log_capture", default=None)


def current() -> Capture | None:
    return _current.get()


def note_actor(user_id: int) -> None:
    """Called once the request knows who is logged in."""
    capture = _current.get()
    if capture is not None and capture.user_id is None:
        capture.user_id = user_id


# --- collecting changes from the ORM -------------------------------------------------------

def _row_id(obj) -> int | None:
    # Read the key from the row itself: during after_flush new rows have their id but no identity yet.
    key = inspect(obj).mapper.primary_key_from_instance(obj)
    return key[0] if len(key) == 1 else None


def _text(value) -> str | None:
    if value is None:
        return None
    value = getattr(value, "value", value)
    if isinstance(value, bool):
        return "true" if value else "false"
    return str(value)


def _describe_dirty(table: str, obj) -> dict | None:
    state = inspect(obj)
    changed = []
    for attr in state.mapper.column_attrs:
        history = state.attrs[attr.key].history
        if history.has_changes() and attr.key not in _QUIET_FIELDS:
            changed.append(attr.key)
    if not changed:
        return None
    for name in _VOID_FIELDS:
        if name in changed:
            history = state.attrs[name].history
            before = history.deleted[0] if history.deleted else None
            if before is None and getattr(obj, name) is not None:
                return {"action": "void"}
    status_field = _STATUS_FIELD.get(table)
    if status_field and status_field in changed:
        history = state.attrs[status_field].history
        before = _text(history.deleted[0]) if history.deleted else None
        after = _text(getattr(obj, status_field))
        if before != after:
            if table in ("stock_documents", "finance_entries") and after == "void":
                return {"action": "void"}
            return {"action": "status", "from": before, "to": after}
    return {"action": "update", "fields": sorted(changed)}


def _after_flush(session: Session, _flush_context) -> None:
    if _current.get() is None:
        return
    try:
        pending = session.info.setdefault(_PENDING, [])
        for kind, objects in (("create", session.new), ("delete", session.deleted), ("dirty", session.dirty)):
            for obj in objects:
                table = getattr(obj, "__tablename__", None)
                if table not in TABLES:
                    continue
                if kind == "dirty":
                    if table in _CREATE_ONLY or not session.is_modified(obj, include_collections=False):
                        continue
                    change = _describe_dirty(table, obj)
                    if change is None:
                        continue
                else:
                    change = {"action": kind}
                pending.append({"table": table, "id": _row_id(obj), **change})
    except Exception:  # the log must never break the work it describes
        logger.exception("Could not note the changes of a flush.")


def _after_commit(session: Session) -> None:
    pending = session.info.pop(_PENDING, None)
    capture = _current.get()
    if not pending or capture is None:
        return
    with capture.lock:
        capture.changes.extend(pending)
        if capture.bind is None:
            capture.bind = session.get_bind()


def _after_rollback(session: Session) -> None:
    session.info.pop(_PENDING, None)


event.listen(Session, "after_flush", _after_flush)
event.listen(Session, "after_commit", _after_commit)
event.listen(Session, "after_rollback", _after_rollback)


def merge_changes(changes: list[dict]) -> list[dict]:
    """One entry per row: a row made and then edited in the same request is just "create"."""
    merged: dict[tuple, dict] = {}
    for change in changes:
        key = (change["table"], change["id"])
        old = merged.get(key)
        if old is None:
            merged[key] = dict(change)
            continue
        action = change["action"]
        if old["action"] == "create":
            if action == "delete":
                del merged[key]
            continue
        if action in ("delete", "void") or old["action"] in ("delete", "void"):
            merged[key] = {**old, "action": action if action in ("delete", "void") else old["action"]}
            merged[key].pop("fields", None)
        elif action == "status":
            start = old.get("from") if old["action"] == "status" else change.get("from")
            if start == change.get("to"):
                del merged[key]
            else:
                merged[key] = {"table": change["table"], "id": change["id"], "action": "status", "from": start, "to": change.get("to")}
        elif old["action"] == "update":
            old["fields"] = sorted(set(old.get("fields", [])) | set(change.get("fields", [])))
    return list(merged.values())


# --- wording ----------------------------------------------------------------------------

def status_label(table: str, value: str | None) -> str:
    if value is None:
        return "-"
    return STATUS_LABELS.get(table, {}).get(value, value)


def summarize(changes: list[dict]) -> list[str]:
    """Short Thai lines, e.g. "สร้างงาน 2 รายการ" or "รอบปลูก #4: อนุบาล → สร้างพุ่ม"."""
    counts: dict[tuple[str, str], int] = {}
    lines: list[str] = []
    status_lines: list[str] = []
    for change in changes:
        table, action = change["table"], change["action"]
        if action == "status":
            status_lines.append(
                f"{TABLES[table]} #{change['id']}: {status_label(table, change.get('from'))} → {status_label(table, change.get('to'))}"
            )
        else:
            counts[(action, table)] = counts.get((action, table), 0) + 1
    for action in ("create", "update", "void", "delete"):
        for (kind, table), count in counts.items():
            if kind == action:
                lines.append(f"{_VERB_FOR.get((action, table), _VERBS[action])}{TABLES[table]} {count} รายการ")
    if len(status_lines) > 6:
        status_lines = status_lines[:5] + [f"และเปลี่ยนสถานะอีก {len(status_lines) - 5} รายการ"]
    return status_lines + lines


def describe_action(source: str, action: str) -> str:
    """A Thai title for an event, e.g. "เปลี่ยนสถานะรอบปลูก" for POST /crop-cycles/{cycle_id}/status."""
    if source == "job":
        return JOB_LABELS.get(action, action)
    method, _, path = action.partition(" ")
    parts = [part for part in path.strip("/").split("/") if part and not part.startswith("{") and not part.isdigit()]
    if not parts:
        return action
    section = next((_SECTIONS[part] for part in reversed(parts) if part in _SECTIONS), _SECTIONS.get(parts[0], parts[0]))
    word = None if method == "DELETE" else _ACTION_WORDS.get(parts[-1])
    if word:
        return word if section in word else f"{word} ({section})"
    return f"{_METHOD_VERBS.get(method, method)}{section}"


# --- where to look in the app ------------------------------------------------------------

# The page that shows each kind of row. Rows that need the database to find their page
# (an activity's date, a harvest's cycle) are handled in ``link_for``.
_PAGES = {
    "crop_cycles": "/plots/{id}",
    "tables": "/plots",
    "stock_movements": "/warehouse/history",
    "stock_documents": "/warehouse/documents",
    "stock_waste": "/warehouse/fresh",
    "product_shelf_life": "/warehouse/fresh",
    "products": "/warehouse/items",
    "finance_entries": "/finance",
    "sales_orders": "/sales/orders",
    "sales_order_deliveries": "/sales/orders",
    "customers": "/partners/customers",
    "suppliers": "/partners/suppliers",
    "users": "/settings",
    "automation_preferences": "/settings",
    "insights": "/insights",
    "recommendations": "/insights",
    "input_applications": "/activities",
    "notifications": "/",
}

FIELD_LABELS = {
    "status": "สถานะ", "title": "ชื่องาน", "planned_date": "วันที่กำหนด", "done_on": "วันที่ทำเสร็จ",
    "kind": "ประเภท", "remind": "การเตือน", "notes": "หมายเหตุ", "note": "หมายเหตุ", "cost": "ค่าใช้จ่าย",
    "quantity": "จำนวน", "quantity_kg": "น้ำหนัก (กก.)", "harvest_quantity_kg": "ผลผลิตรวม (กก.)",
    "seed_count": "จำนวนเมล็ด", "plant_count": "จำนวนต้น", "capacity_plants": "ความจุ (ต้น)",
    "transplant_date": "วันย้ายปลูก", "harvest_date": "วันเก็บเกี่ยว", "nursery_start": "วันเริ่มเพาะ",
    "expected_transplant_on": "วันย้ายปลูกที่คาด", "expected_ready_on": "วันพร้อมเก็บที่คาด",
    "table_id": "โต๊ะ", "crop_type_id": "ชนิดพืช", "product_id": "สินค้า", "unit": "หน่วย",
    "amount": "จำนวนเงิน", "amount_encrypted": "จำนวนเงิน", "category": "หมวด", "entry_date": "วันที่",
    "delivery_date": "วันส่ง", "closed_at": "วันปิด", "mode": "รูปแบบ", "value": "ค่า",
    "password_hash": "รหัสผ่าน", "password_changed_at": "เวลาเปลี่ยนรหัส", "token_version": "เซสชันที่ใช้อยู่",
    "is_active": "การใช้งาน", "role": "บทบาท", "retired_at": "เลิกใช้", "min_stock": "จุดสั่งซื้อ",
    "warn_days": "วันเตือนก่อนหมดอายุ", "shelf_life_days": "อายุ (วัน)",
}


def field_label(name: str) -> str:
    if name in FIELD_LABELS:
        return FIELD_LABELS[name]
    base = name.removesuffix("_encrypted").removesuffix("_hash")
    return FIELD_LABELS.get(base, name)


def link_for(db: Session, change: dict) -> str | None:
    """The app page that shows this row, with ``focus`` so the page can scroll to it and mark it."""
    from ..models import Activity, HarvestEntry

    table, row_id = change["table"], change.get("id")
    if row_id is None or change["action"] == "delete":
        return None
    focus = f"focus={table}-{row_id}"
    if table == "activities":
        activity = db.get(Activity, row_id)
        if activity is None or activity.deleted_at is not None:
            return None
        return f"/activities?date={activity.planned_date.isoformat()}&{focus}"
    if table == "harvest_entries":
        entry = db.get(HarvestEntry, row_id)
        return f"/plots/{entry.crop_cycle_id}" if entry is not None else None
    page = _PAGES.get(table)
    if page is None:
        return None
    if "{id}" in page:
        return page.format(id=row_id)
    return f"{page}?{focus}"


# --- writing events ----------------------------------------------------------------------

def write_event(capture: Capture, fallback_bind=None, always: bool = False) -> int | None:
    """Store the capture as one event; returns its id, or None when there was nothing to say."""
    changes = merge_changes(capture.changes)
    if not changes and not always:
        return None
    bind = capture.bind or fallback_bind
    if bind is None:
        return None
    summary = summarize(changes)
    if capture.note:
        summary.append(capture.note)
    if not summary:
        summary = ["ไม่มีข้อมูลที่ต้องเปลี่ยน"]
    token = _current.set(None)
    try:
        with Session(bind=bind) as db:
            row = SystemEvent(
                source=capture.source, user_id=capture.user_id, action=capture.action[:120],
                status=capture.status, error=(capture.error or None) and capture.error[:200],
                summary=summary, changes=changes[:MAX_CHANGES],
            )
            db.add(row)
            if capture.source == "job":
                db.execute(delete(SystemEvent).where(SystemEvent.created_at < utc_now() - timedelta(days=KEEP_DAYS)))
            db.commit()
            return row.id
    except Exception:
        logger.exception("Could not store a system event.")
        return None
    finally:
        _current.reset(token)


@contextmanager
def capture_request(method: str, path: str):
    capture = Capture(source="request", action=f"{method} {path}")
    token = _current.set(capture)
    try:
        yield capture
    finally:
        _current.reset(token)


@contextmanager
def capture_job(label: str, fallback_bind):
    """Log a scheduled job even when it changed nothing, so the history shows it ran."""
    capture = Capture(source="job", action=label)
    token = _current.set(capture)
    try:
        yield capture
    except Exception as exc:
        capture.status, capture.error = "error", type(exc).__name__
        raise
    finally:
        _current.reset(token)
        write_event(capture, fallback_bind=fallback_bind, always=True)

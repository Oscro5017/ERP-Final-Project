"""Undo the extras the system added on its own in one event, using what the system log recorded.

Three extras can be taken back, because each is a plain "made" or "status changed" row that
the log already names:

* income or expense recorded with a delivery or a stock document  -> voided
* an order closed when its last delivery was posted                -> opened again
* tasks made for the cycles of a new planting                      -> cancelled while still pending,
                                                                      and the cycle stops making tasks

The delivery, the stock movement and the planting themselves stay: they are what the person asked for.
Nothing is deleted outright, and the undo is itself a write, so it shows up in the log. Whether an
undo is still possible is read from the rows now, so asking twice is safe and anything someone
has worked on since (a task started, an order cancelled) is kept as it is.
"""
from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass, field

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models import Activity, FinanceEntry, SalesOrder, SystemEvent, utc_now
from .crop_cycle_options import save_cycle_options
from .sales_orders import replan_open_orders
from .secure_fields import encrypt_text

DELIVER = "POST /sales-orders/{order_id}/deliver"
STOCK_DOCUMENTS = ("POST /trade/inbound", "POST /trade/outbound")
PLANTING = "POST /sales-orders/lines/{line_id}/planting"
REASON = "ย้อนกลับจากบันทึกระบบ"


class UndoBlocked(Exception):
    """The event has nothing left that can be taken back."""


@dataclass
class UndoPlan:
    # none: nothing here to undo · available · partial: some stays · blocked: all of it stays · done: already undone
    status: str = "none"
    items: list[str] = field(default_factory=list)
    kept: list[str] = field(default_factory=list)
    reason: str | None = None
    steps: list[Callable[[], None]] = field(default_factory=list, repr=False)


def _made(changes: list[dict], table: str) -> list[int]:
    return [change["id"] for change in changes if change["table"] == table and change["action"] == "create" and change.get("id")]


def _plan_finance(db: Session, changes: list[dict], plan: UndoPlan) -> bool:
    ids = _made(changes, "finance_entries")
    if not ids:
        return False
    entries = db.scalars(select(FinanceEntry).where(FinanceEntry.id.in_(ids), FinanceEntry.status == "posted")).all()
    if entries:
        word = "รายรับ" if entries[0].direction == "income" else "รายจ่าย"
        plan.items.append(f"ยกเลิก{word}ที่ลงให้ {len(entries)} รายการ")

        def apply() -> None:
            for entry in entries:
                entry.status = "void"
                entry.voided_at = utc_now()
                entry.void_reason_encrypted = encrypt_text(REASON).encode("ascii")

        plan.steps.append(apply)
    return True


def _plan_order(db: Session, changes: list[dict], plan: UndoPlan) -> bool:
    closed = [change for change in changes if change["table"] == "sales_orders" and change["action"] == "status" and change.get("to") == "delivered"]
    if not closed:
        return False
    orders = [order for change in closed if (order := db.get(SalesOrder, change["id"])) is not None and order.status == "delivered"]
    if orders:
        plan.items.append("เปิดออเดอร์กลับเป็นเปิดอยู่" if len(orders) == 1 else f"เปิดออเดอร์กลับ {len(orders)} รายการ")

        def apply() -> None:
            for order in orders:
                order.status = "open"
                order.closed_at = None

        plan.steps.append(apply)
    return True


def _plan_tasks(db: Session, changes: list[dict], plan: UndoPlan) -> bool:
    cycle_ids = _made(changes, "crop_cycles")
    # Only the tasks that follow the new cycles; order plans made by the re-plan are not "tasks the system added".
    ids = [activity_id for activity_id in _made(changes, "activities")]
    if not cycle_ids or not ids:
        return False
    activities = db.scalars(select(Activity).where(
        Activity.id.in_(ids), Activity.cycle_id.in_(cycle_ids), Activity.source == "auto", Activity.deleted_at.is_(None),
    )).all()
    if not activities:
        return bool(db.scalar(select(Activity.id).where(Activity.id.in_(ids), Activity.cycle_id.in_(cycle_ids))))
    open_tasks = [activity for activity in activities if activity.status == "pending"]
    started = len(activities) - len(open_tasks)
    if started:
        plan.kept.append(f"งานที่เริ่มทำหรือเสร็จแล้ว {started} รายการ คงไว้")
    if open_tasks:
        plan.items.append(f"ยกเลิกงานที่สร้างให้และไม่สร้างงานอัตโนมัติให้รอบนี้ต่อ ({len(open_tasks)} งาน)")

        def apply() -> None:
            for activity in open_tasks:
                activity.deleted_at = utc_now()
            for cycle_id in cycle_ids:
                save_cycle_options(db, cycle_id, {"create_tasks": False})

        plan.steps.append(apply)
    return True


def plan_undo(db: Session, event: SystemEvent) -> UndoPlan:
    plan = UndoPlan()
    if event.source != "request" or event.status != "ok":
        return plan
    changes = event.changes or []
    found = False
    if event.action in (DELIVER, *STOCK_DOCUMENTS):
        found = _plan_finance(db, changes, plan) or found
    if event.action == DELIVER:
        found = _plan_order(db, changes, plan) or found
    if event.action == PLANTING:
        found = _plan_tasks(db, changes, plan) or found
    if not found:
        return plan
    if plan.items:
        plan.status = "partial" if plan.kept else "available"
    elif plan.kept:
        plan.status = "blocked"
        plan.reason = "สิ่งที่ระบบทำให้ถูกใช้งานต่อไปแล้ว จึงย้อนกลับไม่ได้"
    else:
        plan.status = "done"
    return plan


def apply_undo(db: Session, event: SystemEvent) -> None:
    plan = plan_undo(db, event)
    if not plan.items:
        raise UndoBlocked(plan.reason or "ไม่มีอะไรให้ย้อนกลับแล้ว")
    for step in plan.steps:
        step()
    if event.action == DELIVER:
        replan_open_orders(db)
    db.flush()

"""What an activity is linked to, and what it will do once it is done.

Two questions the activity form and the activity card answer for the owner:
- before saving: "when this is done, the system will cut X from stock and post Y as expenses";
- afterwards: "this activity covers these crop cycles, cut these items, posted these expenses".

The preview runs the real activity code (targets, shares, unit conversion, cost split) on an
activity that is never committed, so it cannot drift from what saving actually does.
"""
from __future__ import annotations

from decimal import ROUND_HALF_UP, Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models import Activity, ActivityStatus, CropCycle, FinanceEntry, Product, Role, StockDocument, StockMovement, Table
from .activities import ActivityError, ItemInput, _wanted_movements, set_items, set_targets, today_bangkok
from .activity_trade import TRADE_KINDS
from .products_stock import convert_quantity, on_hand_grouped
from .secure_fields import decrypt_number
from .secure_fields import present_number_safe, present_text_safe
from .source_types import ACTIVITY, TASK
from .task_finance import split_by_share

_CENT = Decimal("0.01")


def _product_name(product: Product, role: Role) -> str:
    return present_text_safe(product.name_encrypted, role, table="products", row_id=product.id, field="name").value


def _target_rows(db: Session, activity: Activity) -> list[dict]:
    rows = []
    for target in sorted(activity.targets, key=lambda row: (row.crop_cycle_id is None, row.crop_cycle_id or 0, row.table_id or 0)):
        cycle = db.get(CropCycle, target.crop_cycle_id) if target.crop_cycle_id else None
        table = cycle.table if cycle else (db.get(Table, target.table_id) if target.table_id else None)
        rows.append({
            "crop_cycle_id": target.crop_cycle_id,
            "table_id": table.id if table else target.table_id,
            "table_number": table.table_number if table else None,
            "cycle_code": cycle.cycle_code if cycle else None,
            "crop_name": cycle.crop_type.name if cycle and cycle.crop_type else None,
            "share": target.share,
        })
    return rows


def _cost(labor, extra) -> Decimal | None:
    if labor is None and extra is None:
        return None
    return (Decimal(str(labor or 0)) + Decimal(str(extra or 0))).quantize(_CENT, rounding=ROUND_HALF_UP)


def preview(db: Session, payload, role: Role) -> dict:
    """Effects of the activity in ``payload`` if it were marked done. Leaves the database as it was."""
    activity = Activity(
        kind=payload.kind, title="preview", is_encrypted=False, source="manual",
        planned_date=payload.planned_date or today_bangkok(), status=ActivityStatus.done.value,
        done_on=payload.planned_date or today_bangkok(),
    )
    try:
        db.add(activity)
        set_targets(db, activity, payload.cycle_ids, payload.table_ids, {s.crop_cycle_id: s.share for s in payload.shares})
        items = [
            ItemInput(item.item_name, item.quantity, item.unit, item.product_id, "product_id" in item.model_fields_set, item.unit_price)
            for item in payload.items
        ]
        set_items(db, activity, items)
        # set_items skips blank names and fills product_id from earlier use of the same name.
        typed = [item.item_name.strip() for item in payload.items if item.item_name.strip()]
        not_linked = [name for name, row in zip(typed, activity.items) if row.product_id is None]
        db.flush()
        wanted, warnings = _wanted_movements(db, activity)
        trade_total = None
        if payload.kind in TRADE_KINDS:
            wanted, warnings, trade_total = _trade_movements(db, activity)
        targets = _target_rows(db, activity)
        balances = on_hand_grouped(db, [product_id for product_id, _delta, _unit in wanted])

        stock = []
        for product_id, delta, unit in wanted:
            product = db.get(Product, product_id)
            before = balances.get(product_id, 0.0)
            after = before + delta
            stock.append({
                "product_id": product_id, "name": _product_name(product, role),
                "quantity": round(abs(delta), 4), "unit": product.unit, "entered_unit": unit,
                "on_hand": round(before, 4), "after": round(after, 4), "short": after < 0,
                "direction": "in" if delta > 0 else "out",
            })
        mismatched = {int(warning.split(":", 1)[1]) for warning in warnings if warning.startswith("unit_mismatch:")}
        unit_mismatch = [_product_name(db.get(Product, product_id), role) for product_id in sorted(mismatched)]

        total = _cost(payload.labor_cost, payload.extra_cost)
        expenses = []
        if total is not None:
            shares = [(row["crop_cycle_id"], row["share"] or 1.0) for row in targets if row["crop_cycle_id"] is not None]
            parts = split_by_share(total, shares) if shares else [(None, total)]
            by_cycle = {row["crop_cycle_id"]: row for row in targets}
            for cycle_id, amount in parts:
                row = by_cycle.get(cycle_id)
                expenses.append({
                    "crop_cycle_id": cycle_id,
                    "label": f"โต๊ะ {row['table_number']} · รอบ {row['cycle_code']}" if row else "ค่าใช้จ่ายรวมของฟาร์ม",
                    "share": row["share"] if row else None,
                    "amount": amount,
                })
        income, income_total = [], None
        if trade_total is not None:
            row = {"crop_cycle_id": None, "share": None, "amount": trade_total}
            if payload.kind == "purchase":
                expenses, total = [{**row, "label": "ค่าซื้อของ"}], trade_total
            else:
                income, income_total = [{**row, "label": "รายได้จากการขาย"}], trade_total
        return {
            "targets": targets, "stock": stock, "not_linked": not_linked, "unit_mismatch": unit_mismatch,
            "expenses": expenses, "expense_total": total, "income": income, "income_total": income_total,
        }
    finally:
        # Nothing here is kept: not the activity, not the catalog names set_items remembers.
        db.rollback()


def _trade_movements(db: Session, activity: Activity) -> tuple[list[tuple[int, float, str]], list[str], Decimal | None]:
    """Stock in (purchase) or out (sale) and the priced total, as the trade document will post them."""
    sign = 1 if activity.kind == "purchase" else -1
    wanted, warnings, total, priced = [], [], Decimal("0"), False
    for item in activity.items:
        product = db.get(Product, item.product_id) if item.product_id else None
        if product is None:
            continue
        unit = item.unit.strip() or product.unit
        quantity = decrypt_number(item.quantity_encrypted)
        if item.unit_price_encrypted:
            priced = True
            total += (Decimal(str(quantity)) * Decimal(str(decrypt_number(item.unit_price_encrypted)))).quantize(_CENT, rounding=ROUND_HALF_UP)
        try:
            wanted.append((product.id, sign * convert_quantity(quantity, unit, product.unit), unit))
        except ValueError:
            warnings.append(f"unit_mismatch:{product.id}")
    return wanted, sorted(set(warnings)), total if priced else None


def links(db: Session, activity: Activity, role: Role) -> dict:
    """What a saved activity covers and what it produced so far."""
    done = activity.status == ActivityStatus.done.value
    movements = db.scalars(select(StockMovement).where(
        StockMovement.source_type == ACTIVITY, StockMovement.source_id == activity.id, StockMovement.voided_at.is_(None),
    )).all()
    moved = {movement.product_id: movement for movement in movements}
    document = db.get(StockDocument, activity.stock_document_id) if activity.stock_document_id else None
    in_document = activity.kind in TRADE_KINDS and document is not None and document.status == "posted"
    items = []
    for item in activity.items:
        name = present_text_safe(item.item_name_encrypted, role, table="activity_items", row_id=item.id, field="item_name").value
        quantity = present_number_safe(item.quantity_encrypted, role, table="activity_items", row_id=item.id, field="quantity").value
        movement = moved.get(item.product_id) if item.product_id else None
        items.append({
            "name": name, "quantity": quantity, "unit": item.unit, "product_id": item.product_id,
            "movement_id": movement.id if movement else None,
            "stock": (
                "not_linked" if item.product_id is None
                else "in_document" if in_document
                else "deducted" if movement else "on_done"
            ),
        })

    entries = db.scalars(select(FinanceEntry).where(
        FinanceEntry.source_type == TASK, FinanceEntry.source_id == activity.id,
        FinanceEntry.is_auto.is_(True), FinanceEntry.status == "posted",
    ).order_by(FinanceEntry.id)).all()
    target_rows = _target_rows(db, activity)
    targets = {row["crop_cycle_id"]: row for row in target_rows if row["crop_cycle_id"] is not None}
    expenses = []
    for entry in entries:
        amount = present_number_safe(entry.amount_encrypted, role, table="finance_entries", row_id=entry.id, field="amount").value
        row = targets.get(entry.crop_cycle_id)
        expenses.append({
            "finance_entry_id": entry.id, "crop_cycle_id": entry.crop_cycle_id, "amount": amount,
            "label": f"โต๊ะ {row['table_number']} · รอบ {row['cycle_code']}" if row else "ค่าใช้จ่ายรวมของฟาร์ม",
        })
    has_cost = activity.labor_cost_encrypted is not None or activity.extra_cost_encrypted is not None
    return {
        "activity_id": activity.id,
        "done": done,
        "targets": target_rows,
        "items": items,
        "expenses": expenses,
        "cost": "posted" if entries else "on_done" if has_cost else "none",
        "stock_document": {"id": document.id, "doc_no": document.doc_no, "status": document.status} if document else None,
        "is_masked": role != Role.owner,
    }

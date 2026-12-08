"""Purchases and sales recorded as activities issue the same trade documents as the warehouse page.

A finished purchase posts an inbound document (stock in, an expense when priced); a finished sale
posts an outbound one (stock out, income when priced). The activity keeps the lines, prices and
counterparty; the document is what it produced, like the stock movements of other activities:
- editing what the document says voids it and posts a new one;
- moving the activity back to "not done" or deleting it voids the document and its finance entry;
- a document someone voided on the warehouse page stays void until the activity's trade
  details change again, so a deliberate void is not undone behind the owner's back.
"""
from __future__ import annotations

from decimal import ROUND_HALF_UP, Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models import Activity, ActivityKind, ActivityStatus, StockDocument, StockDocumentLine
from ..schemas.stock_documents import InboundDocumentCreate, OutboundDocumentCreate, StockDocumentLineCreate
from .finance_entries import create_auto_finance_for_document, void_auto_finance_for_document
from .secure_fields import decrypt_number, safe_decrypt_number
from .stock_documents import create_stock_document, void_stock_document

TRADE_KINDS = (ActivityKind.purchase.value, ActivityKind.sale.value)
_QUANTITY = Decimal("0.001")
_MONEY = Decimal("0.01")


class TradeError(ValueError):
    """The trade document cannot be issued as the activity stands."""


def _doc_type(activity: Activity) -> str:
    return "inbound" if activity.kind == ActivityKind.purchase.value else "outbound"


def _wanted(activity: Activity) -> bool:
    return (
        activity.kind in TRADE_KINDS
        and activity.deleted_at is None
        and activity.status == ActivityStatus.done.value
        and any(item.product_id for item in activity.items)
    )


def _lines(activity: Activity) -> list[dict]:
    lines = []
    for item in activity.items:
        if item.product_id is None:
            continue
        price = decrypt_number(item.unit_price_encrypted) if item.unit_price_encrypted else None
        lines.append({
            "product_id": item.product_id,
            "quantity": Decimal(str(decrypt_number(item.quantity_encrypted))).quantize(_QUANTITY, rounding=ROUND_HALF_UP),
            "unit": item.unit or None,
            "unit_price": Decimal(str(price)).quantize(_MONEY, rounding=ROUND_HALF_UP) if price is not None else None,
        })
    return lines


def _signature(activity: Activity) -> tuple:
    lines = tuple((row["product_id"], row["quantity"], row["unit"] or "", row["unit_price"]) for row in _lines(activity))
    party = activity.supplier_id if activity.kind == ActivityKind.purchase.value else activity.customer_id
    return (_doc_type(activity), activity.done_on, party, activity.cycle_id, lines)


def _document_signature(db: Session, document: StockDocument) -> tuple:
    rows = db.scalars(select(StockDocumentLine).where(
        StockDocumentLine.document_id == document.id
    ).order_by(StockDocumentLine.line_no)).all()
    lines = []
    for row in rows:
        price = None
        if row.unit_price_encrypted is not None:
            decrypted = safe_decrypt_number(row.unit_price_encrypted, table="stock_document_lines", row_id=row.id, field="unit_price")
            price = None if decrypted.decrypt_failed else Decimal(str(decrypted.value)).quantize(_MONEY)
        lines.append((row.product_id, Decimal(str(row.quantity)).quantize(_QUANTITY), row.unit, price))
    party = document.supplier_id if document.doc_type == "inbound" else document.customer_id
    return (document.doc_type, document.doc_date, party, document.crop_cycle_id, tuple(lines))


def _void(db: Session, document: StockDocument, reason: str) -> None:
    if document.status == "void":
        return
    void_stock_document(db, document, reason)
    void_auto_finance_for_document(db, document, reason)


def _issue(db: Session, activity: Activity, user_id: int | None) -> tuple[StockDocument, list[str]]:
    lines = [StockDocumentLineCreate(**row) for row in _lines(activity)]
    common = {
        "doc_date": activity.done_on,
        "crop_cycle_id": activity.cycle_id,
        "reference_no": f"กิจกรรม #{activity.id}",
        "lines": lines,
    }
    if activity.kind == ActivityKind.purchase.value:
        payload = InboundDocumentCreate(supplier_id=activity.supplier_id, **common)
    else:
        payload = OutboundDocumentCreate(customer_id=activity.customer_id, purpose="sale", **common)
    try:
        document, warnings = create_stock_document(db, _doc_type(activity), payload, user_id)
    except ValueError as exc:
        raise TradeError(str(exc)) from exc
    create_auto_finance_for_document(db, document, user_id)
    return document, warnings


def sync_activity_trade(db: Session, activity: Activity, user_id: int | None = None) -> list[str]:
    """Keep the trade document of a purchase or sale in line with the activity; return warnings."""
    current = db.get(StockDocument, activity.stock_document_id) if activity.stock_document_id else None
    if not _wanted(activity):
        if current is not None:
            _void(db, current, "Activity is no longer done" if activity.deleted_at is None else "Activity removed")
            _replan(db)
        return []
    wanted = _signature(activity)
    if current is not None and _document_signature(db, current) == wanted:
        # Unchanged; a void made on the warehouse page stands.
        return []
    if current is not None:
        _void(db, current, "Activity changed")
    document, warnings = _issue(db, activity, user_id)
    activity.stock_document_id = document.id
    _replan(db)
    return warnings


def _replan(db: Session) -> None:
    from .sales_orders import replan_open_orders

    replan_open_orders(db)

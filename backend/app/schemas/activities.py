"""Activities: farm work, planned or done."""
from datetime import date, datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, Field, model_validator

from .common import DecryptionStatusResponse

ActivityStatusValue = Literal["pending", "in_progress", "done"]
EditableKind = Literal["fertilize", "spray", "cleanup", "general", "water", "purchase", "sale", "waste"]
WasteReason = Literal["expired", "spoiled", "damaged", "pest", "other"]


class ActivityItemInput(BaseModel):
    item_name: str = Field(min_length=1, max_length=140)
    quantity: Decimal = Field(gt=0)
    unit: str = Field(default="", max_length=80)
    product_id: int | None = Field(default=None, gt=0)
    # Purchases and sales: price per entered unit.
    unit_price: Decimal | None = Field(default=None, ge=0, le=Decimal("99999999.99"))


class ActivityShareInput(BaseModel):
    crop_cycle_id: int = Field(gt=0)
    share: float = Field(gt=0, le=1)


class ActivityCreate(BaseModel):
    kind: EditableKind = "general"
    title: str | None = Field(default=None, max_length=200)
    # "done" records work already finished; "pending" plans it and turns the reminder on.
    status: ActivityStatusValue = "done"
    planned_date: date | None = None
    done_on: date | None = None
    cycle_ids: list[int] = Field(default_factory=list)
    table_ids: list[int] = Field(default_factory=list)
    shares: list[ActivityShareInput] = Field(default_factory=list)
    items: list[ActivityItemInput] = Field(default_factory=list)
    note: str | None = Field(default=None, max_length=500)
    remind: bool | None = None
    labor_cost: Decimal | None = Field(default=None, ge=0)
    worker_count: int | None = Field(default=None, ge=0)
    extra_cost: Decimal | None = Field(default=None, ge=0)
    supplier_id: int | None = Field(default=None, gt=0)
    customer_id: int | None = Field(default=None, gt=0)
    waste_reason: WasteReason | None = None

    @model_validator(mode="after")
    def needs_a_date(self):
        if self.planned_date is None and self.done_on is None and self.status != "done":
            raise ValueError("A planned activity needs a planned date")
        return self


class ActivityUpdate(BaseModel):
    title: str | None = Field(default=None, max_length=200)
    planned_date: date | None = None
    done_on: date | None = None
    cycle_ids: list[int] | None = None
    table_ids: list[int] | None = None
    shares: list[ActivityShareInput] | None = None
    items: list[ActivityItemInput] | None = None
    note: str | None = Field(default=None, max_length=500)
    remind: bool | None = None
    labor_cost: Decimal | None = Field(default=None, ge=0)
    worker_count: int | None = Field(default=None, ge=0)
    extra_cost: Decimal | None = Field(default=None, ge=0)
    supplier_id: int | None = Field(default=None, gt=0)
    customer_id: int | None = Field(default=None, gt=0)
    waste_reason: WasteReason | None = None
    # Why it was changed after the fact; kept with the change notes.
    reason: str | None = Field(default=None, max_length=300)


class ActivityStatusChange(BaseModel):
    status: ActivityStatusValue
    on_date: date | None = None
    reason: str | None = Field(default=None, max_length=300)
    # Actual figures confirmed when planned work is marked done; anything left out keeps the plan.
    items: list[ActivityItemInput] | None = None
    labor_cost: Decimal | None = Field(default=None, ge=0)
    worker_count: int | None = Field(default=None, ge=0)
    extra_cost: Decimal | None = Field(default=None, ge=0)


class ActivityTargetResponse(BaseModel):
    crop_cycle_id: int | None = None
    table_id: int | None = None
    table_number: int | None = None
    cycle_code: str | None = None
    crop_name: str | None = None
    share: float | None = None
    share_is_manual: bool = False


class ActivityItemResponse(DecryptionStatusResponse):
    id: int
    item_name: str
    quantity: Decimal | str | None
    unit: str
    product_id: int | None = None
    unit_price: Decimal | str | None = None


class ActivityStockDocument(BaseModel):
    id: int
    doc_no: str
    status: str


class ActivityResponse(DecryptionStatusResponse):
    id: int
    kind: str
    title: str
    status: str
    source: str
    planned_date: date
    started_on: date | None = None
    done_on: date | None = None
    remind: bool
    note: str | None = None
    labor_cost: Decimal | str | None = None
    worker_count: int | None = None
    extra_cost: Decimal | str | None = None
    targets: list[ActivityTargetResponse]
    items: list[ActivityItemResponse]
    order_line_id: int | None = None
    planting_ready: bool = False
    stock_alert_product_id: int | None = None
    supplier_id: int | None = None
    customer_id: int | None = None
    waste_reason: str | None = None
    stock_document: ActivityStockDocument | None = None
    warnings: list[str] = Field(default_factory=list)
    is_masked: bool
    created_at: datetime


class ChangeNoteResponse(DecryptionStatusResponse):
    id: int
    field: str
    old_value: str | None = None
    new_value: str | None = None
    reason: str | None = None
    auto_note: str | None = None
    user_id: int | None = None
    created_at: datetime
    is_masked: bool


class ActivityPreviewRequest(BaseModel):
    """The parts of an activity form that decide what happens when it is done."""
    kind: EditableKind = "general"
    planned_date: date | None = None
    cycle_ids: list[int] = Field(default_factory=list)
    table_ids: list[int] = Field(default_factory=list)
    shares: list[ActivityShareInput] = Field(default_factory=list)
    items: list[ActivityItemInput] = Field(default_factory=list)
    labor_cost: Decimal | None = Field(default=None, ge=0)
    worker_count: int | None = Field(default=None, ge=0)
    extra_cost: Decimal | None = Field(default=None, ge=0)


class ActivityLinkTarget(BaseModel):
    crop_cycle_id: int | None = None
    table_id: int | None = None
    table_number: int | None = None
    cycle_code: str | None = None
    crop_name: str | None = None
    share: float | None = None


class ActivityPreviewStock(BaseModel):
    product_id: int
    name: str
    quantity: float
    unit: str
    entered_unit: str
    on_hand: float
    after: float
    short: bool
    direction: Literal["in", "out"] = "out"


class ActivityPreviewExpense(BaseModel):
    crop_cycle_id: int | None = None
    label: str
    share: float | None = None
    amount: Decimal


class ActivityPreviewResponse(BaseModel):
    targets: list[ActivityLinkTarget]
    stock: list[ActivityPreviewStock]
    not_linked: list[str]
    unit_mismatch: list[str]
    expenses: list[ActivityPreviewExpense]
    expense_total: Decimal | None = None
    income: list[ActivityPreviewExpense] = Field(default_factory=list)
    income_total: Decimal | None = None


class ActivityLinkItem(BaseModel):
    name: str
    quantity: Decimal | str | None = None
    unit: str
    product_id: int | None = None
    movement_id: int | None = None
    # "deducted", "in_document" (moved by the purchase/sale document), "on_done" (when marked done) or "not_linked"
    stock: str


class ActivityLinkExpense(BaseModel):
    finance_entry_id: int
    crop_cycle_id: int | None = None
    amount: Decimal | str | None = None
    label: str


class ActivityLinksResponse(BaseModel):
    activity_id: int
    done: bool
    targets: list[ActivityLinkTarget]
    items: list[ActivityLinkItem]
    expenses: list[ActivityLinkExpense]
    cost: str  # "posted", "on_done" or "none"
    stock_document: ActivityStockDocument | None = None
    is_masked: bool

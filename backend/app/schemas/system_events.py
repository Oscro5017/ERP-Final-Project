from datetime import datetime

from pydantic import BaseModel


class SystemChange(BaseModel):
    table: str
    table_label: str
    id: int | None = None
    action: str
    status_from: str | None = None
    status_to: str | None = None
    fields: list[str] = []
    field_labels: list[str] = []
    link: str | None = None


class SystemUndo(BaseModel):
    """What taking back the system's extras would do: none (nothing to undo), available, partial, blocked or done."""
    status: str
    items: list[str] = []
    kept: list[str] = []
    reason: str | None = None


class SystemEventResponse(BaseModel):
    id: int
    created_at: datetime
    source: str
    title: str
    action: str
    username: str | None = None
    status: str
    error: str | None = None
    summary: list[str]
    change_count: int
    changes: list[SystemChange] | None = None
    # The page to open for this event: the first change that has one.
    link: str | None = None
    # Only on a single event, not in the list.
    undo: SystemUndo | None = None

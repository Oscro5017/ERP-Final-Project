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

"""The in-app system log: what the system changed after each request and scheduled job."""
from datetime import UTC

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import SystemEvent, User
from ..schemas.system_events import SystemChange, SystemEventResponse
from ..security import get_current_user
from ..services.system_log import TABLES, describe_action, status_label

router = APIRouter(prefix="/system-events", tags=["system log"])


def _present(row: SystemEvent, names: dict[int, str], with_changes: bool) -> SystemEventResponse:
    created_at = row.created_at if row.created_at.tzinfo else row.created_at.replace(tzinfo=UTC)
    changes = None
    if with_changes:
        changes = [
            SystemChange(
                table=change["table"], table_label=TABLES.get(change["table"], change["table"]), id=change.get("id"),
                action=change["action"], fields=change.get("fields", []),
                status_from=status_label(change["table"], change.get("from")) if change["action"] == "status" else None,
                status_to=status_label(change["table"], change.get("to")) if change["action"] == "status" else None,
            )
            for change in row.changes or []
        ]
    return SystemEventResponse(
        id=row.id, created_at=created_at, source=row.source, title=describe_action(row.source, row.action),
        action=row.action, username=names.get(row.user_id), status=row.status, error=row.error,
        summary=row.summary or [], change_count=len(row.changes or []), changes=changes,
    )


def _names(db: Session, rows: list[SystemEvent]) -> dict[int, str]:
    ids = {row.user_id for row in rows if row.user_id is not None}
    if not ids:
        return {}
    return dict(db.execute(select(User.id, User.username).where(User.id.in_(ids))).all())


@router.get("", response_model=list[SystemEventResponse])
def list_events(
    source: str | None = Query(None, pattern="^(request|job)$"),
    before_id: int | None = Query(None, ge=1),
    after_id: int | None = Query(None, ge=0),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    """Newest first. ``before_id`` pages back; ``after_id`` asks for what happened since."""
    statement = select(SystemEvent)
    if source:
        statement = statement.where(SystemEvent.source == source)
    if before_id is not None:
        statement = statement.where(SystemEvent.id < before_id)
    if after_id is not None:
        statement = statement.where(SystemEvent.id > after_id)
    rows = db.scalars(statement.order_by(SystemEvent.id.desc()).limit(limit)).all()
    names = _names(db, rows)
    return [_present(row, names, with_changes=False) for row in rows]


@router.get("/{event_id}", response_model=SystemEventResponse)
def get_event(event_id: int, db: Session = Depends(get_db), _user: User = Depends(get_current_user)):
    row = db.get(SystemEvent, event_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Event not found")
    return _present(row, _names(db, [row]), with_changes=True)

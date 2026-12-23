"""The in-app system log: what the system changed after each request and scheduled job."""
from datetime import UTC

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import String, cast, or_, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Role, SystemEvent, User
from ..schemas.system_events import SystemChange, SystemEventResponse, SystemUndo
from ..security import get_current_user
from ..services.event_undo import UndoBlocked, apply_undo, plan_undo
from ..services.system_log import TABLES, describe_action, field_label, link_for, status_label

router = APIRouter(prefix="/system-events", tags=["system log"])


def _main_link(db: Session, changes: list[dict]) -> str | None:
    # Reminders are a side note; prefer the row the event was really about.
    for change in sorted(changes, key=lambda change: change["table"] == "notifications"):
        link = link_for(db, change)
        if link:
            return link
    return None


def _present(db: Session, row: SystemEvent, names: dict[int, str], with_changes: bool) -> SystemEventResponse:
    created_at = row.created_at if row.created_at.tzinfo else row.created_at.replace(tzinfo=UTC)
    stored = row.changes or []
    changes = None
    if with_changes:
        changes = [
            SystemChange(
                table=change["table"], table_label=TABLES.get(change["table"], change["table"]), id=change.get("id"),
                action=change["action"], fields=change.get("fields", []),
                field_labels=[field_label(name) for name in change.get("fields", [])],
                status_from=status_label(change["table"], change.get("from")) if change["action"] == "status" else None,
                status_to=status_label(change["table"], change.get("to")) if change["action"] == "status" else None,
                link=link_for(db, change),
            )
            for change in stored
        ]
    return SystemEventResponse(
        id=row.id, created_at=created_at, source=row.source, title=describe_action(row.source, row.action),
        action=row.action, username=names.get(row.user_id), status=row.status, error=row.error,
        summary=row.summary or [], change_count=len(stored), changes=changes,
        link=_main_link(db, stored),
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
    entity: str | None = Query(None, pattern=r"^[a-z_]+-[0-9]+$", description="Only events that touched this row, e.g. activities-12"),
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
    if entity:
        # changes is stored as JSON text; each change starts {"table": ..., "id": ...}.
        table, row_id = entity.rsplit("-", 1)
        text = cast(SystemEvent.changes, String)
        prefix = f'%"table": "{table}", "id": {int(row_id)}'
        statement = statement.where(or_(text.like(prefix + ",%"), text.like(prefix + "}%")))
    rows = db.scalars(statement.order_by(SystemEvent.id.desc()).limit(limit)).all()
    names = _names(db, rows)
    return [_present(db, row, names, with_changes=False) for row in rows]


@router.get("/{event_id}", response_model=SystemEventResponse)
def get_event(event_id: int, db: Session = Depends(get_db), _user: User = Depends(get_current_user)):
    row = db.get(SystemEvent, event_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Event not found")
    return _with_undo(db, row)


def _with_undo(db: Session, row: SystemEvent) -> SystemEventResponse:
    response = _present(db, row, _names(db, [row]), with_changes=True)
    plan = plan_undo(db, row)
    response.undo = SystemUndo(status=plan.status, items=plan.items, kept=plan.kept, reason=plan.reason)
    return response


@router.post("/{event_id}/undo", response_model=SystemEventResponse)
def undo_event(event_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    """Take back the extras the system added in this event (see services/event_undo.py)."""
    row = db.get(SystemEvent, event_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Event not found")
    if user.role != Role.owner and row.user_id != user.id:
        raise HTTPException(status_code=403, detail="Only the owner or the person who did it can undo this")
    try:
        apply_undo(db, row)
    except UndoBlocked as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    db.commit()
    return _with_undo(db, row)

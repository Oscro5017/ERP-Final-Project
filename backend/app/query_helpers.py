import threading
from functools import wraps

from sqlalchemy import Select, select
from sqlalchemy.orm import Session

# Building a long list keeps one CPU core busy. Run side by side, every open page finishes as late as the
# last one; taking turns, each page is ready sooner and the total work stays the same.
heavy_list_turn = threading.Lock()


def one_at_a_time(endpoint):
    """Let only one of the long list endpoints build its answer at a time.

    The turn is taken inside the endpoint, after the login check has opened the request's database
    connection, so a waiting request never holds something the running one still needs.
    """
    @wraps(endpoint)
    def take_turn(*args, **kwargs):
        with heavy_list_turn:
            return endpoint(*args, **kwargs)
    return take_turn


def active_rows(statement: Select, model) -> Select:
    return statement.where(model.deleted_at.is_(None))


def get_active(db: Session, model, row_id: int):
    statement = active_rows(select(model).where(model.id == row_id), model)
    return db.scalar(statement)
"""Accounts for the few people who use the farm ERP: one per person, managed on the Pi.

There is no sign-up page and no e-mail reset. Accounts are added, disabled and reset with
``scripts.users`` by someone who can reach the Pi (SSH or its own keyboard and screen), and
each person changes their own password in the app. Nothing here is tied to a device: a new
phone or computer only needs the username and password.
"""

from __future__ import annotations

import re
from datetime import UTC, datetime

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..models import Role, User
from ..security import hash_password

MIN_PASSWORD_LENGTH = 10
MAX_PASSWORD_LENGTH = 200
_USERNAME = re.compile(r"^[a-z0-9][a-z0-9._-]{2,39}$")
_KNOWN_WEAK = {"owner123", "developer123", "password", "password123", "1234567890", "qwertyuiop"}


class AccountError(ValueError):
    """A request that breaks an account rule; the message is safe to show to the user.

    ``thai`` is the wording shown in the app; the English message is for the command line.
    """

    def __init__(self, message: str, thai: str | None = None):
        super().__init__(message)
        self.thai = thai or message


def validate_username(username: str) -> str:
    username = username.strip().lower()
    if not _USERNAME.match(username):
        raise AccountError("Username must be 3-40 characters: a-z, 0-9, dot, dash or underscore, starting with a letter or digit.")
    return username


def validate_new_password(password: str, username: str) -> None:
    if len(password) < MIN_PASSWORD_LENGTH:
        raise AccountError(
            f"Password must be at least {MIN_PASSWORD_LENGTH} characters.",
            f"รหัสผ่านต้องยาวอย่างน้อย {MIN_PASSWORD_LENGTH} ตัวอักษร",
        )
    if len(password) > MAX_PASSWORD_LENGTH:
        raise AccountError(
            f"Password must be at most {MAX_PASSWORD_LENGTH} characters.",
            f"รหัสผ่านยาวได้ไม่เกิน {MAX_PASSWORD_LENGTH} ตัวอักษร",
        )
    lowered = password.casefold()
    if lowered in _KNOWN_WEAK or username.casefold() in lowered:
        raise AccountError(
            "Password is too easy to guess; do not use the username or a common password.",
            "รหัสผ่านเดาง่ายเกินไป ห้ามมีชื่อผู้ใช้อยู่ในรหัส และห้ามใช้รหัสที่คนใช้กันทั่วไป",
        )


def revoke_sessions(user: User) -> None:
    """Every token issued to this user so far stops working."""
    user.token_version = (user.token_version or 0) + 1


def set_password(user: User, password: str) -> None:
    validate_new_password(password, user.username)
    user.password_hash = hash_password(password)
    user.password_changed_at = datetime.now(UTC)
    revoke_sessions(user)


def find_user(db: Session, username: str) -> User:
    user = db.scalar(select(User).where(User.username == username.strip().lower()))
    if user is None:
        raise AccountError(f"No account named {username!r}.")
    return user


def active_owner_count(db: Session) -> int:
    return db.scalar(select(func.count()).select_from(User).where(User.role == Role.owner, User.is_active.is_(True))) or 0


def create_account(db: Session, username: str, role: Role, password: str) -> User:
    username = validate_username(username)
    if db.scalar(select(User.id).where(User.username == username)):
        raise AccountError(f"An account named {username!r} already exists.")
    user = User(username=username, role=role, is_active=True, token_version=0)
    set_password(user, password)
    user.token_version = 0
    db.add(user)
    return user


def set_active(db: Session, user: User, active: bool) -> None:
    if not active and user.role == Role.owner and user.is_active and active_owner_count(db) <= 1:
        raise AccountError("This is the last active owner account; add or enable another owner first.")
    if user.is_active and not active:
        revoke_sessions(user)
    user.is_active = active


def set_role(db: Session, user: User, role: Role) -> None:
    if user.role == Role.owner and role != Role.owner and user.is_active and active_owner_count(db) <= 1:
        raise AccountError("This is the last active owner account; add or enable another owner first.")
    if user.role != role:
        user.role = role
        # The role travels in the token, so old tokens must not keep the old role.
        revoke_sessions(user)

"""Manage login accounts on the Pi: list, add, reset a password, disable, enable, change role, log out.

Run from backend/; settings come from the .env at the repository root.

    ../.venv/bin/python -m scripts.users list
    ../.venv/bin/python -m scripts.users add somchai --role developer
    ../.venv/bin/python -m scripts.users reset-password owner
    ../.venv/bin/python -m scripts.users disable developer
    ../.venv/bin/python -m scripts.users enable developer
    ../.venv/bin/python -m scripts.users set-role somchai owner
    ../.venv/bin/python -m scripts.users logout somchai

Passwords are typed at a hidden prompt (twice) and never taken from the command line, where
they would land in the shell history. --generate prints a random one instead, once.
The service can keep running: changes apply to the next request.
Anyone who can run this can take over any account, which is why it needs the Pi itself.
"""

from __future__ import annotations

import argparse
import getpass
import secrets
import sys
from typing import Callable, TextIO

from sqlalchemy import create_engine, event, select
from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.migrations import migrate_user_accounts
from app.models import Role, User
from app.services.accounts import (
    AccountError,
    create_account,
    find_user,
    revoke_sessions,
    set_active,
    set_password,
    set_role,
)

PasswordReader = Callable[[str], str]


def _engine(settings: Settings):
    connect_args = {"check_same_thread": False, "timeout": 30} if settings.database_url.startswith("sqlite") else {}
    engine = create_engine(settings.database_url, connect_args=connect_args)
    if settings.database_url.startswith("sqlite"):
        @event.listens_for(engine, "connect")
        def _pragmas(connection, _record):
            cursor = connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.execute("PRAGMA busy_timeout=30000")
            cursor.close()
    return engine


def _new_password(args, read_password: PasswordReader, output: TextIO) -> str:
    if args.generate:
        password = secrets.token_urlsafe(12)
        output.write(f"New password (shown once, hand it over in person): {password}\n")
        return password
    first = read_password("New password: ")
    second = read_password("Repeat it: ")
    if first != second:
        raise AccountError("The two passwords differ; nothing was changed.")
    return first


def _list(db: Session, output: TextIO) -> None:
    users = db.scalars(select(User).order_by(User.role, User.username)).all()
    output.write(f"{'username':<20} {'role':<10} {'state':<9} password changed\n")
    for user in users:
        state = "active" if user.is_active else "DISABLED"
        changed = user.password_changed_at.strftime("%Y-%m-%d %H:%M") if user.password_changed_at else "never (initial password)"
        output.write(f"{user.username:<20} {user.role.value:<10} {state:<9} {changed}\n")


def run(argv: list[str], settings: Settings, output: TextIO, read_password: PasswordReader = getpass.getpass) -> int:
    parser = argparse.ArgumentParser(prog="python -m scripts.users", description=__doc__.splitlines()[0])
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("list", help="show every account")
    add = sub.add_parser("add", help="add an account")
    add.add_argument("username")
    add.add_argument("--role", choices=[role.value for role in Role], required=True)
    add.add_argument("--generate", action="store_true", help="print a random password instead of asking")
    reset = sub.add_parser("reset-password", help="set a new password; logs the account out everywhere")
    reset.add_argument("username")
    reset.add_argument("--generate", action="store_true", help="print a random password instead of asking")
    for name, help_text in (
        ("disable", "block logins and end every session"),
        ("enable", "allow logins again"),
        ("logout", "end every session of the account (lost phone or computer)"),
    ):
        sub.add_parser(name, help=help_text).add_argument("username")
    role = sub.add_parser("set-role", help="change an account's role; logs it out everywhere")
    role.add_argument("username")
    role.add_argument("role", choices=[item.value for item in Role])
    args = parser.parse_args(argv)

    engine = _engine(settings)
    try:
        migrate_user_accounts(engine)
        with Session(engine) as db:
            try:
                if args.command == "list":
                    _list(db, output)
                    return 0
                if args.command == "add":
                    user = create_account(db, args.username, Role(args.role), _new_password(args, read_password, output))
                    message = f"Added {user.username} ({user.role.value})."
                else:
                    user = find_user(db, args.username)
                    if args.command == "reset-password":
                        set_password(user, _new_password(args, read_password, output))
                        message = f"Password of {user.username} changed; its sessions were ended."
                    elif args.command == "disable":
                        set_active(db, user, False)
                        message = f"{user.username} is disabled and logged out."
                    elif args.command == "enable":
                        set_active(db, user, True)
                        message = f"{user.username} can log in again."
                    elif args.command == "logout":
                        revoke_sessions(user)
                        message = f"Every session of {user.username} was ended."
                    else:
                        set_role(db, user, Role(args.role))
                        message = f"{user.username} is now {user.role.value}; its sessions were ended."
                db.commit()
            except AccountError as exc:
                db.rollback()
                output.write(f"ERROR: {exc}\n")
                return 1
    finally:
        engine.dispose()
    output.write(message + "\n")
    return 0


def main() -> int:
    return run(sys.argv[1:], get_settings(), sys.stdout)


if __name__ == "__main__":
    raise SystemExit(main())

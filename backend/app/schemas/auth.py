"""Login."""
from datetime import datetime

from pydantic import BaseModel

from ..models import Role


class LoginRequest(BaseModel):
    username: str
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    role: Role


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str


class AccountResponse(BaseModel):
    username: str
    role: Role
    password_changed_at: datetime | None = None

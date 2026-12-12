from typing import Annotated, Literal
from uuid import UUID

from pydantic import Field, StringConstraints

from app.core.auth import Role
from app.core.schemas import CleanText, Email, RequestModel, ResponseModel, UtcDatetime

NewPassword = Annotated[str, StringConstraints(min_length=12, max_length=128)]


class DepartmentRef(ResponseModel):
    id: UUID
    code: str
    name: str


class PersonRef(ResponseModel):
    id: UUID
    full_name: str


class UserProfile(ResponseModel):
    id: UUID
    email: str
    full_name: str
    role: Role
    idle_timeout_seconds: int
    phone_number: str | None
    personal_email: str | None
    department: DepartmentRef | None
    primary_psychologist: PersonRef | None
    backup_psychologist: PersonRef | None


class LoginRequest(RequestModel):
    email: Email
    password: Annotated[str, StringConstraints(min_length=1, max_length=128)]
    portal_role: Role


class ActivateRequest(RequestModel):
    email: Email
    invite_code: Annotated[CleanText, Field(min_length=1, max_length=40)]
    password: NewPassword
    consent_accepted: Literal[True]
    consent_version: Annotated[CleanText, Field(min_length=1, max_length=32)]


class ForgotPasswordRequest(RequestModel):
    email: Email


class ResetPasswordRequest(RequestModel):
    token: Annotated[str, StringConstraints(min_length=1, max_length=200)]
    new_password: NewPassword


class ChangePasswordRequest(RequestModel):
    current_password: Annotated[str, StringConstraints(min_length=1, max_length=128)]
    new_password: NewPassword


class Invitation(ResponseModel):
    id: UUID
    user_id: UUID
    expires_at: UtcDatetime

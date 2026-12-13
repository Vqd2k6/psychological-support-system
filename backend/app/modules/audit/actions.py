"""Danh mục sự kiện kiểm toán và các khóa metadata được phép của từng sự kiện."""

from enum import Enum, StrEnum
from typing import Self


class AuditCategory(StrEnum):
    SECURITY = "SECURITY"
    ADMINISTRATION = "ADMINISTRATION"
    CLINICAL = "CLINICAL"


_SECURITY = AuditCategory.SECURITY
_ADMIN = AuditCategory.ADMINISTRATION
_CLINICAL = AuditCategory.CLINICAL


class AuditAction(Enum):
    """Nhóm + khóa metadata. Không có khóa nào chứa email, họ tên, mã mời hay nội dung tâm lý."""

    CONSENT_ACCEPTED = (_SECURITY, {"consentVersion"})
    ACCOUNT_ACTIVATED = (_SECURITY, set[str]())
    # Chỉ ghi với tài khoản không phải nhân viên: giờ đăng nhập của nhân viên cho thấy ai đang
    # dùng công cụ hỗ trợ tâm lý.
    STAFF_LOGIN = (_SECURITY, {"role"})
    LOGIN_LOCKED = (_SECURITY, {"targetUserId"})
    LOGIN_UNLOCKED = (_SECURITY, {"targetUserId"})
    PASSWORD_CHANGED = (_SECURITY, set[str]())
    PASSWORD_RESET = (_SECURITY, set[str]())
    INVITATION_ISSUED = (_SECURITY, {"targetUserId"})

    USER_CREATED = (_ADMIN, {"targetUserId", "role", "importId"})
    USER_UPDATED = (_ADMIN, {"targetUserId", "fields"})
    USER_DEACTIVATED = (_ADMIN, {"targetUserId", "role"})
    USER_REACTIVATED = (_ADMIN, {"targetUserId", "role"})
    MANAGER_SCOPES_REPLACED = (_ADMIN, {"targetUserId", "scopes"})
    USER_IMPORT_COMMITTED = (_ADMIN, {"importId", "count"})
    HANDOVER_COMPLETED = (
        _ADMIN,
        {
            "fromPsychologistId",
            "toPsychologistId",
            "fallbackPsychologistId",
            "assignment",
            "employeeCount",
        },
    )
    DEPARTMENT_CREATED = (_ADMIN, {"departmentId", "code"})
    DEPARTMENT_UPDATED = (_ADMIN, {"departmentId", "fields"})
    DEPARTMENT_GROUP_CREATED = (_ADMIN, {"groupId", "code"})
    DEPARTMENT_GROUP_UPDATED = (_ADMIN, {"groupId", "fields"})
    SYSTEM_CONFIG_CHANGED = (_ADMIN, {"key", "oldValue", "newValue"})
    SOS_HOTLINE_CREATED = (_ADMIN, {"hotlineId"})
    SOS_HOTLINE_UPDATED = (_ADMIN, {"hotlineId", "fields"})
    BANNED_KEYWORD_CREATED = (_ADMIN, {"keywordId", "groupNumber"})
    BANNED_KEYWORD_UPDATED = (_ADMIN, {"keywordId", "groupNumber", "fields"})
    QUICK_PROMPT_CREATED = (_ADMIN, {"promptId"})
    QUICK_PROMPT_UPDATED = (_ADMIN, {"promptId", "fields"})

    CASE_FROZEN = (_CLINICAL, {"purgeScheduledAt"})
    CASE_HANDED_OVER = (_CLINICAL, {"fromPsychologistId", "toPsychologistId"})
    # Ca SOS đã chốt gửi cho Tâm lý viên. Ca `LOW_RISK` không ghi gì (D43).
    SOS_ESCALATED = (_CLINICAL, {"aiRiskLevel"})
    SOS_ESCALATED_TO_BACKUP = (_CLINICAL, set[str]())
    SOS_ADMIN_NOTIFIED = (_CLINICAL, set[str]())
    SOS_ACCEPTED = (_CLINICAL, set[str]())
    SOS_ACKNOWLEDGED = (_CLINICAL, {"outcome"})
    SOS_REROUTED = (_CLINICAL, {"level"})
    CHAT_SUBMITTED = (_CLINICAL, set[str]())
    CHAT_RETRACTED = (_CLINICAL, set[str]())
    ASSESSMENT_SUBMITTED = (_CLINICAL, set[str]())

    category: AuditCategory
    allowed_keys: frozenset[str]

    def __new__(cls, category: AuditCategory, allowed_keys: set[str]) -> Self:
        action = object.__new__(cls)
        # Mỗi sự kiện cần một giá trị riêng: hai thành viên có giá trị bằng nhau sẽ bị Enum gộp làm
        # một, và nhật ký sẽ ghi sai tên sự kiện.
        action._value_ = len(cls.__members__)
        action.category = category
        action.allowed_keys = frozenset(allowed_keys)
        return action

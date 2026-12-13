"""Mã chuẩn hóa của Phiếu đánh giá. Dashboard chỉ đếm theo các mã này, không có chữ tự do."""

from enum import StrEnum


class SeverityLevel(StrEnum):
    L1_STABLE = "L1_STABLE"
    L2_MILD = "L2_MILD"
    L3_MODERATE = "L3_MODERATE"
    L4_HIGH = "L4_HIGH"
    L5_CRITICAL = "L5_CRITICAL"


class ProgressStatus(StrEnum):
    NEW = "NEW"
    IN_PROGRESS = "IN_PROGRESS"
    IMPROVING = "IMPROVING"
    STABILIZED = "STABILIZED"
    NEEDS_FOLLOWUP = "NEEDS_FOLLOWUP"


class IssueCategory(StrEnum):
    WORKLOAD = "WORKLOAD"
    MOTIVATION = "MOTIVATION"
    ROLE_AUTONOMY = "ROLE_AUTONOMY"
    RECOGNITION_FAIRNESS = "RECOGNITION_FAIRNESS"
    RELATIONSHIP_ENV = "RELATIONSHIP_ENV"
    FATIGUE_HEALTH = "FATIGUE_HEALTH"
    PERSONAL_EXTERNAL = "PERSONAL_EXTERNAL"
    SAFETY_RISK = "SAFETY_RISK"
    STABLE_OTHER = "STABLE_OTHER"

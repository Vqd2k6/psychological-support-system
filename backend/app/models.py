"""Nạp mọi bảng vào metadata để khóa ngoại giữa các module được nối đúng."""

from app.core import models as core_models
from app.core.db import Base
from app.modules.analytics import models as analytics_models
from app.modules.assessment import models as assessment_models
from app.modules.audit import models as audit_models
from app.modules.care import models as care_models
from app.modules.cases import models as cases_models
from app.modules.chat import models as chat_models
from app.modules.configuration import models as configuration_models
from app.modules.games import models as games_models
from app.modules.identity import models as identity_models
from app.modules.notifications import models as notifications_models
from app.modules.organization import models as organization_models
from app.modules.safety import models as safety_models
from app.modules.workforce import models as workforce_models

metadata = Base.metadata

__all__ = [
    "analytics_models",
    "assessment_models",
    "audit_models",
    "care_models",
    "cases_models",
    "chat_models",
    "configuration_models",
    "core_models",
    "games_models",
    "identity_models",
    "metadata",
    "notifications_models",
    "organization_models",
    "safety_models",
    "workforce_models",
]

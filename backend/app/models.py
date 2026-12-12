"""Nạp mọi bảng vào metadata để khóa ngoại giữa các module được nối đúng."""

from app.core import models as core_models
from app.core.db import Base
from app.modules.audit import models as audit_models
from app.modules.cases import models as cases_models
from app.modules.configuration import models as configuration_models
from app.modules.identity import models as identity_models
from app.modules.notifications import models as notifications_models
from app.modules.organization import models as organization_models
from app.modules.workforce import models as workforce_models

metadata = Base.metadata

__all__ = [
    "audit_models",
    "cases_models",
    "configuration_models",
    "core_models",
    "identity_models",
    "metadata",
    "notifications_models",
    "organization_models",
    "workforce_models",
]

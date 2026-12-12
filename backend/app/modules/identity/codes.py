"""Sinh mã mời và token đặt lại mật khẩu."""

import re
import secrets

# Bỏ 0, O, 1, I, L để người đọc không nhầm khi gõ tay.
_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"
_PREFIX = "WW-"


def new_invite_code() -> str:
    return _PREFIX + "".join(secrets.choice(_ALPHABET) for _ in range(10))


def normalize_invite_code(code: str) -> str:
    compact = re.sub(r"[^A-Z0-9]", "", code.upper())
    return _PREFIX + compact.removeprefix("WW")


def new_reset_token() -> str:
    return secrets.token_urlsafe(32)

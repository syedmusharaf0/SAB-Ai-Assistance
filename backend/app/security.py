"""JWT (HS256) issue/verify + admin key check.

Uses PyJWT when installed; otherwise a correct stdlib HMAC-SHA256 JWT
implementation (same wire format). Session-owner isolation is enforced in
routes by comparing token `sub` with the stored session owner.
"""
from __future__ import annotations
import base64, hashlib, hmac, json, secrets, time
from typing import Any, Optional

try:
    import jwt as _pyjwt  # type: ignore
except Exception:
    _pyjwt = None


def _b64e(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


def _b64d(data: str) -> bytes:
    return base64.urlsafe_b64decode(data + "=" * (-len(data) % 4))


def create_token(secret: str, user_id: str, session_id: str, expiry_hours: int = 24) -> str:
    now = int(time.time())
    claims = {"sub": user_id, "session_id": session_id, "iat": now,
              "exp": now + expiry_hours * 3600, "jti": secrets.token_hex(8)}
    if _pyjwt is not None:
        return _pyjwt.encode(claims, secret, algorithm="HS256")
    header = _b64e(json.dumps({"alg": "HS256", "typ": "JWT"}).encode())
    body = _b64e(json.dumps(claims).encode())
    sig = _b64e(hmac.new(secret.encode(), f"{header}.{body}".encode(), hashlib.sha256).digest())
    return f"{header}.{body}.{sig}"


def verify_token(secret: str, token: str) -> Optional[dict[str, Any]]:
    try:
        if _pyjwt is not None:
            return _pyjwt.decode(token, secret, algorithms=["HS256"])
        header, body, sig = token.split(".")
        expected = _b64e(hmac.new(secret.encode(), f"{header}.{body}".encode(), hashlib.sha256).digest())
        if not hmac.compare_digest(expected, sig):
            return None
        claims = json.loads(_b64d(body))
        if int(claims.get("exp", 0)) < int(time.time()):
            return None
        return claims
    except Exception:
        return None


def check_admin_key(configured: str, provided: Optional[str]) -> bool:
    if not configured or not provided:
        return False
    return secrets.compare_digest(configured, provided)

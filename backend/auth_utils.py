"""
Password hashing, JWT issue/verify, and route-protection decorators.
"""
import bcrypt
import jwt as pyjwt
from datetime import datetime, timezone
from functools import wraps
from flask import request, jsonify, g

from config import Config


def hash_password(plain: str) -> str:
    return bcrypt.hashpw(plain.encode("utf-8"), bcrypt.gensalt(rounds=12)).decode("utf-8")


def verify_password(plain: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(plain.encode("utf-8"), hashed.encode("utf-8"))
    except (ValueError, TypeError):
        return False


def issue_token(user_id: str, role: str, name: str) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": user_id,
        "role": role,
        "name": name,
        "iat": now,
        "exp": now + Config.JWT_EXPIRY,
    }
    return pyjwt.encode(payload, Config.JWT_SECRET, algorithm=Config.JWT_ALGORITHM)


def decode_token(token: str):
    return pyjwt.decode(token, Config.JWT_SECRET, algorithms=[Config.JWT_ALGORITHM])


def _extract_token():
    header = request.headers.get("Authorization", "")
    if header.startswith("Bearer "):
        return header[7:].strip()
    return None


def login_required(fn):
    """Attaches the decoded token payload to flask.g.current_user."""

    @wraps(fn)
    def wrapper(*args, **kwargs):
        token = _extract_token()
        if not token:
            return jsonify({"error": "Missing or malformed Authorization header"}), 401
        try:
            payload = decode_token(token)
        except pyjwt.ExpiredSignatureError:
            return jsonify({"error": "Session expired, please log in again"}), 401
        except pyjwt.InvalidTokenError:
            return jsonify({"error": "Invalid authentication token"}), 401
        g.current_user = payload
        return fn(*args, **kwargs)

    return wrapper


def role_required(*roles):
    """Combines auth check + role check. Use in place of login_required."""

    def decorator(fn):
        @wraps(fn)
        def inner(*args, **kwargs):
            if g.current_user.get("role") not in roles:
                return jsonify({"error": "You do not have permission to perform this action"}), 403
            return fn(*args, **kwargs)

        return login_required(inner)

    return decorator

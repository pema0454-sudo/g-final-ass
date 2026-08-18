"""
Signup / login / current-user endpoints.
"""
from datetime import datetime, timezone

from bson import ObjectId
from flask import Blueprint, request, jsonify, g

from extensions import users_col
from auth_utils import hash_password, verify_password, issue_token, login_required
from validators import is_valid_email, is_valid_password, is_valid_name
from config import Config

auth_bp = Blueprint("auth", __name__)


def public_user(doc):
    return {
        "id": str(doc["_id"]),
        "name": doc["name"],
        "email": doc["email"],
        "role": doc["role"],
        "points": doc.get("points", 0),
        "ward": doc.get("ward"),
        "created_at": doc["created_at"].isoformat() if doc.get("created_at") else None,
    }


@auth_bp.route("/signup", methods=["POST"])
def signup():
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""
    ward = (data.get("ward") or "").strip() or None
    team_code = (data.get("team_code") or "").strip()

    if not is_valid_name(name):
        return jsonify({"error": "Please enter a valid name (2-80 characters)"}), 400
    if not is_valid_email(email):
        return jsonify({"error": "Please enter a valid email address"}), 400
    if not is_valid_password(password):
        return jsonify({"error": "Password must be at least 8 characters"}), 400

    role = "citizen"
    if team_code:
        if team_code != Config.TEAM_SIGNUP_CODE:
            return jsonify({"error": "Invalid waste cleaning team access code"}), 403
        role = "team"

    if users_col.find_one({"email": email}):
        return jsonify({"error": "An account with this email already exists"}), 409

    doc = {
        "name": name,
        "email": email,
        "password_hash": hash_password(password),
        "role": role,
        "points": 0,
        "ward": ward,
        "created_at": datetime.now(timezone.utc),
    }
    result = users_col.insert_one(doc)
    doc["_id"] = result.inserted_id

    token = issue_token(str(doc["_id"]), role, name)
    return jsonify({"token": token, "user": public_user(doc)}), 201


@auth_bp.route("/login", methods=["POST"])
def login():
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""

    if not email or not password:
        return jsonify({"error": "Email and password are required"}), 400

    user = users_col.find_one({"email": email})
    # Constant-shape response whether the user exists or not, to avoid
    # leaking which emails are registered.
    if not user or not verify_password(password, user["password_hash"]):
        return jsonify({"error": "Invalid email or password"}), 401

    token = issue_token(str(user["_id"]), user["role"], user["name"])
    return jsonify({"token": token, "user": public_user(user)}), 200


@auth_bp.route("/me", methods=["GET"])
@login_required
def me():
    user = users_col.find_one({"_id": ObjectId(g.current_user["sub"])})
    if not user:
        return jsonify({"error": "User not found"}), 404
    return jsonify({"user": public_user(user)}), 200

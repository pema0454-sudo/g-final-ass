"""
Waste report lifecycle: citizens create reports with a photo + GPS location,
the waste cleaning team triages/dispatches/resolves them.
"""
import os
import uuid
from datetime import datetime, timezone

import requests
from bson import ObjectId
from bson.errors import InvalidId
from flask import Blueprint, request, jsonify, g, current_app, url_for
from werkzeug.utils import secure_filename

from extensions import reports_col, users_col, notifications_col
from auth_utils import login_required, role_required
from validators import allowed_file, parse_coords
from config import Config

reports_bp = Blueprint("reports", __name__)

VALID_STATUSES = ["pending", "assigned", "in_progress", "cleaned"]
VALID_URGENCY = ["low", "medium", "high"]


def serialize_report(doc, uploads_url_root):
    return {
        "id": str(doc["_id"]),
        "reporter_id": str(doc["reporter_id"]),
        "reporter_name": doc.get("reporter_name"),
        "description": doc.get("description"),
        "photo_url": f"{uploads_url_root}{doc['photo_filename']}" if doc.get("photo_filename") else None,
        "lat": doc["lat"],
        "lng": doc["lng"],
        "ward": doc.get("ward"),
        "municipality": doc.get("municipality"),
        "urgency": doc.get("urgency", "medium"),
        "status": doc.get("status", "pending"),
        "assigned_truck_id": doc.get("assigned_truck_id"),
        "points_awarded": doc.get("points_awarded", 0),
        "created_at": doc["created_at"].isoformat() if doc.get("created_at") else None,
        "updated_at": doc["updated_at"].isoformat() if doc.get("updated_at") else None,
    }


def _notify_dispatch_team(report_doc):
    """Best-effort call to the PHP dispatch/notification gateway. Never blocks
    or fails the report-creation request if the gateway is unreachable."""
    try:
        requests.post(
            Config.PHP_NOTIFY_URL,
            json={
                "report_id": str(report_doc["_id"]),
                "lat": report_doc["lat"],
                "lng": report_doc["lng"],
                "ward": report_doc.get("ward"),
                "municipality": report_doc.get("municipality"),
                "urgency": report_doc.get("urgency", "medium"),
                "reported_at": report_doc["created_at"].isoformat(),
            },
            timeout=3,
        )
    except requests.RequestException:
        pass  # dispatch gateway is optional infrastructure; log via notifications_col instead

    notifications_col.insert_one(
        {
            "type": "new_report",
            "report_id": report_doc["_id"],
            "message": f"New waste report near {report_doc.get('municipality', 'Nepal')} "
            f"Ward {report_doc.get('ward', '?')} needs a cleaning truck.",
            "read": False,
            "created_at": datetime.now(timezone.utc),
        }
    )


@reports_bp.route("", methods=["POST"])
@login_required
def create_report():
    if g.current_user.get("role") != "citizen":
        return jsonify({"error": "Only citizen accounts can submit waste reports"}), 403

    if "photo" not in request.files:
        return jsonify({"error": "A photo of the waste is required"}), 400
    photo = request.files["photo"]
    if photo.filename == "" or not allowed_file(photo.filename):
        return jsonify({"error": "Photo must be a .jpg, .jpeg, .png or .webp file"}), 400

    try:
        lat, lng = parse_coords(request.form.get("lat"), request.form.get("lng"))
    except (TypeError, ValueError):
        return jsonify({"error": "A valid location within Nepal is required"}), 400

    description = (request.form.get("description") or "").strip()[:500]
    ward = (request.form.get("ward") or "").strip()[:50] or None
    municipality = (request.form.get("municipality") or "").strip()[:120] or None
    urgency = request.form.get("urgency", "medium")
    if urgency not in VALID_URGENCY:
        urgency = "medium"

    ext = photo.filename.rsplit(".", 1)[1].lower()
    filename = secure_filename(f"{uuid.uuid4().hex}.{ext}")
    os.makedirs(Config.UPLOAD_FOLDER, exist_ok=True)
    photo.save(os.path.join(Config.UPLOAD_FOLDER, filename))

    user = users_col.find_one({"_id": ObjectId(g.current_user["sub"])})
    now = datetime.now(timezone.utc)
    doc = {
        "reporter_id": ObjectId(g.current_user["sub"]),
        "reporter_name": user["name"] if user else g.current_user.get("name"),
        "description": description,
        "photo_filename": filename,
        "lat": lat,
        "lng": lng,
        "ward": ward,
        "municipality": municipality,
        "urgency": urgency,
        "status": "pending",
        "assigned_truck_id": None,
        "points_awarded": Config.POINTS_PER_REPORT,
        "created_at": now,
        "updated_at": now,
    }
    result = reports_col.insert_one(doc)
    doc["_id"] = result.inserted_id

    users_col.update_one({"_id": ObjectId(g.current_user["sub"])}, {"$inc": {"points": Config.POINTS_PER_REPORT}})
    _notify_dispatch_team(doc)

    uploads_url_root = url_for("serve_upload", filename="", _external=False)
    return jsonify({"report": serialize_report(doc, uploads_url_root), "points_earned": Config.POINTS_PER_REPORT}), 201


@reports_bp.route("", methods=["GET"])
@login_required
def list_reports():
    query = {}
    if request.args.get("mine") == "true":
        query["reporter_id"] = ObjectId(g.current_user["sub"])
    status = request.args.get("status")
    if status in VALID_STATUSES:
        query["status"] = status
    ward = request.args.get("ward")
    if ward:
        query["ward"] = ward

    limit = min(int(request.args.get("limit", 100)), 500)
    cursor = reports_col.find(query).sort("created_at", -1).limit(limit)
    uploads_url_root = url_for("serve_upload", filename="", _external=False)
    return jsonify({"reports": [serialize_report(d, uploads_url_root) for d in cursor]}), 200


@reports_bp.route("/<report_id>", methods=["GET"])
@login_required
def get_report(report_id):
    try:
        doc = reports_col.find_one({"_id": ObjectId(report_id)})
    except InvalidId:
        return jsonify({"error": "Invalid report id"}), 400
    if not doc:
        return jsonify({"error": "Report not found"}), 404
    uploads_url_root = url_for("serve_upload", filename="", _external=False)
    return jsonify({"report": serialize_report(doc, uploads_url_root)}), 200


@reports_bp.route("/<report_id>/status", methods=["PATCH"])
@role_required("team")
def update_status(report_id):
    try:
        oid = ObjectId(report_id)
    except InvalidId:
        return jsonify({"error": "Invalid report id"}), 400

    data = request.get_json(silent=True) or {}
    new_status = data.get("status")
    if new_status not in VALID_STATUSES:
        return jsonify({"error": f"Status must be one of {VALID_STATUSES}"}), 400

    doc = reports_col.find_one({"_id": oid})
    if not doc:
        return jsonify({"error": "Report not found"}), 404

    update = {"status": new_status, "updated_at": datetime.now(timezone.utc)}
    truck_id = data.get("truck_id")
    if truck_id:
        update["assigned_truck_id"] = str(truck_id).strip()[:50]

    bonus_awarded = 0
    if new_status == "cleaned" and doc.get("status") != "cleaned":
        bonus_awarded = Config.POINTS_BONUS_ON_CLEAN
        users_col.update_one({"_id": doc["reporter_id"]}, {"$inc": {"points": bonus_awarded}})
        update["points_awarded"] = doc.get("points_awarded", 0) + bonus_awarded

    reports_col.update_one({"_id": oid}, {"$set": update})
    doc.update(update)
    uploads_url_root = url_for("serve_upload", filename="", _external=False)
    return jsonify({"report": serialize_report(doc, uploads_url_root), "bonus_points_awarded": bonus_awarded}), 200

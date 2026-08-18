"""
Aggregated statistics for the team dashboard + public leaderboard/credit system.
"""
from flask import Blueprint, jsonify

from extensions import reports_col, users_col
from auth_utils import login_required, role_required

stats_bp = Blueprint("stats", __name__)


@stats_bp.route("/overview", methods=["GET"])
@role_required("team")
def overview():
    total = reports_col.count_documents({})
    pending = reports_col.count_documents({"status": "pending"})
    assigned = reports_col.count_documents({"status": "assigned"})
    in_progress = reports_col.count_documents({"status": "in_progress"})
    cleaned = reports_col.count_documents({"status": "cleaned"})

    by_ward = list(
        reports_col.aggregate(
            [
                {"$match": {"ward": {"$ne": None}}},
                {"$group": {"_id": "$ward", "count": {"$sum": 1}}},
                {"$sort": {"count": -1}},
                {"$limit": 15},
            ]
        )
    )
    by_urgency = list(
        reports_col.aggregate(
            [{"$group": {"_id": "$urgency", "count": {"$sum": 1}}}]
        )
    )
    by_day = list(
        reports_col.aggregate(
            [
                {
                    "$group": {
                        "_id": {"$dateToString": {"format": "%Y-%m-%d", "date": "$created_at"}},
                        "count": {"$sum": 1},
                    }
                },
                {"$sort": {"_id": 1}},
                {"$limit": 30},
            ]
        )
    )

    return jsonify(
        {
            "totals": {
                "total": total,
                "pending": pending,
                "assigned": assigned,
                "in_progress": in_progress,
                "cleaned": cleaned,
            },
            "by_ward": [{"ward": r["_id"], "count": r["count"]} for r in by_ward],
            "by_urgency": [{"urgency": r["_id"], "count": r["count"]} for r in by_urgency],
            "by_day": [{"date": r["_id"], "count": r["count"]} for r in by_day],
        }
    ), 200


@stats_bp.route("/leaderboard", methods=["GET"])
@login_required
def leaderboard():
    top_users = list(
        users_col.find({"role": "citizen"}, {"name": 1, "points": 1, "ward": 1})
        .sort("points", -1)
        .limit(20)
    )
    return jsonify(
        {
            "leaderboard": [
                {
                    "name": u["name"],
                    "points": u.get("points", 0),
                    "ward": u.get("ward"),
                    "badge": badge_for_points(u.get("points", 0)),
                }
                for u in top_users
            ]
        }
    ), 200


def badge_for_points(points: int) -> str:
    if points >= 600:
        return "Platinum Cleaner"
    if points >= 300:
        return "Gold Cleaner"
    if points >= 100:
        return "Silver Cleaner"
    return "Bronze Cleaner"

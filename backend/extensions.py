"""
Shared singletons: MongoDB connection.
Imported by app.py and every route blueprint.
"""
from pymongo import MongoClient, ASCENDING
from pymongo.errors import ConnectionFailure

from config import Config

_client = MongoClient(Config.MONGO_URI, serverSelectionTimeoutMS=5000)
db = _client.get_default_database()

users_col = db["users"]
reports_col = db["reports"]
notifications_col = db["notifications"]


def ensure_indexes():
    """Create indexes needed for uniqueness + query performance. Safe to call on every boot."""
    users_col.create_index([("email", ASCENDING)], unique=True)
    reports_col.create_index([("reporter_id", ASCENDING)])
    reports_col.create_index([("status", ASCENDING)])
    reports_col.create_index([("ward", ASCENDING)])
    reports_col.create_index([("created_at", ASCENDING)])
    notifications_col.create_index([("created_at", ASCENDING)])


def check_connection():
    try:
        _client.admin.command("ping")
        return True
    except ConnectionFailure:
        return False

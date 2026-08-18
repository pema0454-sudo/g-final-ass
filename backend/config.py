"""
Central configuration for the GPS Fohor backend.
All secrets are read from environment variables (see ../.env.example).
Never commit a real .env file.
"""
import os
from datetime import timedelta

BASE_DIR = os.path.dirname(os.path.abspath(__file__))


class Config:
    # --- Database ---
    MONGO_URI = os.environ.get("MONGO_URI", "mongodb://localhost:27017/gpsfohor")

    # --- Auth / security ---
    JWT_SECRET = os.environ.get("JWT_SECRET")
    if not JWT_SECRET:
        # Fail loudly in real deployments; keep a dev-only fallback so `flask run`
        # still works out of the box for local testing.
        JWT_SECRET = "dev-only-insecure-secret-change-me"
    JWT_ALGORITHM = "HS256"
    JWT_EXPIRY = timedelta(days=7)

    # Signup code required to register as a "waste cleaning team" member instead
    # of a regular citizen. Keep this private / rotate it per municipality.
    TEAM_SIGNUP_CODE = os.environ.get("TEAM_SIGNUP_CODE", "FOHOR-TEAM-2026")

    # --- Uploads ---
    UPLOAD_FOLDER = os.path.join(BASE_DIR, "uploads")
    MAX_CONTENT_LENGTH = 6 * 1024 * 1024  # 6 MB hard cap per request
    ALLOWED_EXTENSIONS = {"jpg", "jpeg", "png", "webp"}

    # --- CORS ---
    # Comma separated list of allowed frontend origins.
    FRONTEND_ORIGINS = [
        o.strip()
        for o in os.environ.get(
            "FRONTEND_ORIGINS",
            "http://localhost:5500,http://127.0.0.1:5500,http://localhost:3000,http://localhost:8080",
        ).split(",")
        if o.strip()
    ]

    # --- PHP dispatch/notification gateway ---
    PHP_NOTIFY_URL = os.environ.get("PHP_NOTIFY_URL", "http://localhost:8001/notify.php")

    # --- Gamification ---
    POINTS_PER_REPORT = 10
    POINTS_BONUS_ON_CLEAN = 15

    # --- Nepal map bounding box (roughly) ---
    NEPAL_BOUNDS = {
        "min_lat": 26.30,
        "max_lat": 30.50,
        "min_lng": 80.00,
        "max_lng": 88.25,
    }

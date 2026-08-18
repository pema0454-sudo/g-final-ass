"""
Small, dependency-free input validation helpers. Every value coming from the
network is treated as hostile until it passes one of these checks.
"""
import re

from config import Config

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def is_valid_email(email: str) -> bool:
    return bool(email) and bool(EMAIL_RE.match(email.strip())) and len(email) <= 254


def is_valid_password(password: str) -> bool:
    return bool(password) and 8 <= len(password) <= 128


def is_valid_name(name: str) -> bool:
    return bool(name) and 2 <= len(name.strip()) <= 80


def allowed_file(filename: str) -> bool:
    return (
        "." in filename
        and filename.rsplit(".", 1)[1].lower() in Config.ALLOWED_EXTENSIONS
    )


def is_within_nepal(lat: float, lng: float) -> bool:
    b = Config.NEPAL_BOUNDS
    return b["min_lat"] <= lat <= b["max_lat"] and b["min_lng"] <= lng <= b["max_lng"]


def parse_coords(lat_raw, lng_raw):
    """Returns (lat, lng) floats or raises ValueError."""
    lat = float(lat_raw)
    lng = float(lng_raw)
    if not is_within_nepal(lat, lng):
        raise ValueError("Location must be within Nepal")
    return lat, lng

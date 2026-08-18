"""
Static reference data: Nepali municipalities/wards used to populate the
report form's location dropdown and the map's initial view.
"""
import json
import os

from flask import Blueprint, jsonify

wards_bp = Blueprint("wards", __name__)

_DATA_PATH = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data", "wards.json")

with open(_DATA_PATH, "r", encoding="utf-8") as f:
    _WARDS_DATA = json.load(f)


@wards_bp.route("", methods=["GET"])
def list_wards():
    return jsonify(_WARDS_DATA), 200

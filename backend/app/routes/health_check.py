from flask import Blueprint, jsonify

health_bp = Blueprint("health", __name__)

@health_bp.route("/api/test", methods=["GET"])
def api_test():
    return jsonify({
        "status": "ok",
        "message": "backend reachable"
    })
"""GPS location validation and spoofing detection."""
from datetime import datetime
from typing import List, Tuple, Optional, Any

import numpy as np
import httpx

from schemas import AnalyzeRequest, FraudFlag
from config import GEOFENCE_RADIUS_KM, IMPOSSIBLE_SPEED_KMH
from utils.db import get_db_connection
from utils.logger import get_logger

logger = get_logger(__name__)

# Earth radius in km
EARTH_RADIUS_KM = 6371.0


def haversine_distance_km(
    lat1: float, lon1: float, lat2: float, lon2: float
) -> float:
    """Calculate distance between two points using Haversine formula."""
    lat1_rad = np.radians(float(lat1))
    lon1_rad = np.radians(float(lon1))
    lat2_rad = np.radians(float(lat2))
    lon2_rad = np.radians(float(lon2))

    dlat = lat2_rad - lat1_rad
    dlon = lon2_rad - lon1_rad

    a = (
        np.sin(dlat / 2) ** 2
        + np.cos(lat1_rad) * np.cos(lat2_rad) * np.sin(dlon / 2) ** 2
    )
    c = 2 * np.arcsin(np.sqrt(a))

    return float(EARTH_RADIUS_KM * c)


class GPSValidator:
    """GPS spoofing detection validator."""

    def __init__(
        self,
        geofence_radius_km: float = GEOFENCE_RADIUS_KM,
        impossible_speed_kmh: float = IMPOSSIBLE_SPEED_KMH,
    ):
        self.geofence_radius_km = geofence_radius_km
        self.impossible_speed_kmh = impossible_speed_kmh

    def validate_gps(
        self,
        lat: Optional[float],
        long: Optional[float],
        accuracy: Optional[float],
        user_id: str,
        timestamp: str,
        ip_address: Optional[str] = None,
        conn: Optional[Any] = None,
    ) -> dict:
        """
        Run all GPS validation checks and return combined result.
        Returns: {
            is_valid: bool,
            spoofing_probability: 0-1 float,
            reasons: list of strings,
            checks_passed: dict with individual check results
        }
        """
        reasons: List[str] = []
        checks_passed: dict = {}
        weights: List[float] = []
        scores: List[float] = []

        # No GPS data - cannot validate
        if lat is None or long is None:
            logger.warning("GPS validation skipped: no lat/long provided")
            return {
                "is_valid": True,
                "spoofing_probability": 0.0,
                "reasons": ["No GPS data available - validation skipped"],
                "checks_passed": {},
            }

        close_conn = False
        if conn is None:
            conn = get_db_connection()
            close_conn = True

        try:
            # 1. Impossible speed check
            speed_result = self.check_impossible_speed(
                user_id, float(lat), float(long), timestamp, conn
            )
            checks_passed["impossible_speed"] = speed_result
            if not speed_result["passed"]:
                reasons.append(speed_result["reason"])
                scores.append(0.9)
                weights.append(0.35)
            else:
                scores.append(0.0)
                weights.append(0.35)
            logger.info("Impossible speed check: %s", speed_result)

            # 2. Accuracy anomaly
            acc_score = self.check_accuracy_anomaly(accuracy)
            checks_passed["accuracy_anomaly"] = {"score": acc_score}
            if acc_score > 0.5:
                reasons.append(
                    f"GPS accuracy anomaly (score={acc_score:.2f}) - "
                    "suspicious accuracy value"
                )
            scores.append(acc_score)
            weights.append(0.25)
            logger.info("Accuracy anomaly check: score=%.2f", acc_score)

            # 3. Geofence check
            geofence_result = self.check_geofence(
                float(lat), float(long), user_id, conn
            )
            checks_passed["geofence"] = geofence_result
            if not geofence_result["in_geofence"]:
                reasons.append(
                    f"Outside geofence: {geofence_result['distance_km']:.1f} km "
                    f"from usual location (max {self.geofence_radius_km} km)"
                )
                scores.append(
                    min(0.95, geofence_result["distance_km"] / 100)
                )
            else:
                scores.append(0.0)
            weights.append(0.25)
            logger.info("Geofence check: %s", geofence_result)

            # 4. Location consistency (IP vs GPS)
            consistency_result = self.check_location_consistency(
                float(lat), float(long), ip_address
            )
            checks_passed["location_consistency"] = consistency_result
            if not consistency_result["consistent"]:
                reasons.append(
                    f"GPS/IP mismatch: GPS city={consistency_result.get('gps_city', 'unknown')}, "
                    f"IP city={consistency_result.get('ip_city', 'unknown')}"
                )
                scores.append(0.9)
            else:
                scores.append(0.0)
            weights.append(0.15)
            logger.info("Location consistency check: %s", consistency_result)

        finally:
            if close_conn:
                conn.close()

        # Weighted average for spoofing probability
        weights_arr = np.array(weights)
        scores_arr = np.array(scores)
        spoofing_probability = float(
            np.clip(np.average(scores_arr, weights=weights_arr), 0.0, 1.0)
        )

        return {
            "is_valid": spoofing_probability < 0.5,
            "spoofing_probability": round(spoofing_probability, 4),
            "reasons": reasons,
            "checks_passed": checks_passed,
        }

    def check_impossible_speed(
        self,
        user_id: str,
        current_lat: float,
        current_long: float,
        current_time: str,
        conn: Any,
    ) -> dict:
        """
        Flag if user traveled impossibly fast from last clock-in location.
        Returns: {"passed": bool, "speed_kmph": float, "reason": str}
        """
        try:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT gps_lat, gps_long, clock_in_time
                    FROM attendance_logs
                    WHERE user_id = %s
                      AND clock_in_time < %s::timestamptz
                      AND gps_lat IS NOT NULL
                      AND gps_long IS NOT NULL
                    ORDER BY clock_in_time DESC
                    LIMIT 1
                    """,
                    (user_id, current_time),
                )
                row = cur.fetchone()

            if not row:
                logger.debug("No previous location for user %s", user_id)
                return {
                    "passed": True,
                    "speed_kmph": 0.0,
                    "reason": "No previous location to compare",
                }

            prev_lat = float(row["gps_lat"])
            prev_long = float(row["gps_long"])
            prev_time = row["clock_in_time"]

            distance_km = haversine_distance_km(
                prev_lat, prev_long, current_lat, current_long
            )

            try:
                if isinstance(current_time, str):
                    current_dt = datetime.fromisoformat(
                        current_time.replace("Z", "+00:00")
                    )
                else:
                    current_dt = current_time
                if isinstance(prev_time, datetime):
                    prev_dt = prev_time
                else:
                    prev_dt = datetime.fromisoformat(
                        str(prev_time).replace("Z", "+00:00")
                    )
                if prev_dt.tzinfo is None and current_dt.tzinfo:
                    prev_dt = prev_dt.replace(tzinfo=current_dt.tzinfo)
                elif prev_dt.tzinfo and current_dt.tzinfo is None:
                    current_dt = current_dt.replace(tzinfo=prev_dt.tzinfo)
                time_diff_seconds = (current_dt - prev_dt).total_seconds()
            except (ValueError, TypeError, AttributeError) as e:
                logger.warning("Timestamp parse error: %s", e)
                return {
                    "passed": True,
                    "speed_kmph": 0.0,
                    "reason": "Could not parse timestamps",
                }

            if time_diff_seconds <= 0:
                return {
                    "passed": True,
                    "speed_kmph": 0.0,
                    "reason": "Invalid time difference",
                }

            speed_kmph = (distance_km / time_diff_seconds) * 3600

            if speed_kmph > self.impossible_speed_kmh:
                return {
                    "passed": False,
                    "speed_kmph": round(speed_kmph, 2),
                    "reason": (
                        f"Impossible speed: {speed_kmph:.2f} km/h "
                        f"(threshold {self.impossible_speed_kmh} km/h)"
                    ),
                }

            return {
                "passed": True,
                "speed_kmph": round(speed_kmph, 2),
                "reason": f"Speed {speed_kmph:.2f} km/h within limits",
            }

        except Exception as e:
            logger.exception("Impossible speed check failed: %s", e)
            return {
                "passed": True,
                "speed_kmph": 0.0,
                "reason": f"Check skipped: {str(e)}",
            }

    def check_accuracy_anomaly(self, accuracy: Optional[float]) -> float:
        """
        Fake GPS often shows perfect (0-5m) or very poor (>100m) accuracy.
        Real GPS typically 10-30 meters.
        Returns anomaly score 0-1 (higher = more suspicious).
        """
        if accuracy is None:
            return 0.0

        acc = float(accuracy)

        # Perfect accuracy (0-5m) - very suspicious
        if acc <= 5:
            return 0.9
        # Good real-world range (10-30m)
        if 10 <= acc <= 30:
            return 0.0
        # Slightly suspicious (5-10m or 30-50m)
        if 5 < acc < 10:
            return 0.3
        if 30 < acc <= 50:
            return 0.2
        # Poor accuracy (>100m) - could indicate spoofing or mock location
        if acc > 100:
            return 0.7
        # 50-100m - moderate suspicion
        return 0.4

    def check_geofence(
        self,
        lat: float,
        long: float,
        user_id: str,
        conn: Any,
    ) -> dict:
        """
        Check if location is within user's typical work area.
        Returns: {"in_geofence": bool, "distance_km": float}
        """
        try:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT typical_location
                    FROM employee_patterns
                    WHERE user_id = %s
                    """,
                    (user_id,),
                )
                row = cur.fetchone()

            if not row or not row["typical_location"]:
                logger.debug("No typical location for user %s", user_id)
                return {"in_geofence": True, "distance_km": 0.0}

            loc = row["typical_location"]
            if isinstance(loc, dict):
                typical_lat = loc.get("lat") or loc.get("latitude")
                typical_long = loc.get("long") or loc.get("longitude") or loc.get("lon")
            else:
                return {"in_geofence": True, "distance_km": 0.0}

            if typical_lat is None or typical_long is None:
                return {"in_geofence": True, "distance_km": 0.0}

            distance_km = haversine_distance_km(
                float(typical_lat), float(typical_long), lat, long
            )
            in_geofence = distance_km <= self.geofence_radius_km

            return {
                "in_geofence": in_geofence,
                "distance_km": round(distance_km, 2),
            }

        except Exception as e:
            logger.exception("Geofence check failed: %s", e)
            return {"in_geofence": True, "distance_km": 0.0}

    def check_location_consistency(
        self,
        lat: float,
        long: float,
        ip_address: Optional[str],
    ) -> dict:
        """
        Compare GPS location with IP-based geolocation.
        Uses ip-api.com (free, no key).
        Returns: {"consistent": bool, "ip_city": str, "gps_city": str}
        """
        if not ip_address:
            return {
                "consistent": True,
                "ip_city": "unknown",
                "gps_city": "unknown",
                "reason": "No IP address provided",
            }

        # Strip port if present
        ip = str(ip_address).split(":")[0]
        if ip in ("127.0.0.1", "::1", "localhost"):
            return {
                "consistent": True,
                "ip_city": "local",
                "gps_city": "unknown",
                "reason": "Local IP - skip consistency check",
            }

        try:
            with httpx.Client(timeout=5.0) as client:
                resp = client.get(f"http://ip-api.com/json/{ip}?fields=city,lat,lon,status")
                data = resp.json()

            if data.get("status") != "success":
                return {
                    "consistent": True,
                    "ip_city": "unknown",
                    "gps_city": "unknown",
                    "reason": "IP geolocation failed",
                }

            ip_lat = data.get("lat")
            ip_long = data.get("lon")
            ip_city = data.get("city", "unknown")

            if ip_lat is None or ip_long is None:
                return {
                    "consistent": True,
                    "ip_city": ip_city,
                    "gps_city": "unknown",
                    "reason": "Incomplete IP geolocation data",
                }

            # Distance between IP location and GPS
            distance_km = haversine_distance_km(
                float(ip_lat), float(ip_long), lat, long
            )

            # Different city if > 50km apart (rough heuristic)
            consistent = distance_km <= 50
            gps_city = ip_city if consistent else "unknown (different from IP)"

            return {
                "consistent": consistent,
                "ip_city": ip_city,
                "gps_city": gps_city,
                "distance_km": round(distance_km, 2),
            }

        except Exception as e:
            logger.exception("Location consistency check failed: %s", e)
            return {
                "consistent": True,
                "ip_city": "unknown",
                "gps_city": "unknown",
                "reason": f"Check failed: {str(e)}",
            }


# Module-level validator instance
_validator = GPSValidator()


def validate_gps(
    request: AnalyzeRequest, conn: Optional[Any] = None
) -> Tuple[float, List[FraudFlag]]:
    """
    Validate GPS from AnalyzeRequest. Returns (spoofing_score_0_100, fraud_flags).
    """
    result = _validator.validate_gps(
        lat=request.gps_lat,
        long=request.gps_long,
        accuracy=request.gps_accuracy,
        user_id=request.user_id,
        timestamp=request.clock_in_time,
        ip_address=request.ip_address,
        conn=conn,
    )

    score = result["spoofing_probability"] * 100
    flags: List[FraudFlag] = []

    if not result["is_valid"] and result["reasons"]:
        severity = "high" if result["spoofing_probability"] >= 0.7 else "medium"
        flags.append(
            FraudFlag(
                type="gps_spoof",
                severity=severity,
                details={
                    "spoofing_probability": result["spoofing_probability"],
                    "reasons": result["reasons"],
                    "checks_passed": result["checks_passed"],
                },
            )
        )

    return score, flags

"""Environment configuration for fraud detection service."""
import os
from dotenv import load_dotenv

load_dotenv()

DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "postgresql://postgres:Mpj2025xK9z@localhost:5433/mojito_people",
)
NODE_BACKEND_URL = os.getenv("NODE_BACKEND_URL", "http://localhost:5000")
ML_MODEL_PATH = os.getenv("ML_MODEL_PATH", "./models")
RISK_THRESHOLD_HIGH = int(os.getenv("RISK_THRESHOLD_HIGH", "70"))
RISK_THRESHOLD_MEDIUM = int(os.getenv("RISK_THRESHOLD_MEDIUM", "30"))
GEOFENCE_RADIUS_KM = float(os.getenv("GEOFENCE_RADIUS_KM", "50"))
IMPOSSIBLE_SPEED_KMH = float(os.getenv("IMPOSSIBLE_SPEED_KMH", "120"))

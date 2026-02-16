"""FastAPI fraud detection microservice."""
from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from typing import List

from config import (
    NODE_BACKEND_URL,
    RISK_THRESHOLD_HIGH,
    RISK_THRESHOLD_MEDIUM,
)
from schemas import AnalyzeRequest, AnalyzeResponse, FraudFlag
from utils.db import get_db_connection, test_connection
from utils.logger import get_logger
from models.risk_scorer import compute_risk_score
from models.buddy_punching import check_buddy_punching
from models.gps_validator import validate_gps
from models.proxy_detector import detect_proxy
from models.pattern_analyzer import analyze_pattern

logger = get_logger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup/shutdown lifecycle."""
    logger.info("Fraud detection service starting")
    yield
    logger.info("Fraud detection service shutting down")


app = FastAPI(title="Fraud Detection Service", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[NODE_BACKEND_URL, "http://localhost:3000", "http://localhost:5000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# --- Endpoints ---


@app.get("/health")
def health():
    """Health check endpoint."""
    try:
        test_connection()
        return {"status": "ok", "database": "connected"}
    except Exception as e:
        logger.error("Health check failed: %s", e)
        raise HTTPException(status_code=503, detail="Database unavailable")


@app.post("/analyze", response_model=AnalyzeResponse)
def analyze(request: AnalyzeRequest):
    """
    Analyze attendance log for fraud indicators.
    Returns risk score, fraud flags, and recommended status.
    """
    try:
        conn = get_db_connection()
        fraud_flags: List[FraudFlag] = []
        details: dict = {}

        # Run placeholder detectors (return dummy scores for now)
        buddy_score, buddy_flags = check_buddy_punching(conn, request)
        fraud_flags.extend(buddy_flags)
        details["buddy_punching"] = buddy_score

        gps_score, gps_flags = validate_gps(request, conn)
        fraud_flags.extend(gps_flags)
        details["gps"] = gps_score

        proxy_score, proxy_flags = detect_proxy(request)
        fraud_flags.extend(proxy_flags)
        details["proxy"] = proxy_score

        pattern_score, pattern_flags = analyze_pattern(conn, request)
        fraud_flags.extend(pattern_flags)
        details["pattern"] = pattern_score

        conn.close()

        # Compute overall risk score (placeholder)
        risk_score = compute_risk_score(
            buddy_score, gps_score, proxy_score, pattern_score
        )

        # Determine status
        if risk_score >= RISK_THRESHOLD_HIGH:
            status = "flagged"
        elif risk_score >= RISK_THRESHOLD_MEDIUM:
            status = "flagged"
        else:
            status = "approved"

        return AnalyzeResponse(
            risk_score=risk_score,
            fraud_flags=fraud_flags,
            status=status,
            details=details,
        )
    except Exception as e:
        logger.exception("Analysis failed: %s", e)
        raise HTTPException(status_code=500, detail=str(e))

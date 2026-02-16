"""Request/Response schemas."""
from typing import Optional, List
from pydantic import BaseModel


class AnalyzeRequest(BaseModel):
    """Payload for fraud analysis."""

    user_id: str
    clock_in_time: str
    clock_out_time: Optional[str] = None
    gps_lat: Optional[float] = None
    gps_long: Optional[float] = None
    gps_accuracy: Optional[float] = None
    location_name: Optional[str] = None
    device_id: Optional[str] = None
    ip_address: Optional[str] = None
    user_agent: Optional[str] = None
    browser_fingerprint: Optional[dict] = None
    wifi_ssid: Optional[str] = None


class FraudFlag(BaseModel):
    """Single fraud flag."""

    type: str
    severity: str
    details: dict


class AnalyzeResponse(BaseModel):
    """Response from fraud analysis."""

    risk_score: int
    fraud_flags: List[FraudFlag]
    status: str
    details: dict

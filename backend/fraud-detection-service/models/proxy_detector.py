"""Proxy/VPN detection (placeholder)."""
from typing import List, Tuple

from schemas import AnalyzeRequest, FraudFlag


def detect_proxy(request: AnalyzeRequest) -> Tuple[float, List[FraudFlag]]:
    """
    Detect proxy, VPN, or suspicious IP.
    Placeholder: returns dummy score and empty flags.
    """
    # TODO: Implement - check ip_address against known proxy/VPN ranges,
    # compare to employee_patterns.usual_ip_ranges
    score = 0.0
    flags: List[FraudFlag] = []
    return score, flags

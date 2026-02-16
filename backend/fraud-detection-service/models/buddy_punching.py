"""Buddy punching detection (placeholder)."""
from typing import List, Tuple, Any

from schemas import AnalyzeRequest, FraudFlag


def check_buddy_punching(
    conn: Any, request: AnalyzeRequest
) -> Tuple[float, List[FraudFlag]]:
    """
    Detect potential buddy punching (one person clocking in for another).
    Placeholder: returns dummy score and empty flags.
    """
    # TODO: Implement ML logic - check collusion_pairs, time proximity, etc.
    score = 0.0
    flags: List[FraudFlag] = []
    return score, flags

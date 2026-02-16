"""Risk score aggregation (placeholder)."""
from typing import List


def compute_risk_score(
    buddy_score: float,
    gps_score: float,
    proxy_score: float,
    pattern_score: float,
) -> int:
    """
    Aggregate component scores into overall risk (0-100).
    Placeholder: simple average for now.
    """
    scores = [buddy_score, gps_score, proxy_score, pattern_score]
    valid = [s for s in scores if s is not None]
    if not valid:
        return 0
    raw = sum(valid) / len(valid)
    return min(100, max(0, int(round(raw))))

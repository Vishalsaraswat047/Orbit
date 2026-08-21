"""Error build-up trend engine (spec section 17).

Detects the time-varying pattern of the error series:

    stable       ────────
    increasing   ────╱
    rapid growth ────╱╱
    decreasing   ╲──────
    oscillating  ╱╲╱╲╱

Classification uses the least-squares slope over the trailing window
normalised by the local error scale, plus the number of sign changes of the
first difference. Thresholds are documented in README.md and are NOT
official ISRO thresholds.
"""
from __future__ import annotations

import numpy as np
import pandas as pd

TREND_WINDOW = 24  # epochs (6 h at 15-min epochs)
OSCILLATION_SIGN_CHANGES = 3


def classify_trend(err: pd.Series, window: int = TREND_WINDOW) -> dict:
    """Classify the error build-up trend over the trailing window."""
    if len(err) == 0:
        return dict(trend="STABLE", slope=0.0, r2=0.0, detail="no data")

    x = np.arange(min(window, len(err)), dtype=float)
    y = err.tail(window).to_numpy(dtype=float)
    if len(y) < 2:
        return dict(trend="STABLE", slope=0.0, r2=0.0, detail="insufficient window")

    slope, intercept = np.polyfit(x, y, 1)
    r2 = _r_squared(y, slope * x + intercept)
    scale = float(np.mean(np.abs(y))) + 1e-9

    diffs = np.diff(y)
    sign_changes = int(np.sum(np.diff(np.sign(diffs)) != 0)) if len(diffs) > 1 else 0
    norm_slope = slope / scale

    if sign_changes >= OSCILLATION_SIGN_CHANGES and abs(slope) < 2.0 * scale:
        trend = "OSCILLATING"
    elif norm_slope > 0.30:
        trend = "RAPID_GROWTH"
    elif norm_slope > 0.05:
        trend = "INCREASING"
    elif norm_slope < -0.05:
        trend = "DECREASING"
    else:
        trend = "STABLE"

    return dict(
        trend=trend,
        slope=round(float(slope), 6),
        r2=round(float(r2), 4),
        sign_changes=sign_changes,
        normalized_slope=round(float(norm_slope), 4),
        window_epochs=int(len(y)),
        detail=f"slope={slope:.4f}/epoch over {len(y)} epochs",
    )


def _r_squared(y: np.ndarray, yhat: np.ndarray) -> float:
    ss_res = float(np.sum((y - yhat) ** 2))
    ss_tot = float(np.sum((y - y.mean()) ** 2))
    if ss_tot == 0.0:
        return 1.0
    return 1.0 - ss_res / ss_tot


def trend_arrow(trend: str) -> str:
    return {
        "STABLE": "──",
        "INCREASING": "╱",
        "RAPID_GROWTH": "╱╱",
        "DECREASING": "╲",
        "OSCILLATING": "╱╲╱",
    }.get(trend, "?")


def analyze_error_build_up(series: pd.DataFrame) -> dict:
    """Full build-up analysis for one satellite parameter error series."""
    err = series["error_value"]
    trend = classify_trend(err)
    stats = {
        "current": float(err.iloc[-1]) if len(err) else None,
        "min": float(err.min()) if len(err) else None,
        "max": float(err.max()) if len(err) else None,
        "mean": float(err.mean()) if len(err) else None,
    }
    return {
        "trend": trend["trend"],
        "trend_arrow": trend_arrow(trend["trend"]),
        "trend_slope_per_epoch": trend["slope"],
        "trend_r2": trend["r2"],
        "trend_detail": trend["detail"],
        "stats": stats,
    }
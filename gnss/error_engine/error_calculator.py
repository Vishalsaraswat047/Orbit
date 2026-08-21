"""Error calculation engine (spec section 8).

The fundamental quantity of PS-117:

    E_clock(t)    = Clock_uploaded(t)    - Clock_modelled(t)
    E_ephemeris_i(t) = P_uploaded_i(t)   - P_modelled_i(t)

Sign is preserved. The engine also derives the statistics the time-series
and feature layers need: absolute error, mean, standard deviation, drift
(linear slope over a window), rate of change (first difference), and
rolling mean/std/min/max.
"""
from __future__ import annotations

import numpy as np
import pandas as pd

ROLLING_WINDOW = 6  # epochs (90 min at 15-min epochs)


def compute_error_series(aligned: pd.DataFrame, rolling_window: int = ROLLING_WINDOW) -> pd.DataFrame:
    """Compute and enrich error series for each satellite/parameter_type.

    The aligned frame must contain uploaded_value and modelled_value. The
    error is ALWAYS recomputed as uploaded - modelled so the pipeline is
    self-consistent; a provided error_value column is kept only for
    cross-checks.
    """
    if aligned.empty:
        return pd.DataFrame()

    out: list[pd.DataFrame] = []
    for (sat_id, ptype), group in aligned.groupby(["satellite_id", "parameter_type"], sort=False):
        g = group.sort_values("timestamp").reset_index(drop=True)
        err = g["uploaded_value"] - g["modelled_value"]
        g["error_value"] = err
        g["abs_error"] = err.abs()
        g["mean_error"] = err.rolling(rolling_window, min_periods=1).mean()
        g["std_error"] = err.rolling(rolling_window, min_periods=1).std(ddof=0).fillna(0.0)
        g["rate_of_change"] = err.diff().fillna(0.0)
        g["rolling_mean"] = g["mean_error"]
        g["rolling_std"] = g["std_error"]
        g["rolling_min"] = err.rolling(rolling_window, min_periods=1).min()
        g["rolling_max"] = err.rolling(rolling_window, min_periods=1).max()
        g["error_drift"] = _linear_slope(err, rolling_window)
        out.append(g)

    return pd.concat(out, ignore_index=True).sort_values(
        ["satellite_id", "timestamp", "parameter_type"]
    ).reset_index(drop=True)


def _linear_slope(err: pd.Series, window: int) -> pd.Series:
    """Per-row least-squares slope of error over the trailing window."""
    n = len(err)
    slope = np.full(n, np.nan, dtype=float)
    x = np.arange(window, dtype=float)
    xm = x.mean()
    denom = ((x - xm) ** 2).sum()
    for i in range(window - 1, n):
        y = err.iloc[i - window + 1: i + 1].to_numpy(dtype=float)
        slope[i] = float((y - y.mean()).dot(x - xm) / denom)
    slope[:window - 1] = slope[window - 1]
    return pd.Series(slope, index=err.index).fillna(0.0)


def error_statistics(series: pd.DataFrame, ptype: str) -> dict:
    """Summary statistics for a single parameter type."""
    err = series["error_value"]
    return {
        "parameter_type": ptype,
        "current_error": float(err.iloc[-1]) if len(err) else None,
        "mean_error": float(err.mean()) if len(err) else None,
        "std_error": float(err.std(ddof=0)) if len(err) > 1 else 0.0,
        "max_abs_error": float(err.abs().max()) if len(err) else None,
        "error_drift_last_window": float(series["error_drift"].iloc[-1]) if len(series) else None,
        "samples": int(len(err)),
    }
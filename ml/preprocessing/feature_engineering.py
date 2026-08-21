"""Feature engineering for error time series (spec section 10).

Only features directly relevant to error evolution are used:

    * historical error features: current error, lag_1..lag_N
    * statistical features: rolling mean/std/min/max
    * temporal features: elapsed time, time since last update
    * error dynamics: derivative (rate of change), acceleration,
      recent growth rate
"""
from __future__ import annotations

import numpy as np
import pandas as pd

N_LAGS = 8
ROLLING = 6
GROWTH_WINDOW = 4


def build_features(err: pd.Series, cadence_minutes: int = 15) -> pd.DataFrame:
    """Build the feature matrix for an error series (index = epoch index)."""
    out = pd.DataFrame(index=err.index)
    out["current_error"] = err

    for lag in range(1, N_LAGS + 1):
        out[f"lag_{lag}"] = err.shift(lag)

    out["rolling_mean"] = err.rolling(ROLLING, min_periods=1).mean()
    out["rolling_std"] = err.rolling(ROLLING, min_periods=1).std(ddof=0).fillna(0.0)
    out["rolling_min"] = err.rolling(ROLLING, min_periods=1).min()
    out["rolling_max"] = err.rolling(ROLLING, min_periods=1).max()

    rate = err.diff().fillna(0.0)
    out["error_derivative"] = rate
    out["error_acceleration"] = rate.diff().fillna(0.0)
    out["recent_growth_rate"] = rate.rolling(GROWTH_WINDOW, min_periods=1).mean().fillna(0.0)

    out["elapsed_minutes"] = np.arange(len(err)) * cadence_minutes
    out["time_since_last_update_minutes"] = cadence_minutes
    out["time_since_last_update_minutes"].iloc[0] = 0

    return out


FEATURE_COLUMNS = [
    "current_error",
    *[f"lag_{lag}" for lag in range(1, N_LAGS + 1)],
    "rolling_mean", "rolling_std", "rolling_min", "rolling_max",
    "error_derivative", "error_acceleration", "recent_growth_rate",
    "elapsed_minutes", "time_since_last_update_minutes",
]


def require_history(features: pd.DataFrame, history: int = N_LAGS) -> pd.DataFrame:
    """Keep only rows with a full history window for lag features (N_LAGS)."""
    return features.iloc[N_LAGS:].copy()
"""Time-series dataset construction (spec sections 9 and 13).

* Sequences: error(t-N..t) -> forecast error(t+h) for h in horizons.
* Chronological splitting ONLY: first 70% train, next 15% validation,
  final 15% test. The test set is used for prediction-vs-actual
  validation, never for training.
"""
from __future__ import annotations

from dataclasses import dataclass

import numpy as np
import pandas as pd

TRAIN_FRAC = 0.70
VAL_FRAC = 0.15
TEST_FRAC = 0.15

# Supported forecast horizons in minutes. The data cadence is 15 minutes,
# so each horizon maps to steps = max(1, round(minutes / cadence)) epochs.
HORIZONS_MINUTES = [5, 15, 30, 60]


@dataclass
class ChronoSplit:
    train_idx: np.ndarray
    val_idx: np.ndarray
    test_idx: np.ndarray


def cadence_minutes(timestamps: pd.Series) -> int:
    """Infer sampling cadence from the median time delta (minutes)."""
    if len(timestamps) < 2:
        return 15
    dt = pd.to_datetime(timestamps, utc=True).diff().dt.total_seconds().median()
    if not np.isfinite(dt) or dt <= 0:
        return 15
    return max(1, int(round(dt / 60.0)))


def horizon_steps(minutes: int, cadence: int) -> tuple[int, int]:
    """Map a horizon in minutes to epochs ahead.

    Returns (steps, effective_horizon_minutes). A 5-minute request on a
    15-minute cadence yields 1 step = 15 minutes (nearest epoch), which is
    reported transparently as the effective horizon.
    """
    steps = max(1, int(round(minutes / cadence)))
    return steps, steps * cadence


def chronological_split(n: int, train: float = TRAIN_FRAC, val: float = VAL_FRAC) -> ChronoSplit:
    """Chronological (non-shuffled) split of n samples."""
    n_train = int(n * train)
    n_val = int(n * val)
    idx = np.arange(n)
    return ChronoSplit(
        train_idx=idx[:n_train],
        val_idx=idx[n_train:n_train + n_val],
        test_idx=idx[n_train + n_val:],
    )


def build_supervised(
    errors: np.ndarray,
    history: int,
    horizons_min: list[int],
    cadence: int = 15,
) -> tuple[np.ndarray, dict[int, np.ndarray], list[int]]:
    """Build supervised windows from an error series.

    X[i] = errors[i-history+1 .. i]
    y[steps][i] = error at i+steps  (aligned so y is at same index as X)

    Returns (X, y_by_steps, steps_list).
    """
    n = len(errors)
    steps_list = [horizon_steps(h, cadence)[0] for h in horizons_min]
    steps_list = sorted(set(steps_list))
    X: list[np.ndarray] = []
    y_by_steps: dict[int, list[float]] = {s: [] for s in steps_list}
    for i in range(history - 1, n):
        X.append(errors[i - history + 1: i + 1])
        for s in steps_list:
            future = i + s
            y_by_steps[s].append(errors[future] if future < n else np.nan)
    X = np.asarray(X, dtype=float)
    y_by_steps = {s: np.asarray(v, dtype=float) for s, v in y_by_steps.items()}
    # Drop rows with any NaN target (end of series)
    keep = np.ones(len(X), dtype=bool)
    for s, y in y_by_steps.items():
        keep &= np.isfinite(y)
    return X[keep], {s: y[keep] for s, y in y_by_steps.items()}, steps_list


def build_feature_supervised(
    features: pd.DataFrame,
    targets: np.ndarray,
    steps_list: list[int],
    feature_cols: list[str],
) -> tuple[np.ndarray, dict[int, np.ndarray]]:
    """Build supervised (X, y) for tree/regression models from features."""
    X = features[feature_cols].to_numpy(dtype=float)
    y_by_steps: dict[int, np.ndarray] = {}
    for s in steps_list:
        y = np.full(len(targets), np.nan, dtype=float)
        y[: -s] = targets[s:]
        y_by_steps[s] = y
    return X, y_by_steps
"""Evaluation metrics (spec section 23).

MAE, RMSE, forecast bias, 90% prediction interval coverage.
"""
from __future__ import annotations

import numpy as np


def mae(actual: np.ndarray, predicted: np.ndarray) -> float:
    return float(np.mean(np.abs(predicted - actual)))


def rmse(actual: np.ndarray, predicted: np.ndarray) -> float:
    return float(np.sqrt(np.mean((predicted - actual) ** 2)))


def bias(actual: np.ndarray, predicted: np.ndarray) -> float:
    return float(np.mean(predicted - actual))


def interval_coverage(actual: np.ndarray, lower: np.ndarray, upper: np.ndarray) -> float:
    if len(actual) == 0:
        return 0.0
    return float(np.mean((actual >= lower) & (actual <= upper)))


def summarize(actual: np.ndarray, predicted: np.ndarray, lower: np.ndarray, upper: np.ndarray) -> dict:
    return {
        "mae": round(mae(actual, predicted), 4),
        "rmse": round(rmse(actual, predicted), 4),
        "bias": round(bias(actual, predicted), 4),
        "coverage_90": round(interval_coverage(actual, lower, upper), 4),
        "n": len(actual),
    }
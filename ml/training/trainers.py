"""Training orchestration: chronological split, fit all models, evaluate on
the held-out test set, produce prediction-vs-actual records for validation
(spec section 23).
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

import numpy as np
import pandas as pd

from ml.datasets.timeseries_dataset import (
    chronological_split,
    build_feature_supervised,
    build_supervised,
    cadence_minutes,
)
from ml.models import MODEL_ORDER, get_model
from ml.preprocessing.feature_engineering import build_features, require_history, N_LAGS
from ml.models.persistence import PersistenceModel


@dataclass
class ForecastRecord:
    """A single prediction-vs-actual record for one epoch + horizon."""
    satellite_id: str
    parameter_type: str
    timestamp: str
    horizon_minutes: int
    effective_horizon_minutes: int
    actual: float
    predicted: float
    lower90: float
    upper90: float
    model: str


@dataclass
class ModelMetrics:
    model: str
    parameter_type: str
    horizon_minutes: int
    mae: float
    rmse: float
    bias: float
    coverage_90: float
    n_samples: int


@dataclass
class ExperimentResult:
    satellite_id: str
    parameter_type: str
    records: list[ForecastRecord] = field(default_factory=list)
    metrics_by_model_horizon: dict[str, list[ModelMetrics]] = field(default_factory=dict)


def run_forecast_experiment(
    df: pd.DataFrame,
    satellite_id: str,
    parameter_type: str,
    horizons_min: list[int] | None = None,
    history: int = 24,
) -> ExperimentResult:
    """End-to-end experiment for one satellite + parameter type."""
    horizons = horizons_min or [5, 15, 30, 60]
    cadence = cadence_minutes(df["timestamp"])
    steps_list = sorted({_horizon_steps(h, cadence)[0] for h in horizons})

    # Filter and sort
    sub = df[(df["satellite_id"] == satellite_id) & (df["parameter_type"] == parameter_type)].copy()
    sub = sub.sort_values("timestamp").reset_index(drop=True)

    # Build features and enriched error series
    enriched = sub.copy()
    enriched["error_value"] = enriched["uploaded_value"] - enriched["modelled_value"]
    feats = build_features(enriched["error_value"], cadence)
    feats_full = require_history(feats, history)

    errors = enriched["error_value"].to_numpy()
    n_total = len(errors)
    if n_total < history + 20:
        return ExperimentResult(satellite_id, parameter_type)

    # Feature matrix starts at index N_LAGS (after lag features become available)
    feat_start = N_LAGS
    n_feat = len(feats_full)  # actual feature matrix length
    if n_feat < 30:
        return ExperimentResult(satellite_id, parameter_type)

    # Chronological split on feature matrix indices (0..n_feat-1)
    split = chronological_split(len(feats_full))

    # Map feature indices back to original error indices
    train_orig_idx = split.train_idx + N_LAGS
    val_orig_idx = split.val_idx + N_LAGS
    test_orig_idx = split.test_idx + N_LAGS

    # Ensure test has full history (original index >= history)
    test_orig_idx = test_orig_idx[test_orig_idx >= history]

    # Split data
    train_errors = errors[train_orig_idx]
    val_errors = errors[val_orig_idx]
    test_errors = errors[test_orig_idx]

    # Build feature matrices - feature matrix index = original_idx - feat_start
    X_feats = feats_full.reset_index(drop=True)
    train_feats = X_feats.iloc[split.train_idx].reset_index(drop=True)
    val_feats = X_feats.iloc[split.val_idx].reset_index(drop=True)
    test_feats = X_feats.iloc[split.test_idx].reset_index(drop=True)

    # Train models
    models = {}
    for name in MODEL_ORDER:
        m = get_model(name)
        if name == "Persistence":
            m.fit(train_errors, val_errors)
        elif name == "XGBoost":
            m.fit(train_feats, {s: errors[train_orig_idx + s] for s in steps_list}, steps_list)
        else:  # LSTM, Transformer
            m.fit(train_errors, val_errors, history, steps_list, cadence)
        models[name] = m

    # Evaluate on test set: for each test epoch, predict all horizons, compare
    records: list[ForecastRecord] = []
    for i, orig_idx in enumerate(test_orig_idx):
        ts = sub.iloc[orig_idx]["timestamp"]
        recent_errors = errors[orig_idx - history + 1: orig_idx + 1]
        recent_feats = test_feats.iloc[i:i+1]
        for h_min in horizons:
            steps, eff_h = _horizon_steps(h_min, cadence)
            actual_idx = orig_idx + steps
            if actual_idx >= n_total:
                continue
            actual_val = float(errors[actual_idx])
            for name in MODEL_ORDER:
                m = models[name]
                if name == "Persistence":
                    pred = m.predict(float(errors[orig_idx]), h_min, cadence)
                elif name == "XGBoost":
                    pred = m.predict(recent_feats, steps_list, cadence)
                else:
                    pred = m.predict(recent_errors)
                step_pred = pred.get(steps, {})
                if not step_pred:
                    continue
                records.append(ForecastRecord(
                    satellite_id=satellite_id,
                    parameter_type=parameter_type,
                    timestamp=ts,
                    horizon_minutes=h_min,
                    effective_horizon_minutes=eff_h,
                    actual=actual_val,
                    predicted=step_pred.get("prediction", np.nan),
                    lower90=step_pred.get("lower90", np.nan),
                    upper90=step_pred.get("upper90", np.nan),
                    model=name,
                ))

    # Compute metrics
    metrics = _compute_metrics(records)
    return ExperimentResult(
        satellite_id=satellite_id,
        parameter_type=parameter_type,
        records=records,
        metrics_by_model_horizon=metrics,
    )


def _horizon_steps(minutes: int, cadence: int) -> tuple[int, int]:
    from ml.datasets.timeseries_dataset import horizon_steps
    return horizon_steps(minutes, cadence)


def _compute_metrics(records: list[ForecastRecord]) -> dict[str, list]:
    from collections import defaultdict
    grouped: dict[tuple, list[ForecastRecord]] = defaultdict(list)
    for r in records:
        if np.isnan(r.predicted) or np.isnan(r.actual):
            continue
        grouped[(r.model, r.horizon_minutes)].append(r)

    out: dict[str, list] = {}
    for (model, h), recs in grouped.items():
        n = len(recs)
        if n < 5:
            continue
        actuals = np.array([r.actual for r in recs])
        preds = np.array([r.predicted for r in recs])
        lowers = np.array([r.lower90 for r in recs])
        uppers = np.array([r.upper90 for r in recs])
        mae = float(np.mean(np.abs(preds - actuals)))
        rmse = float(np.sqrt(np.mean((preds - actuals) ** 2)))
        bias = float(np.mean(preds - actuals))
        coverage = float(np.mean((actuals >= lowers) & (actuals <= uppers)))
        out.setdefault(model, []).append({
            "model": model,
            "horizon_minutes": h,
            "mae": round(mae, 4),
            "rmse": round(rmse, 4),
            "bias": round(bias, 4),
            "coverage_90": round(coverage, 4),
            "n_samples": n,
        })
    return out


def select_best_model(
    metrics: dict[str, list],
    criterion: str = "mae",
) -> dict[str, str]:
    """Return best model per horizon based on a metric."""
    best: dict[str, str] = {}
    for model, mlist in metrics.items():
        for m in mlist:
            h = m["horizon_minutes"]
            current = best.get(h)
            if current is None or m[criterion] < current[criterion]:
                best[h] = m
    return {h: m["model"] for h, m in best.items()}
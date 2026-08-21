"""Unit tests for GNSS-PREDICT core modules."""
from __future__ import annotations

import numpy as np
import pandas as pd
import pytest

from gnss.ingestion.csv_loader import load_reference_dataset
from gnss.synchronization.aligner import align_observations
from gnss.error_engine.error_calculator import compute_error_series
from gnss.error_engine.trend_engine import classify_trend, analyze_error_build_up
from gnss.error_engine.risk_engine import evaluate_risk, RiskLevel
from ml.datasets.timeseries_dataset import chronological_split, horizon_steps


def test_csv_loader():
    df = load_reference_dataset()
    assert not df.empty
    assert "satellite_id" in df.columns
    assert "parameter_type" in df.columns
    assert set(df["parameter_type"].unique()) == {"clock", "ephemeris"}
    sats = df["satellite_id"].unique()
    assert len(sats) >= 1
    assert "SAT-01" in sats


def test_alignment():
    df = load_reference_dataset()
    aligned = align_observations(df)
    assert not aligned.empty
    assert "quality_flag" in aligned.columns
    assert (aligned["quality_flag"] != "RAW").any()


def test_error_calculator():
    df = load_reference_dataset()
    aligned = align_observations(df)
    enriched = compute_error_series(aligned)
    assert "error_value" in enriched.columns
    assert "abs_error" in enriched.columns
    assert "rate_of_change" in enriched.columns
    assert "error_drift" in enriched.columns
    # Verify error = uploaded - modelled
    for _, row in enriched.head(10).iterrows():
        expected = row["uploaded_value"] - row["modelled_value"]
        assert abs(row["error_value"] - expected) < 1e-9


def test_trend_engine():
    # Stable series - truly flat
    stable = pd.Series([1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0])
    result = classify_trend(stable, window=10)
    assert result["trend"] == "STABLE"

    # Increasing
    inc = pd.Series([1.0, 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9])
    result = classify_trend(inc, window=10)
    assert result["trend"] == "INCREASING"

    # Oscillating
    osc = pd.Series([1.0, 1.2, 0.8, 1.2, 0.8, 1.2, 0.8, 1.2, 0.8])
    result = classify_trend(osc, window=9)
    assert result["trend"] == "OSCILLATING"


def test_risk_engine():
    # Low risk
    r = evaluate_risk("clock", 0.2, 0.3, 0.005, 0.2)
    assert r["level"] == "LOW"

    # High risk
    r = evaluate_risk("clock", 4.0, 5.0, 0.1, 2.0)
    assert r["level"] in ("HIGH", "CRITICAL")

    # Ephemeris risk
    r = evaluate_risk("ephemeris", 2.0, 3.0, 0.05, 1.0)
    assert r["level"] in ("MEDIUM", "HIGH", "CRITICAL")


def test_chronological_split():
    split = chronological_split(100)
    assert len(split.train_idx) == 70
    assert len(split.val_idx) == 15
    assert len(split.test_idx) == 15
    # Chronological
    assert split.train_idx[-1] < split.val_idx[0]
    assert split.val_idx[-1] < split.test_idx[0]


def test_horizon_steps():
    # 15-min cadence
    steps, eff = horizon_steps(15, 15)
    assert steps == 1 and eff == 15

    steps, eff = horizon_steps(30, 15)
    assert steps == 2 and eff == 30

    steps, eff = horizon_steps(5, 15)  # 5 min request on 15-min cadence
    assert steps == 1 and eff == 15


def test_persistence_model():
    from ml.models.persistence import PersistenceModel
    model = PersistenceModel()
    train = np.array([1.0, 1.1, 1.2, 1.3])
    val = np.array([1.3, 1.4, 1.5])
    model.fit(train, val)
    pred = model.predict(1.5, 15, 15)
    assert pred["prediction"] == 1.5
    assert pred["lower90"] <= pred["prediction"] <= pred["upper90"]


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
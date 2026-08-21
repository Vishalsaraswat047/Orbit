"""Forecast service: trains and caches ML models per satellite+parameter,
serves forecast predictions with intervals, and validation records.
"""
from __future__ import annotations

import pandas as pd

from ml.training.trainers import run_forecast_experiment, select_best_model
from ml.models import get_model, MODEL_ORDER
from ml.datasets.timeseries_dataset import cadence_minutes


class ForecastService:
    def __init__(self, history: int = 24) -> None:
        self.history = history
        self._cache: dict[str, dict] = {}

    def _key(self, sat: str, ptype: str) -> str:
        return f"{sat}:{ptype}"

    def _get_data(self) -> pd.DataFrame:
        from backend.services.data_service import load_all_enriched
        return load_all_enriched()

    def train_all(self) -> dict[str, dict]:
        """Train models for all satellite/parameter combinations."""
        df = self._get_data()
        if df.empty:
            return {}
        results = {}
        for sat in df["satellite_id"].unique():
            for ptype in df[df["satellite_id"] == sat]["parameter_type"].unique():
                k = self._key(sat, ptype)
                res = run_forecast_experiment(df, sat, ptype, history=self.history)
                best = select_best_model(res.metrics_by_model_horizon, "mae")
                self._cache[k] = {"result": res, "models": {}, "best": best}
                results[k] = {
                    "satellite": sat,
                    "parameter_type": ptype,
                    "metrics": res.metrics_by_model_horizon,
                    "best_model_per_horizon": best,
                }
        return results

    def _ensure_trained(self, sat: str, ptype: str) -> None:
        k = self._key(sat, ptype)
        if k not in self._cache:
            self.train_all()

    def forecast(
        self,
        sat: str,
        ptype: str,
        model_name: str = "Transformer",
        horizon_minutes: int = 30,
    ) -> dict:
        """Return forecast for the most recent epoch with full context."""
        self._ensure_trained(sat, ptype)
        df = self._get_data()
        sub = df[(df["satellite_id"] == sat) & (df["parameter_type"] == ptype)].sort_values("timestamp")
        if sub.empty:
            return {"error": "no data"}
        errors = (sub["uploaded_value"] - sub["modelled_value"]).to_numpy()
        if len(errors) < self.history:
            return {"error": "insufficient history"}

        m = get_model(model_name)
        if model_name == "Persistence":
            m.fit(errors[:-10], errors[-10:])  # small calibrate
            pred = m.predict(float(errors[-1]), horizon_minutes, cadence_minutes(sub["timestamp"]))
            return self._format_forecast(pred, sat, ptype, model_name, horizon_minutes)
        else:
            from ml.models import get_model as gm
            m = gm(model_name)
            m.fit(errors[:-10], errors[-10:], self.history, cadence=cadence_minutes(sub["timestamp"]))
            pred = m.predict(errors)
            steps = [s for s in pred.keys() if s > 0]
            if not steps:
                return {"error": "no steps"}
            # Pick closest horizon step
            target_steps = _horizon_steps(horizon_minutes, cadence_minutes(sub["timestamp"]))[0]
            step = min(steps, key=lambda s: abs(s - target_steps))
            p = pred.get(step, {})
            return self._format_forecast(p, sat, ptype, model_name, horizon_minutes, step)

    def _format_forecast(self, p: dict, sat: str, ptype: str, model: str, h_min: int, steps: int | None = None) -> dict:
        from backend.services.data_service import load_all_enriched
        df = load_all_enriched()
        sub = df[(df["satellite_id"] == sat) & (df["parameter_type"] == ptype)].sort_values("timestamp")
        cad = cadence_minutes(sub["timestamp"])
        _, eff = _horizon_steps(h_min, cad)
        return {
            "satellite_id": sat,
            "parameter_type": ptype,
            "model": model,
            "horizon_minutes": h_min,
            "effective_horizon_minutes": eff,
            "steps_ahead": steps,
            "current_error": float((sub["uploaded_value"] - sub["modelled_value"]).iloc[-1]),
            "prediction": p.get("prediction"),
            "lower90": p.get("lower90"),
            "upper90": p.get("upper90"),
        }

    def validation_records(self, sat: str, ptype: str, horizon_minutes: int) -> dict:
        """Prediction-vs-actual records for the test set."""
        self._ensure_trained(sat, ptype)
        k = self._key(sat, ptype)
        res = self._cache.get(k, {}).get("result")
        if not res:
            return {"error": "not trained"}
        recs = [r for r in res.records if r.horizon_minutes == horizon_minutes]
        return {
            "satellite_id": sat,
            "parameter_type": ptype,
            "horizon_minutes": horizon_minutes,
            "records": [
                {
                    "timestamp": r.timestamp,
                    "actual": r.actual,
                    "predicted": r.predicted,
                    "lower90": r.lower90,
                    "upper90": r.upper90,
                    "model": r.model,
                }
                for r in recs
            ],
        }

    def forecast_lab_compare(self, sat: str, ptype: str, horizon_minutes: int) -> dict:
        """Model comparison metrics for Forecast Lab UI."""
        self._ensure_trained(sat, ptype)
        k = self._key(sat, ptype)
        res = self._cache.get(k, {}).get("result")
        if not res:
            return {"error": "not trained"}
        metrics = res.metrics_by_model_horizon
        best = select_best_model(metrics, "mae")
        return {
            "satellite_id": sat,
            "parameter_type": ptype,
            "horizon_minutes": horizon_minutes,
            "metrics": metrics,
            "best_model": best.get(horizon_minutes),
        }


def _horizon_steps(minutes: int, cadence: int) -> tuple[int, int]:
    from ml.datasets.timeseries_dataset import horizon_steps
    return horizon_steps(minutes, cadence)
"""XGBoost model (spec section 11, Model 2).

Learns from historical error features (lags, rolling statistics,
derivatives). One quantile model per horizon step (alpha = 0.05, 0.50,
0.95) using the quantile regression objective - this provides genuine
prediction intervals (spec section 16) instead of a single point.
"""
from __future__ import annotations

import numpy as np
import xgboost as xgb

QUANTILES = (0.05, 0.50, 0.95)


class XGBoostModel:
    name = "XGBoost"

    def __init__(self) -> None:
        self.models: dict[int, dict[float, xgb.XGBRegressor]] = {}
        self.trained_steps: list[int] = []

    def fit(self, X_train, y_by_steps: dict[int, np.ndarray],
            steps_list: list[int]) -> "XGBoostModel":
        X_np = X_train.to_numpy() if hasattr(X_train, "to_numpy") else np.asarray(X_train)
        for s in steps_list:
            y = y_by_steps[s]
            valid = np.isfinite(y) & np.isfinite(X_np[:, 0])
            if valid.sum() < 20:
                continue
            quantile_models: dict[float, xgb.XGBRegressor] = {}
            for q in QUANTILES:
                model = xgb.XGBRegressor(
                    objective="reg:quantileerror",
                    quantile_alpha=q,
                    n_estimators=120,
                    max_depth=4,
                    learning_rate=0.08,
                    subsample=0.9,
                    colsample_bytree=0.9,
                    random_state=42,
                    n_jobs=1,
                )
                model.fit(X_train[valid], y[valid])
                quantile_models[q] = model
            self.models[s] = quantile_models
            self.trained_steps.append(s)
        return self

    def predict(self, X, steps_list: list[int], cadence: int = 15) -> dict[int, dict]:
        """Predict (q05, q50, q95) for each horizon step."""
        X_np = X.to_numpy() if hasattr(X, "to_numpy") else np.asarray(X)
        out: dict[int, dict] = {}
        for s in steps_list:
            qm = self.models.get(s)
            if qm is None:
                continue
            out[s] = {
                "prediction": float(np.clip(qm[0.50].predict(X_np)[0], 0.0, None)),
                "lower90": float(np.clip(qm[0.05].predict(X_np)[0], 0.0, None)),
                "upper90": float(np.clip(qm[0.95].predict(X_np)[0], 0.0, None)),
            }
        return out
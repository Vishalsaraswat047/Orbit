"""Persistence baseline model (spec section 11, Model 1).

    E_hat(t + h) = E(t)

The best error forecast is the current error; every other model must beat
this baseline. Uncertainty is derived from the residual distribution of
1-step persistence on the validation window (normal approximation).
"""
from __future__ import annotations

import numpy as np

from ml.datasets.timeseries_dataset import horizon_steps

Z90 = 1.6448536269514722


class PersistenceModel:
    name = "Persistence"

    def __init__(self) -> None:
        self.sigma: float = 0.0

    def fit(self, train_errors: np.ndarray, val_errors: np.ndarray) -> "PersistenceModel":
        """Calibrate the residual scale from validation 1-step errors."""
        residuals = np.diff(val_errors) if len(val_errors) > 1 else np.array([0.0])
        self.sigma = float(np.std(residuals, ddof=0)) if len(residuals) else 0.0
        return self

    def predict(self, current_error: float, horizon_minutes: int, cadence: int = 15) -> dict:
        """Predict future error with a 90% interval."""
        steps, effective_horizon = horizon_steps(horizon_minutes, cadence)
        spread = Z90 * self.sigma * np.sqrt(steps)
        return {
            "prediction": float(current_error),
            "lower90": float(current_error - spread),
            "upper90": float(current_error + spread),
            "steps_ahead": int(steps),
            "effective_horizon_minutes": int(effective_horizon),
        }
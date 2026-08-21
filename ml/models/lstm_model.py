"""LSTM model (spec section 11, Model 3).

One LSTM per horizon step, each with a quantile head. Trained with pinball loss.
"""
from __future__ import annotations

import numpy as np
import torch
import torch.nn as nn

from ml.models.pytorch_utils import fit_quantile_model, predict_quantiles, QUANTILES


class LSTMForecaster(nn.Module):
    """Single-horizon LSTM forecaster with quantile head."""
    def __init__(self, input_size: int, hidden_size: int = 32, n_quantiles: int = len(QUANTILES)) -> None:
        super().__init__()
        self.lstm = nn.LSTM(input_size, 32, 1, batch_first=True)
        self.head = nn.Linear(32, n_quantiles)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        _, (h_n, _) = self.lstm(x)
        return self.head(h_n[-1])


class LSTMModel:
    name = "LSTM"

    def __init__(self) -> None:
        self.models: dict[int, LSTMForecaster] = {}
        self.scaler_mean: float = 0.0
        self.scaler_std: float = 1.0
        self.history: int = 24
        self.steps_list: list[int] = []
        self.cadence: int = 15

    def fit(
        self,
        train_errors: np.ndarray,
        val_errors: np.ndarray,
        history: int = 24,
        steps_list: list[int] | None = None,
        cadence: int = 15,
    ) -> "LSTMModel":
        self.history = history
        self.cadence = cadence
        steps_list = steps_list or [1, 2, 4]
        self.steps_list = steps_list

        self.scaler_mean = float(np.mean(train_errors))
        self.scaler_std = float(np.std(train_errors, ddof=0)) or 1.0
        train_n = (train_errors - self.scaler_mean) / self.scaler_std
        val_n = (val_errors - self.scaler_mean) / self.scaler_std

        # Train one model per horizon step
        for s in steps_list:
            X_train, y_train = self._build_windows(train_n, s)
            X_val, y_val = self._build_windows(val_n, s)
            if len(X_train) == 0:
                continue

            X_t = torch.from_numpy(X_train).float().unsqueeze(-1)
            y_t = torch.from_numpy(y_train).float()
            X_v = torch.from_numpy(X_val).float().unsqueeze(-1)
            y_v = torch.from_numpy(y_val).float()

            model = LSTMForecaster(input_size=1, hidden_size=32)
            from ml.models.pytorch_utils import fit_quantile_model
            fit_quantile_model(model, X_t, y_t, X_v, y_v, epochs=60, lr=1e-3, patience=12, batch_size=32)
            self.models[s] = model

        return self

    def _build_windows(self, errors: np.ndarray, step: int) -> tuple[np.ndarray, np.ndarray]:
        X, Y = [], []
        for i in range(self.history - 1, len(errors)):
            idx = i + step
            if idx >= len(errors):
                continue
            X.append(errors[i - self.history + 1: i + 1])
            Y.append(errors[idx])
        return np.array(X, dtype=float), np.array(Y, dtype=float)

    def predict(self, recent_errors: np.ndarray) -> dict[int, dict]:
        if not self.models or len(recent_errors) < self.history:
            return {}
        recent = recent_errors[-self.history:]
        x = (recent - self.scaler_mean) / self.scaler_std
        X_t = torch.from_numpy(x).float().unsqueeze(0).unsqueeze(-1)
        result: dict[int, dict] = {}
        for s, model in self.models.items():
            out = predict_quantiles(model, X_t)  # [Q, 1]
            out = out.squeeze(1) * self.scaler_std + self.scaler_mean
            result[s] = {
                "prediction": float(max(0.0, out[1])),
                "lower90": float(max(0.0, out[0])),
                "upper90": float(max(0.0, out[2])),
            }
        return result
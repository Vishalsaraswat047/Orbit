"""Shared PyTorch helpers: quantile pinball loss, early stopping, and a
small deterministic training loop suitable for CPU training on the
reference dataset."""
from __future__ import annotations

import numpy as np
import torch
import torch.nn as nn

QUANTILES = (0.05, 0.50, 0.95)


def pinball_loss(pred: torch.Tensor, target: torch.Tensor, quantiles: tuple[float, ...]) -> torch.Tensor:
    """Multi-quantile pinball loss. pred: [N, n_quantiles], target: [N]."""
    diff = target.unsqueeze(1) - pred  # [N, Q]
    losses = []
    for i, q in enumerate(quantiles):
        d = diff[:, i]
        losses.append(torch.where(d >= 0, q * d, (q - 1.0) * d))
    return torch.stack(losses).mean()


def fit_quantile_model(
    model: nn.Module,
    X_train: torch.Tensor,
    y_train: torch.Tensor,
    X_val: torch.Tensor,
    y_val: torch.Tensor,
    epochs: int = 80,
    lr: float = 1e-3,
    patience: int = 12,
    batch_size: int = 32,
    seed: int = 42,
) -> nn.Module:
    """Train a quantile-head model with early stopping on validation loss."""
    torch.manual_seed(seed)
    np.random.seed(seed)
    optimizer = torch.optim.Adam(model.parameters(), lr=lr)
    n = len(X_train)
    best_loss = float("inf")
    best_state = {k: v.clone() for k, v in model.state_dict().items()}
    no_improve = 0

    for epoch in range(epochs):
        model.train()
        perm = torch.randperm(n)
        epoch_loss = 0.0
        n_batches = 0
        for i in range(0, n, batch_size):
            idx = perm[i:i + batch_size]
            optimizer.zero_grad()
            out = model(X_train[idx])
            loss = pinball_loss(out, y_train[idx], QUANTILES)
            loss.backward()
            optimizer.step()
            epoch_loss += float(loss.item())
            n_batches += 1
        model.eval()
        with torch.no_grad():
            val_loss = float(pinball_loss(model(X_val), y_val, QUANTILES).item())
        if val_loss < best_loss - 1e-5:
            best_loss = val_loss
            best_state = {k: v.clone() for k, v in model.state_dict().items()}
            no_improve = 0
        else:
            no_improve += 1
            if no_improve >= patience:
                break

    model.load_state_dict(best_state)
    return model


def predict_quantiles(model: nn.Module, X: torch.Tensor) -> np.ndarray:
    """Returns [n_quantiles, n_samples] predictions on the ORIGINAL scale."""
    model.eval()
    with torch.no_grad():
        out = model(X).numpy()  # [N, Q]
    return out.T  # [Q, N]
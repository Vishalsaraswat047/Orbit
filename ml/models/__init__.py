"""ML model registry and factory."""
from __future__ import annotations

from ml.models.persistence import PersistenceModel
from ml.models.xgboost_model import XGBoostModel
from ml.models.lstm_model import LSTMModel
from ml.models.transformer_model import TransformerModel

MODEL_CLASSES = {
    "Persistence": PersistenceModel,
    "XGBoost": XGBoostModel,
    "LSTM": LSTMModel,
    "Transformer": TransformerModel,
}

MODEL_ORDER = ["Persistence", "XGBoost", "LSTM", "Transformer"]


def get_model(name: str):
    if name not in MODEL_CLASSES:
        raise ValueError(f"Unknown model: {name}. Available: {list(MODEL_CLASSES)}")
    return MODEL_CLASSES[name]()
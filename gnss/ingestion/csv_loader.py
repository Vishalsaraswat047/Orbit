"""CSV ingestion for the reference dataset format."""
from __future__ import annotations

from pathlib import Path

import pandas as pd

from gnss.ingestion.source_adapter import ReferenceCsvAdapter, SCHEMA_COLUMNS


def load_reference_dataset(path: str | Path | None = None) -> pd.DataFrame:
    """Load the reference CSV into the standard internal schema.

    Defaults to data/raw/reference_dataset.csv. The seed sample
    (mock_seed.csv) can be loaded by passing its path directly.
    """
    if path is None:
        path = Path(__file__).resolve().parent.parent.parent / "data" / "raw" / "reference_dataset.csv"
    adapter = ReferenceCsvAdapter()
    df = adapter.load(str(path))
    return df.sort_values(["satellite_id", "timestamp"]).reset_index(drop=True)


def load_seed_dataset() -> pd.DataFrame:
    """Load only the owner-provided mock sample (5 rows, SAT-01)."""
    path = Path(__file__).resolve().parent.parent.parent / "data" / "raw" / "mock_seed.csv"
    return load_reference_dataset(path)
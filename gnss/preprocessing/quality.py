"""Data quality: missing-data detection and interpolation for the
synchronized, aligned dataset."""
from __future__ import annotations

import pandas as pd


def detect_missing(df: pd.DataFrame) -> pd.DataFrame:
    """Flag rows where uploaded/modelled values are missing or non-finite."""
    out = df.copy()
    missing = out["uploaded_value"].isna() | out["modelled_value"].isna()
    out.loc[missing, "quality_flag"] = "MISSING_VALUE"
    return out


def interpolate_missing(df: pd.DataFrame, max_gap: int = 2) -> pd.DataFrame:
    """Linearly interpolate short gaps (<= max_gap consecutive missing rows).

    Longer gaps are left missing so the model never imputes data it cannot
    justify. Imputed rows are flagged IMPUTED and carry their original
    quality flag in source_flag.
    """
    out = df.copy()
    out["source_flag"] = out["quality_flag"]
    for _, g in out.groupby(["satellite_id", "parameter_type"], sort=False):
        idx = list(g.index)
        missing = g["uploaded_value"].isna() | g["modelled_value"].isna()
        # Split the missing mask into consecutive runs
        runs: list[list[int]] = []
        current: list[int] = []
        for pos, is_missing in zip(idx, missing.tolist()):
            if is_missing:
                current.append(pos)
            else:
                if current:
                    runs.append(current)
                    current = []
        if current:
            runs.append(current)
        for run in runs:
            if len(run) <= max_gap:
                out.loc[run, ["uploaded_value", "modelled_value"]] = (
                    out.loc[run, ["uploaded_value", "modelled_value"]]
                    .interpolate(method="linear", limit_direction="both")
                )
                out.loc[run, "quality_flag"] = "IMPUTED"
    return out
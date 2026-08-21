"""Data synchronization: uploaded and modelled values must refer to the
same satellite and the same epoch before any error is computed
(spec section 7).

Pipeline: satellite matching -> timestamp matching -> time-system
normalization -> missing-data detection -> quality checks -> aligned dataset.
"""
from __future__ import annotations

import numpy as np
import pandas as pd

from gnss.ingestion.source_adapter import SCHEMA_COLUMNS


def align_observations(df: pd.DataFrame) -> pd.DataFrame:
    """Align raw observations into a clean per-satellite time series.

    * Satellite matching: rows are grouped by satellite_id.
    * Timestamp matching: duplicate timestamps per satellite are resolved
      (keep first, flag duplicates).
    * Time-system normalization: timestamps are converted to UTC ISO strings
      (already UTC for reference data).
    * Missing-data detection: gaps and missing uploaded/modelled values are
      detected and flagged; short gaps are linearly imputed and flagged.
    * Quality checks: non-finite / out-of-order values are flagged.
    """
    if df.empty:
        return pd.DataFrame(columns=SCHEMA_COLUMNS + ["imputed"])

    out: list[pd.DataFrame] = []
    for sat_id, group in df.groupby("satellite_id", sort=False):
        g = group.copy()
        g["timestamp"] = pd.to_datetime(g["timestamp"], utc=True)
        g = g.sort_values("timestamp").reset_index(drop=True)

        for ptype in ("clock", "ephemeris"):
            sub = g[g["parameter_type"] == ptype].copy()
            if sub.empty:
                continue
            sub = _flag_duplicates(sub)
            sub = _detect_gaps(sub)
            sub = _impute_short_gaps(sub)
            sub = _quality_checks(sub)
            out.append(sub)

    if not out:
        return pd.DataFrame(columns=SCHEMA_COLUMNS + ["imputed"])
    aligned = pd.concat(out, ignore_index=True).sort_values(
        ["satellite_id", "timestamp", "parameter_type"]
    ).reset_index(drop=True)
    aligned["timestamp"] = aligned["timestamp"].dt.strftime("%Y-%m-%dT%H:%M:%S+00:00")
    return aligned


def _flag_duplicates(sub: pd.DataFrame) -> pd.DataFrame:
    dup = sub["timestamp"].duplicated(keep="first")
    sub = sub.copy()
    sub.loc[dup, "quality_flag"] = "DUPLICATE_TIMESTAMP"
    return sub[~dup]


def _detect_gaps(sub: pd.DataFrame) -> pd.DataFrame:
    sub = sub.copy()
    if len(sub) < 2:
        return sub
    dt = sub["timestamp"].diff().dt.total_seconds()
    median_dt = np.nanmedian(dt.iloc[1:]) if len(dt) > 1 else 900.0
    if not np.isfinite(median_dt) or median_dt <= 0:
        median_dt = 900.0
    gap = dt > 3.0 * median_dt
    sub.loc[gap, "quality_flag"] = "GAP_AFTER"
    return sub


def _impute_short_gaps(sub: pd.DataFrame) -> pd.DataFrame:
    """Linearly impute up to 2 consecutive missing epochs; flag as IMPUTED."""
    sub = sub.copy()
    missing = sub["uploaded_value"].isna() | sub["modelled_value"].isna()
    if missing.any():
        # Only impute runs of <= 2 missing rows
        runs: list[int] = []
        run_len = 0
        for m in missing:
            if m:
                run_len += 1
            else:
                if 0 < run_len <= 2:
                    runs.extend([1] * run_len)
                run_len = 0
        if 0 < run_len <= 2:
            runs.extend([1] * run_len)
        idx = sub.index[missing].tolist()
        imputable = [i for i, ok in zip(idx, runs) if ok]
        if imputable:
            sub.loc[imputable, "uploaded_value"] = (
                sub["uploaded_value"].interpolate(method="linear", limit_direction="both")
            )
            sub.loc[imputable, "modelled_value"] = (
                sub["modelled_value"].interpolate(method="linear", limit_direction="both")
            )
            sub.loc[imputable, "quality_flag"] = "IMPUTED"
    return sub


def _quality_checks(sub: pd.DataFrame) -> pd.DataFrame:
    sub = sub.copy()
    for col in ("uploaded_value", "modelled_value"):
        bad = ~np.isfinite(sub[col])
        sub.loc[bad, "quality_flag"] = "INVALID_VALUE"
    out_of_order = sub["uploaded_value"].diff() < 0  # uploaded values must be monotone-ish
    out_of_order = out_of_order.fillna(False)
    sub.loc[out_of_order, "quality_flag"] = "OUT_OF_ORDER"
    sub.loc[sub["quality_flag"].eq("RAW"), "quality_flag"] = "VALID"
    return sub


def summarize_alignment(df: pd.DataFrame) -> dict:
    """Return a human-readable alignment report."""
    return {
        "total_rows": int(len(df)),
        "satellites": sorted(df["satellite_id"].unique().tolist()),
        "clock_rows": int((df["parameter_type"] == "clock").sum()),
        "ephemeris_rows": int((df["parameter_type"] == "ephemeris").sum()),
        "quality_counts": df["quality_flag"].value_counts().to_dict(),
        "time_span_hours": _time_span_hours(df),
    }


def _time_span_hours(df: pd.DataFrame) -> float | None:
    if df.empty:
        return None
    ts = pd.to_datetime(df["timestamp"], utc=True)
    return round(float((ts.max() - ts.min()).total_seconds() / 3600.0), 2)
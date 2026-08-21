"""Source adapters for satellite parameter data.

PS-117 requires separating UPLOADED vs MODELLED parameter values and
computing their error. This module defines a configurable adapter interface
(spec section 24) so that a real operational source (e.g. ISRO-provided
uploaded/modelled parameters, or IGS precise products) can be connected
without rebuilding the system.

NOTE: IGS precise orbit/clock products are a REFERENCE source for validation
studies, NOT a substitute for ISRO's operational uploaded-vs-modelled
parameters. The adapter only maps external formats into the standard
internal schema; the semantics of "uploaded" vs "modelled" must be supplied
by the data source definition.
"""
from __future__ import annotations

from abc import ABC, abstractmethod
from typing import Any

import pandas as pd

# Standard internal schema columns (spec section 6)
SCHEMA_COLUMNS = [
    "timestamp", "satellite_id", "constellation", "parameter_type",
    "parameter_name", "uploaded_value", "modelled_value", "error_value",
    "quality_flag", "source",
]


class SourceAdapter(ABC):
    """Base adapter: external data source -> standard internal schema."""

    name: str = ""
    description: str = ""
    supported_files: list[str] = []

    @abstractmethod
    def load(self, path: str | list[str]) -> pd.DataFrame:
        """Load raw files into a standard-schema DataFrame.

        Columns: timestamp (ISO), satellite_id, constellation,
        parameter_type (clock|ephemeris), parameter_name,
        uploaded_value, modelled_value, error_value (may be NaN if the
        source provides only one side), quality_flag, source.
        """


class ReferenceCsvAdapter(SourceAdapter):
    """Adapter for the project's reference CSV format.

    Parses the owner-provided mock table format:
        Time, Satellite,
        Clock Uploaded (ns), Clock Modelled (ns), Clock Error (ns),
        Ephemeris Uploaded (m), Ephemeris Modelled (m), Ephemeris Error (m)

    Time is expressed as "Day N HH:MM" relative to REFERENCE_EPOCH
    (2026-01-01 00:00 UTC). The error columns are recomputed by the error
    engine from uploaded - modelled; values in the file are used as a
    consistency check only.
    """

    name = "reference-csv"
    description = "Reference/prototype CSV (uploaded vs modelled parameters)"
    supported_files = ["*.csv"]

    REFERENCE_EPOCH = pd.Timestamp("2026-01-01 00:00:00", tz="UTC")

    def load(self, path: str | list[str]) -> pd.DataFrame:
        files = [path] if isinstance(path, str) else list(path)
        frames: list[pd.DataFrame] = []
        for file in files:
            raw = pd.read_csv(file)
            frames.append(self._parse(raw, str(file)))
        if not frames:
            return pd.DataFrame(columns=SCHEMA_COLUMNS)
        return pd.concat(frames, ignore_index=True)

    def _parse(self, raw: pd.DataFrame, source: str) -> pd.DataFrame:
        rows: list[dict[str, Any]] = []
        for r in raw.to_dict("records"):
            ts = self._parse_time(str(r["Time"]), str(r["Satellite"]))
            rows.append(dict(
                timestamp=ts, satellite_id=str(r["Satellite"]).strip(),
                constellation="GPS", parameter_type="clock",
                parameter_name="clock_bias", uploaded_value=float(r["Clock Uploaded (ns)"]),
                modelled_value=float(r["Clock Modelled (ns)"]),
                error_value=float(r["Clock Error (ns)"]), quality_flag="RAW",
                source=source,
            ))
            rows.append(dict(
                timestamp=ts, satellite_id=str(r["Satellite"]).strip(),
                constellation="GPS", parameter_type="ephemeris",
                parameter_name="semi_major_axis", uploaded_value=float(r["Ephemeris Uploaded (m)"]),
                modelled_value=float(r["Ephemeris Modelled (m)"]),
                error_value=float(r["Ephemeris Error (m)"]), quality_flag="RAW",
                source=source,
            ))
        df = pd.DataFrame(rows, columns=SCHEMA_COLUMNS)
        return df

    @classmethod
    def _parse_time(cls, value: str, satellite_id: str) -> str:
        import re

        m = re.match(r"Day\s+(\d+)\s+(\d{2}):(\d{2})", value.strip())
        if not m:
            raise ValueError(f"Unparsable time value '{value}' for {satellite_id}")
        day, hour, minute = int(m.group(1)), int(m.group(2)), int(m.group(3))
        ts = cls.REFERENCE_EPOCH + pd.Timedelta(days=day - 1, hours=hour, minutes=minute)
        return ts.isoformat()


class IgsProductsAdapter(SourceAdapter):
    """Placeholder adapter for IGS precise orbit/clock products.

    IGS SP3 (positions) and CLK (clock) files can be mapped to the standard
    schema as a REFERENCE (modelled) source. A production deployment would
    pair them with the operational broadcast/uploaded parameters to compute
    genuine uploaded-vs-modelled errors. Not yet wired - kept as an explicit
    extension point so real data can be connected later without rebuilding
    the pipeline.
    """

    name = "igs-products"
    description = "IGS precise orbit/clock products (reference source adapter, not yet wired)"
    supported_files = ["*.sp3", "*.clk", "*.gz"]
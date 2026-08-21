"""Data service: ingestion, SQLite storage, and cached access to the
aligned, enriched error dataset."""
from __future__ import annotations

import os
from pathlib import Path

import pandas as pd
from sqlalchemy import (
    Column, String, Float, DateTime, Integer, Text, create_engine, select
)
from sqlalchemy.orm import declarative_base, sessionmaker

from gnss.ingestion.csv_loader import load_reference_dataset
from gnss.synchronization.aligner import align_observations, summarize_alignment
from gnss.error_engine.error_calculator import compute_error_series

Base = declarative_base()


class Observation(Base):
    __tablename__ = "observations"
    id = Column(Integer, primary_key=True, autoincrement=True)
    timestamp = Column(DateTime(timezone=True), nullable=False, index=True)
    satellite_id = Column(String(32), nullable=False, index=True)
    constellation = Column(String(16), default="GPS")
    parameter_type = Column(String(16), nullable=False)  # clock, ephemeris
    parameter_name = Column(String(32))
    uploaded_value = Column(Float)
    modelled_value = Column(Float)
    error_value = Column(Float)
    abs_error = Column(Float)
    quality_flag = Column(String(32), default="VALID")
    source = Column(Text)
    created_at = Column(DateTime(timezone=True))


def get_db_url() -> str:
    return os.getenv("DATABASE_URL", "sqlite:///data/gnss_predict.db")


engine = create_engine(get_db_url(), future=True, echo=False)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)


def init_db() -> None:
    Base.metadata.create_all(engine)


def ingest_and_store() -> dict:
    """Load reference CSV, align, enrich with errors, store in DB."""
    raw = load_reference_dataset()
    aligned = align_observations(raw)
    enriched = compute_error_series(aligned)
    enriched["abs_error"] = enriched["error_value"].abs()

    with SessionLocal() as session:
        session.query(Observation).delete()
        rows = []
        for _, r in enriched.iterrows():
            rows.append(Observation(
                timestamp=pd.to_datetime(r["timestamp"], utc=True),
                satellite_id=r["satellite_id"],
                constellation=r["constellation"],
                parameter_type=r["parameter_type"],
                parameter_name=r.get("parameter_name"),
                uploaded_value=float(r["uploaded_value"]) if pd.notna(r["uploaded_value"]) else None,
                modelled_value=float(r["modelled_value"]) if pd.notna(r["modelled_value"]) else None,
                error_value=float(r["error_value"]) if pd.notna(r["error_value"]) else None,
                abs_error=float(r["abs_error"]) if pd.notna(r["abs_error"]) else None,
                quality_flag=r["quality_flag"],
                source=r["source"],
            ))
        session.bulk_save_objects(rows)
        session.commit()
        return summarize_alignment(aligned)


def load_all_enriched() -> pd.DataFrame:
    """Load the full enriched dataset from DB as a DataFrame."""
    with SessionLocal() as session:
        stmt = select(Observation).order_by(Observation.satellite_id, Observation.timestamp)
        df = pd.read_sql(stmt, session.bind)
    if df.empty:
        return pd.DataFrame()
    df["timestamp"] = pd.to_datetime(df["timestamp"], utc=True)
    return df


def get_satellite_summary(sat_id: str | None = None) -> list[dict]:
    """Current error, trend, risk for each satellite (for dashboard)."""
    from gnss.error_engine.trend_engine import analyze_error_build_up
    from gnss.error_engine.risk_engine import evaluate_risk

    df = load_all_enriched()
    if df.empty:
        return []
    out = []
    for sat, g in df.groupby("satellite_id"):
        if sat_id and sat != sat_id:
            continue
        for ptype, sub in g.groupby("parameter_type"):
            sub = sub.sort_values("timestamp")
            recent = sub.tail(1).iloc[0]
            trend = analyze_error_build_up(sub)
            stats = trend["stats"]
            pred = stats.get("current", 0.0) * 1.1  # placeholder
            risk = evaluate_risk(ptype, stats["current"] or 0.0, pred, trend["trend_slope_per_epoch"] or 0.0, 0.5)
            out.append({
                "satellite_id": sat,
                "constellation": recent["constellation"],
                "parameter_type": ptype,
                "current_error": stats["current"],
                "abs_error": stats["max"],
                "trend": trend["trend"],
                "trend_arrow": trend["trend_arrow"],
                "risk_level": risk["level"],
                "risk_score": risk["score"],
                "risk_reasons": risk["reasons"],
            })
    return out


def get_history(sat_id: str, parameter_type: str, hours: int = 72) -> pd.DataFrame:
    """Return error history for a satellite/parameter within the last N hours."""
    df = load_all_enriched()
    if df.empty:
        return pd.DataFrame()
    cutoff = pd.Timestamp.now(tz="UTC") - pd.Timedelta(hours=hours)
    sub = df[
        (df["satellite_id"] == sat_id) &
        (df["parameter_type"] == parameter_type) &
        (df["timestamp"] >= cutoff)
    ].sort_values("timestamp")
    return sub


def get_satellites() -> list[str]:
    df = load_all_enriched()
    return sorted(df["satellite_id"].unique().tolist()) if not df.empty else []


def get_parameter_types(sat_id: str) -> list[str]:
    df = load_all_enriched()
    if df.empty:
        return []
    sub = df[df["satellite_id"] == sat_id]
    return sorted(sub["parameter_type"].unique().tolist())
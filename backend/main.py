"""FastAPI application — GNSS-PREDICT backend.

Endpoints:
- /api/health
- /api/satellites
- /api/satellites/{id}/history
- /api/satellites/{id}/forecast
- /api/satellites/{id}/validation
- /api/forecast-lab/compare
- /api/ingest (POST)
- /api/trend, /api/risk-config
"""
from __future__ import annotations

import os
from pathlib import Path

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from backend.services.data_service import (
    get_satellite_summary, get_history, get_satellites, get_parameter_types,
    init_db, ingest_and_store, load_all_enriched,
)
from backend.services.forecast_service import ForecastService
from gnss.error_engine.risk_engine import default_risk_thresholds

app = FastAPI(title="GNSS-PREDICT", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

forecast_svc = ForecastService()


@app.on_event("startup")
async def startup() -> None:
    init_db()
    df = load_all_enriched()
    if df.empty:
        ingest_and_store()
    # Skip pre-training; train lazily on first request
    pass


# Serve static assets
FRONTEND_DIST = Path(__file__).resolve().parent.parent / "frontend" / "dist"
if FRONTEND_DIST.exists():
    app.mount("/assets", StaticFiles(directory=FRONTEND_DIST / "assets"), name="assets")


@app.get("/api/health")
async def health() -> dict:
    df = load_all_enriched()
    return {
        "status": "OPERATIONAL",
        "system": "GNSS-PREDICT",
        "active_satellites": len(get_satellites()),
        "total_observations": len(df) // 2,
        "db_url": os.getenv("DATABASE_URL", "sqlite:///data/gnss_predict.db"),
    }


@app.get("/api/satellites")
async def list_satellites() -> dict:
    summaries = get_satellite_summary()
    return {"satellites": summaries, "total_count": len(summaries)}


@app.get("/api/satellites/{sat_id}/history")
async def satellite_history(
    sat_id: str,
    parameter_type: str = Query("clock", enum=["clock", "ephemeris"]),
    hours: int = 72,
) -> dict:
    df = get_history(sat_id, parameter_type, hours)
    if df.empty:
        raise HTTPException(404, f"No history for {sat_id}/{parameter_type}")
    return {
        "satellite_id": sat_id,
        "parameter_type": parameter_type,
        "points": df[["timestamp", "error_value", "abs_error", "quality_flag"]].to_dict("records"),
    }


@app.get("/api/satellites/{sat_id}/forecast")
async def satellite_forecast(
    sat_id: str,
    parameter_type: str = Query("clock", enum=["clock", "ephemeris"]),
    model: str = Query("Transformer", enum=["Persistence", "XGBoost", "LSTM", "Transformer"]),
    horizon_minutes: int = 30,
) -> dict:
    result = forecast_svc.forecast(sat_id, parameter_type, model, horizon_minutes)
    if "error" in result:
        raise HTTPException(404, result["error"])
    return result


@app.get("/api/satellites/{sat_id}/validation")
async def satellite_validation(
    sat_id: str,
    parameter_type: str = Query("clock", enum=["clock", "ephemeris"]),
    horizon_minutes: int = 30,
) -> dict:
    result = forecast_svc.validation_records(sat_id, parameter_type, horizon_minutes)
    if "error" in result:
        raise HTTPException(404, result["error"])
    return result


@app.get("/api/forecast-lab/compare")
async def forecast_lab_compare(
    sat_id: str,
    parameter_type: str = Query("clock", enum=["clock", "ephemeris"]),
    horizon_minutes: int = 30,
) -> dict:
    result = forecast_svc.forecast_lab_compare(sat_id, parameter_type, horizon_minutes)
    if "error" in result:
        raise HTTPException(404, result["error"])
    return result


@app.get("/api/satellites/{sat_id}/parameters")
async def satellite_parameters(sat_id: str) -> dict:
    params = get_parameter_types(sat_id)
    return {"satellite_id": sat_id, "parameter_types": params}


@app.get("/api/risk-config")
async def risk_config() -> dict:
    return default_risk_thresholds()


@app.post("/api/ingest")
async def ingest_csv(csv_text: str) -> dict:
    from io import StringIO
    import pandas as pd
    from gnss.ingestion.source_adapter import ReferenceCsvAdapter
    from gnss.synchronization.aligner import align_observations
    from gnss.error_engine.error_calculator import compute_error_series
    from backend.services.data_service import SessionLocal, Observation

    adapter = ReferenceCsvAdapter()
    raw = adapter.load(StringIO(csv_text))
    aligned = align_observations(raw)
    enriched = compute_error_series(aligned)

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
    return {"status": "ingested", "rows": len(rows)}


@app.get("/api/trend/{sat_id}")
async def trend(sat_id: str, parameter_type: str = "clock") -> dict:
    from backend.services.data_service import load_all_enriched
    from gnss.error_engine.trend_engine import analyze_error_build_up
    df = load_all_enriched()
    sub = df[(df["satellite_id"] == sat_id) & (df["parameter_type"] == parameter_type)].sort_values("timestamp")
    if sub.empty:
        raise HTTPException(404, "no data")
    return analyze_error_build_up(sub)


# Catch-all for SPA - serve index.html for all non-API, non-asset paths
@app.get("/{full_path:path}")
async def spa_catch_all(full_path: str):
    index_file = FRONTEND_DIST / "index.html"
    if index_file.exists():
        return FileResponse(index_file)
    return {"detail": "Frontend not built. Run `npm run build` in frontend/."}
# GNSS-PREDICT

**AI-Powered Satellite Clock & Ephemeris Error Forecasting**

> PS-117: Develop AI/ML based models to predict time-varying patterns of the error build-up between uploaded and modelled values of both satellite clock and ephemeris parameters of navigation satellites.

## Scope Lock (Critical)

This project is **strictly focused** on the PS-117 problem statement:

> Given the historical error between uploaded and modelled clock/ephemeris parameters, learn its time-varying behaviour and predict how that error will evolve/build up in the future.

**We do NOT build:**
- ❌ Satellite arrival/pass prediction
- ❌ Generic satellite tracking / orbit visualization
- ❌ Weather / collision / launch prediction
- ❌ Navigation route planning
- ❌ Autonomous vehicle navigation
- ❌ Any feature not directly answering: "How does the uploaded-vs-modelled parameter error evolve, and can AI forecast its future build-up?"

Every component exists to serve this core pipeline:

```
Uploaded Parameters + Modelled Parameters
            ↓
      Error Calculation (E = U - M)
            ↓
    Historical Error Time Series
            ↓
      Feature Engineering
            ↓
    AI/ML Forecasting (Persistence, XGBoost, LSTM, Transformer)
            ↓
      Future Error Prediction + Uncertainty
            ↓
    Error Build-Up Trend & Risk Assessment
            ↓
           Dashboard & Validation
```

## Architecture

```
gnss-predict/
├── backend/                 # FastAPI application
│   ├── api/routes.py        # REST endpoints
│   ├── services/            # Data & Forecast services
│   └── main.py              # App entry + static file serving
├── data/
│   ├── raw/                 # Source CSVs (mock_seed.csv, reference_dataset.csv)
│   ├── processed/
│   └── reference/
├── gnss/                    # GNSS domain layer
│   ├── ingestion/           # CSV loader, source adapters (IGS stub)
│   ├── synchronization/     # Alignment: satellite match, timestamp match, gap detection
│   ├── preprocessing/       # Missing data detection & interpolation
│   └── error_engine/        # Error calc, trend engine, risk engine
├── ml/                      # Machine Learning layer
│   ├── preprocessing/       # Feature engineering (lags, rolling, derivatives)
│   ├── datasets/            # Chronological train/val/test split, supervised windows
│   ├── models/              # Persistence, XGBoost (quantile), LSTM, Transformer (quantile head)
│   ├── training/            # Experiment runner, chronological evaluation
│   └── evaluation/          # MAE, RMSE, bias, interval coverage
├── frontend/                # React + TypeScript + Vite + Tailwind + ECharts
│   ├── src/components/      # Dashboard, Explorer, Forecast Lab, Prediction vs Actual, Ingestion
│   └── src/components/charts/ErrorForecastChart.tsx
├── scripts/                 # Reference dataset generator
├── tests/                   # Unit tests
├── notebooks/               # EDA notebooks
├── requirements.txt
└── README.md
```

## Data Schema (Spec §6)

Each observation in the standard internal schema:

| Column | Type | Description |
|--------|------|-------------|
| `timestamp` | ISO datetime (UTC) | Epoch of the observation |
| `satellite_id` | string | e.g., `SAT-01` |
| `constellation` | string | `GPS` (prototype) |
| `parameter_type` | string | `clock` \| `ephemeris` |
| `parameter_name` | string | `clock_bias` \| `semi_major_axis` |
| `uploaded_value` | float | Operational/uploaded parameter |
| `modelled_value` | float | Model-generated parameter |
| `error_value` | float | `uploaded - modelled` (sign preserved) |
| `quality_flag` | string | `VALID`, `IMPUTED`, `GAP_AFTER`, `MISSING_VALUE`, etc. |
| `source` | string | Origin file / adapter name |

## Quick Start

### Prerequisites
- Python 3.11+ (spec calls for 3.12+, 3.11 works)
- Node.js 18+ (for frontend build)
- SQLite (default) or PostgreSQL (set `DATABASE_URL`)

### Backend
```bash
cd gnss-predict
pip install -r requirements.txt
python -m uvicorn backend.main:app --host 0.0.0.0 --port 8000 --reload
```
- API docs: http://localhost:8000/docs
- Health: http://localhost:8000/api/health

### Frontend (dev)
```bash
cd gnss-predict/frontend
npm install
npm run dev
```
- App: http://localhost:3000 (proxies `/api` → backend)

### Production build
```bash
cd gnss-predict/frontend
npm run build
# The FastAPI app serves frontend/dist at /
uvicorn backend.main:app --host 0.0.0.0 --port 8000
```

## Core API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/health` | System status, satellite count |
| GET | `/api/satellites` | All satellite summaries (error, trend, risk) |
| GET | `/api/satellites/{id}/history` | Error history (hours=72) |
| GET | `/api/satellites/{id}/forecast` | Forecast with model & horizon |
| GET | `/api/satellites/{id}/validation` | Prediction-vs-actual records |
| GET | `/api/forecast-lab/compare` | Model metrics comparison |
| GET | `/api/satellites/{id}/parameters` | Available parameter types |
| POST | `/api/ingest` | Ingest reference-format CSV |
| GET | `/api/risk-config` | Documented risk thresholds |
| GET | `/api/trend/{id}` | Build-up trend analysis |

## Forecast Models (Spec §11)

| Model | Type | Uncertainty |
|-------|------|-------------|
| **Persistence** | Baseline `E(t+h)=E(t)` | Normal approx from val residuals |
| **XGBoost** | Gradient boosting, feature-based | Quantile regression (α=0.05,0.5,0.95) |
| **LSTM** | 1-layer LSTM (hidden=32) | 3-head pinball loss |
| **Transformer** | 2-layer encoder (d=32, h=4) | 3-head pinball loss |

All models output **90% prediction intervals** (lower/median/upper). Training uses **chronological split** (70/15/15) — no shuffle.

## Error Build-Up Trend Engine (Spec §17)

Classifies error series over trailing 24-epoch window (6h):

| Trend | Criteria | Arrow |
|-------|----------|-------|
| `RAPID_GROWTH` | normalized slope > 0.30 | `╱╱` |
| `INCREASING` | normalized slope > 0.05 | `╱` |
| `DECREASING` | normalized slope < −0.05 | `╲` |
| `OSCILLATING` | ≥3 sign changes in diffs | `╱╲╱` |
| `STABLE` | otherwise | `──` |

## Risk Engine (Spec §18)

Four levels: `LOW`, `MEDIUM`, `HIGH`, `CRITICAL`

Components (weighted):
- **Current error** (30%) — vs clock/ephemeris thresholds
- **Predicted error** (35%) — 30-min forecast
- **Growth rate** (20%) — trend slope per epoch
- **Uncertainty** (15%) — 90% interval half-width

**Reference thresholds (calibrated on prototype data, NOT official ISRO):**

```python
clock_ns = (0.5, 1.5, 3.0)          # LOW < 0.5, MED < 1.5, HIGH < 3.0, else CRITICAL
ephem_m  = (0.4, 1.2, 2.4)
growth   = (0.01, 0.03, 0.08)       # per 15-min epoch
uncert   = (0.5, 1.5, 3.0)
weights  = {"current": 0.30, "predicted": 0.35, "growth": 0.20, "uncertainty": 0.15}
```

See `/api/risk-config` for live values.

## Reference Dataset (Prototype / Simulated)

Per spec §12: *"If there isn't enough real data for training, clearly label the MVP dataset as Prototype / simulated / reference dataset."*

- **Seed (owner-provided):** `data/raw/mock_seed.csv` — 5 epochs of SAT-01 exactly as specified.
- **Extended:** `data/raw/reference_dataset.csv` — 6 satellites × 7 days × 96 epochs/day = 4,032 rows.
  - Physical model: error resets at daily re-upload, then builds up (clock ~linear+quadratic, ephemeris ~decelerating growth) with noise.
  - Error = uploaded − modelled **guaranteed consistent**.
- **Generator:** `scripts/generate_reference_dataset.py` — fully documented, seeded RNG (42).

Run generator:
```bash
python scripts/generate_reference_dataset.py
```

## Real Data Adapter (Spec §24)

`gnss/ingestion/source_adapter.py` defines a pluggable `SourceAdapter` interface.
- `ReferenceCsvAdapter` — loads the project's CSV format.
- `IgsProductsAdapter` — **stub only**, documents that IGS SP3/CLK products are a *reference* source, NOT a substitute for ISRO operational uploaded-vs-modelled data.

Connect real ISRO data by implementing `SourceAdapter.load()` without touching the core pipeline.

## Frontend Screens (Spec §19–22)

| Tab | Purpose |
|-----|---------|
| **Dashboard** | Fleet-level: totals, alerts, high-risk, forecast accuracy, satellite table |
| **Error Explorer** | Per-satellite: history + forecast chart (ECharts), trend, risk, model/horizon selector |
| **Forecast Lab** | Model comparison: MAE/RMSE/bias/coverage per horizon, best model badge |
| **Prediction vs Actual** | Test-set validation: actual vs predicted table + chart, metrics summary |
| **Data Ingestion** | CSV paste/upload, live preview with computed-vs-file error check, DB ingest |

## Validation (Spec §23)

The test set (chronological 15%) is **never used for training**.
For each test epoch, models predict horizons ahead; actual future error is compared.

Metrics per model × horizon:
- **MAE** — Mean Absolute Error
- **RMSE** — Root Mean Squared Error
- **Bias** — Mean(prediction − actual)
- **90% Coverage** — % of actuals within [lower90, upper90]

## Configuration

| Env Var | Default | Description |
|---------|---------|-------------|
| `DATABASE_URL` | `sqlite:///data/gnss_predict.db` | SQLite file or Postgres URL |
| `HOST` | `0.0.0.0` | Uvicorn host |
| `PORT` | `8000` | Uvicorn port |

## Testing

```bash
cd gnss-predict
python -m pytest tests/ -v
```

Tests cover: error calculation, alignment, model training smoke, API health.

## License

MIT — see `LICENSE`.

---

**Remember:** The core question is always *"How does the uploaded-vs-modelled error evolve, and can AI forecast its build-up?"* Everything else is supporting infrastructure.
export interface SatelliteSummary {
  satellite_id: string;
  constellation: string;
  parameter_type: string;
  current_error: number | null;
  abs_error: number | null;
  trend: string;
  trend_arrow: string;
  risk_level: string;
  risk_score: number;
  risk_reasons: string[];
}

export interface HistoryPoint {
  timestamp: string;
  error_value: number;
  abs_error: number;
  quality_flag: string;
}

export interface ForecastResponse {
  satellite_id: string;
  parameter_type: string;
  model: string;
  horizon_minutes: number;
  effective_horizon_minutes: number;
  steps_ahead: number | null;
  current_error: number;
  prediction: number | null;
  lower90: number | null;
  upper90: number | null;
}

export interface ValidationRecord {
  timestamp: string;
  actual: number;
  predicted: number;
  lower90: number;
  upper90: number;
  model: string;
}

export interface ValidationResponse {
  satellite_id: string;
  parameter_type: string;
  horizon_minutes: number;
  records: ValidationRecord[];
}

export interface ModelMetrics {
  model: string;
  horizon_minutes: number;
  mae: number;
  rmse: number;
  bias: number;
  coverage_90: number;
  n_samples: number;
}

export interface ForecastLabResponse {
  satellite_id: string;
  parameter_type: string;
  horizon_minutes: number;
  metrics: Record<string, ModelMetrics[]>;
  best_model: string | null;
}

export type TabName =
  | "dashboard"
  | "explorer"
  | "forecast-lab"
  | "prediction-vs-actual"
  | "ingestion";

export interface TrendResponse {
  trend: string;
  trend_arrow: string;
  trend_slope_per_epoch: number;
  trend_r2: number;
  trend_detail: string;
  stats: {
    current: number | null;
    min: number | null;
    max: number | null;
    mean: number | null;
  };
}

export interface RiskConfig {
  clock_ns: number[];
  ephem_m: number[];
  growth_per_epoch: number[];
  uncertainty: number[];
  weights: Record<string, number>;
  note: string;
}
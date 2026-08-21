import type { HistoryPoint, ForecastResponse, ValidationResponse, ForecastLabResponse, RiskConfig, TrendResponse } from "../types";

const BASE = "";

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { "Content-Type": "application/json", ...init?.headers },
    ...init,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`${res.status}: ${text}`);
  }
  return res.json();
}

export const api = {
  health: () => fetchJson<{ status: string; active_satellites: number }>("/api/health"),

  satellites: () => fetchJson<{ satellites: any[]; total_count: number }>("/api/satellites"),

  history: (sat: string, ptype: string, hours = 72) =>
    fetchJson<{ satellite_id: string; parameter_type: string; points: HistoryPoint[] }>(
      `/api/satellites/${encodeURIComponent(sat)}/history?parameter_type=${ptype}&hours=${hours}`
    ),

  forecast: (sat: string, ptype: string, model: string, horizon = 30) =>
    fetchJson<ForecastResponse>(
      `/api/satellites/${encodeURIComponent(sat)}/forecast?parameter_type=${ptype}&model=${model}&horizon_minutes=${horizon}`
    ),

  validation: (sat: string, ptype: string, horizon = 30) =>
    fetchJson<ValidationResponse>(
      `/api/satellites/${encodeURIComponent(sat)}/validation?parameter_type=${ptype}&horizon_minutes=${horizon}`
    ),

  forecastLabCompare: (sat: string, ptype: string, horizon = 30) =>
    fetchJson<ForecastLabResponse>(
      `/api/forecast-lab/compare?sat_id=${encodeURIComponent(sat)}&parameter_type=${ptype}&horizon_minutes=${horizon}`
    ),

  parameters: (sat: string) =>
    fetchJson<{ satellite_id: string; parameter_types: string[] }>(`/api/satellites/${encodeURIComponent(sat)}/parameters`),

  riskConfig: () => fetchJson<RiskConfig>("/api/risk-config"),

  ingest: (csv: string) =>
    fetchJson<{ status: string; rows: number }>("/api/ingest", {
      method: "POST",
      body: JSON.stringify({ csv_text: csv }),
    }),

  trend: (sat: string, ptype: string) =>
    fetchJson<TrendResponse>(`/api/trend/${encodeURIComponent(sat)}?parameter_type=${ptype}`),
};
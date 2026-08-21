import { useEffect, useState } from "react";
import { Clock, Ruler, Download, RefreshCw, ExternalLink, GitCompare } from "lucide-react";
import { api } from "../api/client";
import ErrorForecastChart from "./charts/ErrorForecastChart";
import type { ForecastResponse, HistoryPoint, SatelliteSummary } from "../types";

export default function SatelliteExplorerView() {
  const [satellites, setSatellites] = useState<SatelliteSummary[]>([]);
  const [satId, setSatId] = useState<string>("");
  const [paramType, setParamType] = useState<"clock" | "ephemeris">("clock");
  const [model, setModel] = useState<"Persistence" | "XGBoost" | "LSTM" | "Transformer">("Transformer");
  const [horizon, setHorizon] = useState(30);
  const [history, setHistory] = useState<HistoryPoint[]>([]);
  const [forecast, setForecast] = useState<ForecastResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.satellites().then((r) => {
      setSatellites(r.satellites);
      if (r.satellites.length > 0 && !satId) {
        setSatId(r.satellites[0].satellite_id);
      }
    });
  }, []);

  useEffect(() => {
    if (!satId) return;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const [hist, fc] = await Promise.all([
          api.history(satId, paramType, 168),
          api.forecast(satId, paramType, model, horizon),
        ]);
        setHistory(hist.points);
        setForecast(fc);
      } catch (e: any) {
        setError(e.message);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [satId, paramType, model, horizon]);

  const unit = paramType === "clock" ? "ns" : "m";

  if (!satId) return <div className="flex-1 flex items-center justify-center text-space-500">No satellites</div>;

  return (
    <div className="flex-1 p-4 md:p-6 space-y-6 overflow-auto">
      <div className="flex flex-wrap items-center gap-4">
        <h1 className="text-2xl font-bold text-space-50">Error Explorer</h1>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={satId}
            onChange={(e) => setSatId(e.target.value)}
            className="bg-space-800 border border-space-600 text-space-50 rounded-lg px-3 py-2"
          >
            {satellites
              .filter((s) => s.parameter_type === "clock")
              .map((s) => (
                <option key={s.satellite_id} value={s.satellite_id}>
                  {s.satellite_id}
                </option>
              ))}
          </select>
          <div className="flex gap-1 bg-space-800 rounded-lg p-1">
            {["clock", "ephemeris"].map((p) => (
              <button
                key={p}
                onClick={() => setParamType(p as "clock" | "ephemeris")}
                className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors
                  ${paramType === p
                    ? "bg-sky-600 text-sky-50"
                    : "text-space-400 hover:text-space-100"
                  }`}
              >
                {p === "clock" ? <Clock className="h-4 w-4" /> : <Ruler className="h-4 w-4" />}
                <span className="ml-1 hidden sm:inline capitalize">{p}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm text-space-400">
          Model:
          <select
            value={model}
            onChange={(e) => setModel(e.target.value as any)}
            className="bg-space-800 border border-space-600 text-space-50 rounded-lg px-3 py-2 ml-2"
          >
            {["Persistence", "XGBoost", "LSTM", "Transformer"].map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm text-space-400">
          Horizon:
          <select
            value={horizon}
            onChange={(e) => setHorizon(Number(e.target.value))}
            className="bg-space-800 border border-space-600 text-space-50 rounded-lg px-3 py-2 ml-2"
          >
            {[5, 15, 30, 60].map((h) => (
              <option key={h} value={h}>
                {h} min
              </option>
            ))}
          </select>
        </label>
        <button
          onClick={() => {
            setLoading(true);
            api.forecast(satId, paramType, model, horizon).then((f) => {
              setForecast(f);
              setLoading(false);
            });
          }}
          disabled={loading}
          className="ml-auto px-4 py-2 bg-sky-600 hover:bg-sky-700 text-sky-50 rounded-lg text-sm font-medium flex items-center gap-2 disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          Refresh Forecast
        </button>
      </div>

      {error && (
        <div className="bg-red-900/30 border border-red-800 text-red-300 rounded-lg p-3 flex items-center gap-2">
          <ExternalLink className="h-4 w-4" /> {error}
        </div>
      )}

      <div className="grid lg:grid-cols-2 gap-6">
        <ErrorForecastChart
          history={history.map((h) => ({ timestamp: h.timestamp, error: h.error_value }))}
          forecast={forecast
            ? {
                prediction: forecast.prediction ?? 0,
                lower90: forecast.lower90 ?? 0,
                upper90: forecast.upper90 ?? 0,
                currentError: forecast.current_error,
                horizonMinutes: forecast.horizon_minutes,
                effectiveHorizonMinutes: forecast.effective_horizon_minutes,
              }
            : null}
          parameterType={paramType}
          unit={unit}
        />

        <div className="space-y-4">
          <div className="bg-space-900/50 border border-space-700 rounded-xl p-4">
            <h3 className="font-semibold text-space-100 mb-3 flex items-center gap-2">
              <ExternalLink className="h-4 w-4" />
              Forecast Details
            </h3>
            {forecast && (
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <dt className="text-space-400">Model</dt>
                <dd className="text-space-50 font-mono">{forecast.model}</dd>
                <dt className="text-space-400">Horizon</dt>
                <dd className="text-space-50 font-mono">
                  {forecast.horizon_minutes} min (effective {forecast.effective_horizon_minutes} min)
                </dd>
                <dt className="text-space-400">Steps Ahead</dt>
                <dd className="text-space-50 font-mono">{forecast.steps_ahead ?? "—"}</dd>
                <dt className="text-space-400">Current Error</dt>
                <dd className="text-space-50 font-mono">{forecast.current_error?.toFixed(3) ?? "—"} {unit}</dd>
                <dt className="text-space-400">Predicted</dt>
                <dd className="text-space-50 font-mono text-yellow-300">{forecast.prediction?.toFixed(3) ?? "—"} {unit}</dd>
                <dt className="text-space-400">90% Interval</dt>
                <dd className="text-space-50 font-mono">
                  [{forecast.lower90?.toFixed(3) ?? "—"}, {forecast.upper90?.toFixed(3) ?? "—"}] {unit}
                </dd>
              </dl>
            )}
          </div>

          <div className="bg-space-900/50 border border-space-700 rounded-xl p-4">
            <h3 className="font-semibold text-space-100 mb-3">Actions</h3>
            <div className="flex flex-wrap gap-3">
              <button
                onClick={() => api.validation(satId, paramType, horizon).then((v) => {
                  // Could open modal or navigate to prediction-vs-actual
                  console.log("Validation", v);
                })}
                className="px-4 py-2 bg-space-800 border border-space-600 text-space-300 rounded-lg hover:bg-space-700 text-sm flex items-center gap-2"
              >
                <GitCompare className="h-4 w-4" />
                View Validation
              </button>
              <a
                href={`/api/satellites/${encodeURIComponent(satId)}/history?parameter_type=${paramType}&hours=168`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2 bg-space-800 border border-space-600 text-space-300 rounded-lg hover:bg-space-700 text-sm flex items-center gap-2"
              >
                <Download className="h-4 w-4" />
                Download History
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
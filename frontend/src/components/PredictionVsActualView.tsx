import { useEffect, useState } from "react";
import { GitCompare, Download } from "lucide-react";
import { api } from "../api/client";
import ErrorForecastChart from "./charts/ErrorForecastChart";
import type { ValidationRecord } from "../types";

export default function PredictionVsActualView() {
  const [satellites, setSatellites] = useState<string[]>([]);
  const [satId, setSatId] = useState("");
  const [paramType, setParamType] = useState<"clock" | "ephemeris">("clock");
  const [horizon, setHorizon] = useState(30);
  const [model, setModel] = useState<"Persistence" | "XGBoost" | "LSTM" | "Transformer">("Transformer");
  const [records, setRecords] = useState<ValidationRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.satellites().then((r) => {
      const sats = [...new Set(r.satellites.map((s: any) => s.satellite_id))];
      setSatellites(sats);
      if (sats.length && !satId) setSatId(sats[0]);
    });
  }, []);

  useEffect(() => {
    if (!satId) return;
    setLoading(true);
    setError(null);
    api.validation(satId, paramType, horizon)
      .then((r) => {
        const filtered = r.records.filter((rec) => rec.model === model);
        setRecords(filtered);
      })
      .catch((e: any) => setError(e.message))
      .finally(() => setLoading(false));
  }, [satId, paramType, horizon, model]);

  const unit = paramType === "clock" ? "ns" : "m";

  if (!satId) return <div className="flex-1 flex items-center justify-center text-space-500">No satellites</div>;

  // Prepare chart data for the selected model
  const history = records.map((r) => ({ timestamp: r.timestamp, error: r.actual }));
  const forecastPoint = records.length > 0
    ? {
        prediction: records[records.length - 1].predicted,
        lower90: records[records.length - 1].lower90,
        upper90: records[records.length - 1].upper90,
        currentError: records[records.length - 1].actual,
        horizonMinutes: horizon,
        effectiveHorizonMinutes: horizon,
      }
    : null;

  return (
    <div className="flex-1 p-4 md:p-6 space-y-6 overflow-auto">
      <div className="flex flex-wrap items-center gap-4">
        <h1 className="text-2xl font-bold text-space-50 flex items-center gap-2">
          <GitCompare className="h-6 w-6" />
          Prediction vs Actual
        </h1>
        <div className="flex flex-wrap items-center gap-2 ml-auto">
          <select value={satId} onChange={(e) => setSatId(e.target.value)} className="bg-space-800 border border-space-600 text-space-50 rounded-lg px-3 py-2">
            {satellites.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <div className="flex gap-1 bg-space-800 rounded-lg p-1">
            {["clock", "ephemeris"].map((p) => (
              <button key={p} onClick={() => setParamType(p as "clock" | "ephemeris")} className={`px-3 py-1.5 rounded-md text-sm font-medium ${paramType === p ? "bg-sky-600 text-sky-50" : "text-space-400 hover:text-space-100"}`}>{p}</button>
            ))}
          </div>
          <label className="flex items-center gap-2 text-sm text-space-400">
            Horizon:
            <select value={horizon} onChange={(e) => setHorizon(Number(e.target.value))} className="bg-space-800 border border-space-600 text-space-50 rounded-lg px-3 py-2 ml-2">
              {[5, 15, 30, 60].map((h) => <option key={h} value={h}>{h} min</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm text-space-400">
            Model:
            <select value={model} onChange={(e) => setModel(e.target.value as any)} className="bg-space-800 border border-space-600 text-space-50 rounded-lg px-3 py-2 ml-2">
              {["Persistence", "XGBoost", "LSTM", "Transformer"].map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </label>
        </div>
      </div>

      {error && <div className="bg-red-900/30 border border-red-800 text-red-300 rounded-lg p-3">Failed to load: {error}</div>}
      {loading && <div className="flex justify-center py-8"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-sky-400" /></div>}

      <div className="grid lg:grid-cols-2 gap-6">
        <ErrorForecastChart
          history={history}
          forecast={forecastPoint}
          parameterType={paramType}
          unit={unit}
        />

        <div className="space-y-4">
          <div className="bg-space-900/50 border border-space-700 rounded-xl p-4">
            <h3 className="font-semibold text-space-100 mb-3">Metrics Summary</h3>
            {records.length > 0 && (() => {
              const actuals = records.map((r) => r.actual);
              const preds = records.map((r) => r.predicted);
              const lowers = records.map((r) => r.lower90);
              const uppers = records.map((r) => r.upper90);
              const mae = actuals.reduce((a, v, i) => a + Math.abs(v - preds[i]), 0) / actuals.length;
              const rmse = Math.sqrt(actuals.reduce((a, v, i) => a + Math.pow(v - preds[i], 2), 0) / actuals.length);
              const bias = actuals.reduce((a, v, i) => a + (preds[i] - v), 0) / actuals.length;
              const coverage = actuals.filter((v, i) => v >= lowers[i] && v <= uppers[i]).length / actuals.length;
              return (
                <dl className="grid grid-cols-2 gap-3 text-sm">
                  <dt className="text-space-400">MAE</dt>
                  <dd className="text-space-50 font-mono">{mae.toFixed(4)} {unit}</dd>
                  <dt className="text-space-400">RMSE</dt>
                  <dd className="text-space-50 font-mono">{rmse.toFixed(4)} {unit}</dd>
                  <dt className="text-space-400">Bias</dt>
                  <dd className="text-space-50 font-mono">{bias >= 0 ? "+" : ""}{bias.toFixed(4)} {unit}</dd>
                  <dt className="text-space-400">90% Interval Coverage</dt>
                  <dd className="text-space-50 font-mono">{(coverage * 100).toFixed(1)}%</dd>
                  <dt className="text-space-400">Samples</dt>
                  <dd className="text-space-50 font-mono">{records.length}</dd>
                </dl>
              );
            })()}
          </div>

          <div className="bg-space-900/50 border border-space-700 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-space-700 flex items-center justify-between">
              <h3 className="font-semibold text-space-100">Prediction vs Actual Table</h3>
              <a href={`/api/satellites/${encodeURIComponent(satId)}/validation?parameter_type=${paramType}&horizon_minutes=${horizon}`} target="_blank" rel="noopener noreferrer" className="px-3 py-1.5 bg-space-800 border border-space-600 text-space-300 rounded-lg hover:bg-space-700 text-sm flex items-center gap-1"><Download className="h-4 w-4" /> Export CSV</a>
            </div>
            <div className="overflow-x-auto max-h-96">
              <table className="w-full text-sm">
                <thead className="bg-space-900/50 sticky top-0">
                  <tr className="text-left text-space-400 font-medium">
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3 text-right">Actual ({unit})</th>
                    <th className="px-4 py-3 text-right">Predicted ({unit})</th>
                    <th className="px-4 py-3 text-right">Error ({unit})</th>
                    <th className="px-4 py-3 text-right">90% CI</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-space-800">
                  {records.slice(-50).map((r) => (
                    <tr key={r.timestamp} className="hover:bg-space-800/50">
                      <td className="px-4 py-2 text-space-300 font-mono text-xs">{new Date(r.timestamp).toLocaleString()}</td>
                      <td className="px-4 py-2 text-right font-mono text-space-100">{r.actual.toFixed(3)}</td>
                      <td className="px-4 py-2 text-right font-mono text-yellow-300">{r.predicted.toFixed(3)}</td>
                      <td className="px-4 py-2 text-right font-mono text-space-200">{(r.predicted - r.actual).toFixed(3)}</td>
                      <td className="px-4 py-2 text-right font-mono text-space-400">[{r.lower90.toFixed(3)}, {r.upper90.toFixed(3)}]</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
import { useEffect, useState } from "react";
import { BarChart3, Award, RefreshCw, Target } from "lucide-react";
import { api } from "../api/client";
import type { ForecastLabResponse } from "../types";

const MODEL_COLORS: Record<string, string> = {
  Persistence: "#94a3b8",
  XGBoost: "#f59e0b",
  LSTM: "#3b82f6",
  Transformer: "#8b5cf6",
};

export default function ForecastLabView() {
  const [satellites, setSatellites] = useState<string[]>([]);
  const [satId, setSatId] = useState("");
  const [paramType, setParamType] = useState<"clock" | "ephemeris">("clock");
  const [horizon, setHorizon] = useState(30);
  const [data, setData] = useState<ForecastLabResponse | null>(null);
  const [loading, setLoading] = useState(false);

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
    api.forecastLabCompare(satId, paramType, horizon)
      .then(setData)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [satId, paramType, horizon]);

  if (!satId) return <div className="flex-1 flex items-center justify-center text-space-500">No satellites</div>;

  return (
    <div className="flex-1 p-4 md:p-6 space-y-6 overflow-auto">
      <div className="flex flex-wrap items-center gap-4">
        <h1 className="text-2xl font-bold text-space-50 flex items-center gap-2">
          <BarChart3 className="h-6 w-6" />
          Forecast Lab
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
          <button onClick={() => { setLoading(true); api.forecastLabCompare(satId, paramType, horizon).then(setData).finally(() => setLoading(false)); }} disabled={loading} className="px-4 py-2 bg-sky-600 hover:bg-sky-700 text-sky-50 rounded-lg text-sm flex items-center gap-2 disabled:opacity-50"><RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh</button>
        </div>
      </div>

      {data && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-space-900/50 border border-space-700 rounded-xl p-4 text-center">
              <p className="text-space-400 text-sm mb-1">Best Model (MAE)</p>
              <p className="text-3xl font-bold text-space-50 flex items-center justify-center gap-2">
                <Award className="h-6 w-6 text-yellow-400" />
                {data.best_model ?? "—"}
              </p>
            </div>
            <div className="bg-space-900/50 border border-space-700 rounded-xl p-4 text-center">
              <p className="text-space-400 text-sm mb-1">Models Compared</p>
              <p className="text-3xl font-bold text-space-50">{data.metrics ? Object.keys(data.metrics).length : 0} / 4</p>
            </div>
            <div className="bg-space-900/50 border border-space-700 rounded-xl p-4 text-center">
              <p className="text-space-400 text-sm mb-1">Satellite / Param</p>
              <p className="text-2xl font-bold text-space-50 font-mono">{data.satellite_id} / {data.parameter_type}</p>
            </div>
          </div>

          <div className="bg-space-900/50 border border-space-700 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-space-700">
              <h2 className="font-semibold text-space-100">Model Comparison — {horizon} min Horizon</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-space-900/50">
                  <tr className="text-left text-space-400 font-medium">
                    <th className="px-4 py-3">Model</th>
                    <th className="px-4 py-3 text-right">MAE</th>
                    <th className="px-4 py-3 text-right">RMSE</th>
                    <th className="px-4 py-3 text-right">Bias</th>
                    <th className="px-4 py-3 text-right">90% Coverage</th>
                    <th className="px-4 py-3 text-right">Samples</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-space-800">
                  {data.metrics && Object.entries(data.metrics).flatMap(([model, metrics]) => {
                    const m = metrics.find((mm: any) => mm.horizon_minutes === horizon);
                    if (!m) return [];
                    const isBest = data.best_model === model;
                    return [
                      <tr key={model} className={`hover:bg-space-800/50 transition-colors ${isBest ? "bg-sky-900/20" : ""}`}>
                        <td className="px-4 py-3 flex items-center gap-2">
                          <span className="w-3 h-3 rounded-full" style={{ backgroundColor: MODEL_COLORS[model] }} />
                          <span className="font-medium text-space-100">{model} {isBest && <span title="Best MAE"><Award className="h-4 w-4 text-yellow-400 ml-1" /></span>}</span>
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-space-200">{m.mae.toFixed(4)}</td>
                        <td className="px-4 py-3 text-right font-mono text-space-200">{m.rmse.toFixed(4)}</td>
                        <td className="px-4 py-3 text-right font-mono text-space-200">{m.bias >= 0 ? "+" : ""}{m.bias.toFixed(4)}</td>
                        <td className="px-4 py-3 text-right font-mono text-space-200">{(m.coverage_90 * 100).toFixed(1)}%</td>
                        <td className="px-4 py-3 text-right font-mono text-space-400">{m.n_samples}</td>
                        <td className="px-4 py-3">
                          {isBest ? (
                            <span className="risk-badge risk-low flex items-center gap-1"><Target className="h-3 w-3" /> Best</span>
                          ) : (
                            <span className="text-space-500">—</span>
                          )}
                        </td>
                      </tr>
                    ];
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-space-900/50 border border-space-700 rounded-xl p-4">
            <h3 className="font-semibold text-space-100 mb-3">Model Metrics Across Horizons</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-space-900/50">
                  <tr className="text-left text-space-400 font-medium">
                    <th className="px-4 py-3">Model</th>
                    {[5, 15, 30, 60].map((h) => (
                      <th key={h} className="px-4 py-3 text-right">MAE @ {h}min</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-space-800">
                  {data.metrics && Object.entries(data.metrics).map(([model, metrics]) => (
                    <tr key={model} className="hover:bg-space-800/50">
                      <td className="px-4 py-3 font-medium text-space-100 flex items-center gap-2">
                        <span className="w-3 h-3 rounded-full" style={{ backgroundColor: MODEL_COLORS[model] }} />
                        {model}
                      </td>
                      {metrics.map((m: any) => (
                        <td key={m.horizon_minutes} className="px-4 py-3 text-right font-mono text-space-200">{m.mae.toFixed(4)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
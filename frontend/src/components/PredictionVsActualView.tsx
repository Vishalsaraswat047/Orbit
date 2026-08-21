import { useEffect, useState, useRef, useCallback } from "react";
import { GitCompare, Download, Activity, Wifi, Play, Pause, BarChart3, AlertCircle, RefreshCw } from "lucide-react";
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
  const [live, setLive] = useState(true);
  const [lastUpdate, setLastUpdate] = useState<Date>(new Date());
  const [updateCount, setUpdateCount] = useState(0);
  const intervalRef = useRef<number | null>(null);

  const fetchData = useCallback(async () => {
    if (!satId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.validation(satId, paramType, horizon);
      const filtered = res.records.filter((rec) => rec.model === model);
      setRecords(prev => {
        const changed = JSON.stringify(prev) !== JSON.stringify(filtered);
        if (changed) {
          setUpdateCount(c => c + 1);
          setLastUpdate(new Date());
        }
        return filtered;
      });
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [satId, paramType, horizon, model]);

  useEffect(() => {
    api.satellites().then((r) => {
      const sats = [...new Set(r.satellites.map((s: any) => s.satellite_id))];
      setSatellites(sats);
      if (sats.length && !satId) setSatId(sats[0]);
    });
  }, []);

  useEffect(() => {
    if (!satId || !live) return;
    fetchData();
    intervalRef.current = window.setInterval(fetchData, 25000);
    const clockInterval = window.setInterval(() => setLastUpdate(new Date()), 1000);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
      clearInterval(clockInterval);
    };
  }, [satId, paramType, horizon, model, live, fetchData]);

  useEffect(() => {
    if (!live && intervalRef.current) clearInterval(intervalRef.current);
  }, [live]);

  const unit = paramType === "clock" ? "ns" : "m";

  const timeAgo = () => {
    const diff = Math.floor((Date.now() - lastUpdate.getTime()) / 1000);
    if (diff < 60) return `${diff}s ago`;
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    return `${Math.floor(diff / 3600)}h ago`;
  };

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
    <div className="flex-1 p-4 md:p-6 space-y-6 overflow-auto animate-fade-in">
      {/* Live Header */}
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-3">
          <div className="relative">
            <GitCompare className="h-7 w-7 text-sky-400" />
            {live && <span className="absolute -top-1 -right-1 h-3 w-3 bg-green-400 rounded-full border-2 border-space-950 animate-live-ping" />}
          </div>
          <div>
            <h1 className="text-2xl font-bold text-space-50 flex items-center gap-2">
              <GitCompare className="h-6 w-6" />
              Prediction vs Actual
            </h1>
            <p className="text-space-400 text-sm">Live Validation Telemetry — {paramType === "clock" ? "Clock" : "Ephemeris"} ({model})</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-4 ml-auto">
          <div className="flex items-center gap-2 px-3 py-1.5 bg-space-800/50 border border-space-700 rounded-lg">
            <Wifi className={`h-3 w-3 ${live ? "text-green-400 animate-pulse" : "text-red-400"}`} />
            <span className="text-space-300 font-mono">{live ? "LIVE" : "PAUSED"}</span>
          </div>
          <div className="flex items-center gap-2 px-3 py-1.5 bg-space-800/50 border border-space-700 rounded-lg">
            <Activity className="h-3 w-3 text-sky-400" />
            <span className="text-space-400">Updated</span>
            <span className="text-space-100 font-mono">{timeAgo()}</span>
          </div>
          <div className="flex items-center gap-2 px-3 py-1.5 bg-space-800/50 border border-space-700 rounded-lg">
            <span className="text-space-400">Updates</span>
            <span className="text-space-100 font-mono">{updateCount}</span>
          </div>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="flex flex-wrap items-center gap-3 animate-slide-up">
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-sm text-space-400">
            <GitCompare className="h-4 w-4" />
            Satellite:
            <select value={satId} onChange={(e) => setSatId(e.target.value)} className="bg-space-800 border border-space-600 text-space-50 rounded-lg px-3 py-2 min-w-[160px]">
              {satellites.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
          <div className="flex gap-1 bg-space-800 rounded-lg p-1">
            {["clock", "ephemeris"].map((p) => (
              <button key={p} onClick={() => setParamType(p as "clock" | "ephemeris")} className={`px-3 py-1.5 rounded-md text-sm font-medium transition-all ${paramType === p ? "bg-sky-600 text-sky-50 shadow-lg shadow-sky-500/20" : "text-space-400 hover:text-space-100"}`}>{p}</button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 ml-auto">
          <label className="flex items-center gap-2 text-sm text-space-400">
            Horizon:
            <select value={horizon} onChange={(e) => setHorizon(Number(e.target.value))} className="bg-space-800 border border-space-600 text-space-50 rounded-lg px-3 py-2">
              {[5, 15, 30, 60].map((h) => <option key={h} value={h}>{h} min</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm text-space-400">
            Model:
            <select value={model} onChange={(e) => setModel(e.target.value as any)} className="bg-space-800 border border-space-600 text-space-50 rounded-lg px-3 py-2">
              {["Persistence", "XGBoost", "LSTM", "Transformer"].map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </label>
          <div className="flex gap-1">
            <button onClick={() => setLive(!live)} className={`px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2 transition-all ${live ? "bg-green-600 hover:bg-green-700 text-green-50" : "bg-space-800 border border-space-600 text-space-400 hover:bg-space-700"}`}>
              {live ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              <span className="hidden sm:inline">{live ? "Pause" : "Resume"}</span>
            </button>
            <button onClick={fetchData} disabled={loading} className="px-4 py-2 bg-sky-600 hover:bg-sky-700 text-sky-50 rounded-lg text-sm font-medium flex items-center gap-2 disabled:opacity-50">
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="bg-red-900/30 border border-red-800 text-red-300 rounded-lg p-3 flex items-center gap-2 animate-slide-up">
          <AlertCircle className="h-4 w-4 animate-bounce" />
          <span>{error}</span>
          <button onClick={fetchData} className="ml-auto px-3 py-1 bg-red-600 hover:bg-red-700 text-red-50 rounded text-sm">Retry</button>
        </div>
      )}
      {loading && <div className="flex justify-center py-8"><div className="animate-spin rounded-full h-8 w-8 border-4 border-space-700 border-t-sky-400" /></div>}

      {/* Live Metrics Cards */}
      {records.length > 0 && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 animate-slide-up">
            <LiveValidationCard icon={<Activity className="h-5 w-5 text-blue-400" />} label="MAE" value={(() => { const a = records.map(r => r.actual); const p = records.map(r => r.predicted); return (a.reduce((s, v, i) => s + Math.abs(v - p[i]), 0) / a.length).toFixed(4); })()} subtitle="Mean Abs Error" unit={unit} />
            <LiveValidationCard icon={<Activity className="h-5 w-5 text-purple-400" />} label="RMSE" value={(() => { const a = records.map(r => r.actual); const p = records.map(r => r.predicted); return Math.sqrt(a.reduce((s, v, i) => s + Math.pow(v - p[i], 2), 0) / a.length).toFixed(4); })()} subtitle="Root Mean Sq Err" unit={unit} />
            <LiveValidationCard icon={<Activity className="h-5 w-5 text-yellow-400" />} label="Bias" value={(() => { const a = records.map(r => r.actual); const p = records.map(r => r.predicted); const b = a.reduce((s, v, i) => s + (p[i] - v), 0) / a.length; return (b >= 0 ? "+" : "") + b.toFixed(4); })()} subtitle="Mean Bias" unit={unit} />
            <LiveValidationCard icon={<Activity className="h-5 w-5 text-green-400" />} label="90% Coverage" value={(() => { const a = records.map(r => r.actual); const l = records.map(r => r.lower90); const u = records.map(r => r.upper90); return ((a.filter((v, i) => v >= l[i] && v <= u[i]).length / a.length) * 100).toFixed(1); })()} subtitle="Interval Hit Rate" unit="%" />
            <LiveValidationCard icon={<Activity className="h-5 w-5 text-sky-400" />} label="Samples" value={records.length.toString()} subtitle="Test epochs" unit="" />
          </div>
        </>
      )}

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Live Chart */}
        <div className="bg-space-900/50 border border-space-700 rounded-xl overflow-hidden animate-slide-up relative">
          <div className="px-4 py-3 border-b border-space-700 flex items-center justify-between">
            <h3 className="font-semibold text-space-100 flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-sky-400" />
              Live Prediction vs Actual — {paramType === "clock" ? "Clock" : "Ephemeris"} ({model})
            </h3>
            <div className="flex items-center gap-2 text-xs">
              <span className={`flex items-center gap-1 px-2 py-0.5 rounded ${live ? "bg-green-900/30 text-green-400" : "bg-space-800 text-space-500"}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${live ? "bg-green-400 animate-pulse" : "bg-red-400"}`} />
                {live ? "STREAMING" : "PAUSED"}
              </span>
              <span className="text-space-500 font-mono">Updated {timeAgo()}</span>
            </div>
          </div>
          <div className="p-4">
            <ErrorForecastChart
              history={history}
              forecast={forecastPoint}
              unit={unit}
              live={live}
            />
          </div>
        </div>

        {/* Live Metrics + Table */}
        <div className="space-y-4">
          <div className="bg-space-900/50 border border-space-700 rounded-xl p-4 animate-slide-up">
            <h3 className="font-semibold text-space-100 mb-3 flex items-center gap-2">
              <Activity className="h-4 w-4 text-sky-400 animate-pulse" />
              Live Metrics Summary
            </h3>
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
                  <dd className="text-space-50 font-mono animate-value-transition">{mae.toFixed(4)} {unit}</dd>
                  <dt className="text-space-400">RMSE</dt>
                  <dd className="text-space-50 font-mono animate-value-transition">{rmse.toFixed(4)} {unit}</dd>
                  <dt className="text-space-400">Bias</dt>
                  <dd className="text-space-50 font-mono animate-value-transition">{bias >= 0 ? "+" : ""}{bias.toFixed(4)} {unit}</dd>
                  <dt className="text-space-400">90% Interval Coverage</dt>
                  <dd className="text-space-50 font-mono animate-value-transition">{(coverage * 100).toFixed(1)}%</dd>
                  <dt className="text-space-400">Samples</dt>
                  <dd className="text-space-50 font-mono">{records.length}</dd>
                </dl>
              );
            })()}
          </div>

          <div className="bg-space-900/50 border border-space-700 rounded-xl overflow-hidden animate-slide-up">
            <div className="px-4 py-3 border-b border-space-700 flex items-center justify-between">
              <h3 className="font-semibold text-space-100 flex items-center gap-2">
                <GitCompare className="h-4 w-4" />
                Live Prediction vs Actual Table
              </h3>
              <div className="flex items-center gap-2">
                <a href={`/api/satellites/${encodeURIComponent(satId)}/validation?parameter_type=${paramType}&horizon_minutes=${horizon}`} target="_blank" rel="noopener noreferrer" className="px-3 py-1.5 bg-space-800 border border-space-600 text-space-300 rounded-lg hover:bg-space-700 text-sm flex items-center gap-1"><Download className="h-4 w-4" /> Export CSV</a>
                <span className="px-3 py-1.5 bg-space-800 border border-space-600 text-space-300 rounded-lg text-xs font-mono text-space-500">Showing last 50</span>
              </div>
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
                  {records.slice(-50).map((r, idx) => (
                    <tr key={r.timestamp} className="hover:bg-space-800/50 transition-all animate-row-enter" style={{ animationDelay: `${idx * 20}ms` }}>
                      <td className="px-4 py-2 text-space-300 font-mono text-xs">{new Date(r.timestamp).toLocaleString()}</td>
                      <td className="px-4 py-2 text-right font-mono text-space-100 animate-value-transition">{r.actual.toFixed(3)}</td>
                      <td className="px-4 py-2 text-right font-mono text-yellow-300 animate-value-transition">{r.predicted.toFixed(3)}</td>
                      <td className="px-4 py-2 text-right font-mono text-space-200 animate-value-transition">{(r.predicted - r.actual).toFixed(3)}</td>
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

function LiveValidationCard({ icon, label, value, subtitle, unit }: { icon: React.ReactNode; label: string; value: string; subtitle: string; unit: string }) {
  return (
    <div className="bg-space-900/50 border border-space-700 rounded-xl p-4 animate-slide-up text-center hover-lift">
      <div className="p-2 bg-space-800 rounded-lg inline-block mb-2">{icon}</div>
      <p className="text-space-400 text-sm mb-1">{label}</p>
      <p className="text-2xl font-bold text-space-50 font-mono animate-value-transition">{value} {unit && <span className="text-sm font-normal text-space-400 ml-1">{unit}</span>}</p>
      <p className="mt-1 text-xs text-space-500">{subtitle}</p>
    </div>
  );
}
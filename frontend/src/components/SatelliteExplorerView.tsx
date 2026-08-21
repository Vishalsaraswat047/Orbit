import { useEffect, useState, useRef, useCallback } from "react";
import { Clock, Ruler, Download, RefreshCw, GitCompare, Activity, Wifi, Play, Pause, Zap, TrendingUp, TrendingDown, CheckCircle, AlertCircle, AlertTriangle, BarChart3, Satellite } from "lucide-react";
import { api } from "../api/client";
import ErrorForecastChart from "./charts/ErrorForecastChart";
import type { ForecastResponse, HistoryPoint, SatelliteSummary } from "../types";

const RISK_COLORS: Record<string, string> = {
  LOW: "risk-low",
  MEDIUM: "risk-medium",
  HIGH: "risk-high",
  CRITICAL: "risk-critical",
};

const RISK_ICONS: Record<string, any> = {
  LOW: CheckCircle,
  MEDIUM: AlertTriangle,
  HIGH: AlertCircle,
  CRITICAL: Activity,
};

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
  const [live, setLive] = useState(true);
  const [lastUpdate, setLastUpdate] = useState<Date>(new Date());
  const [updateCount, setUpdateCount] = useState(0);
  const intervalRef = useRef<number | null>(null);

  const fetchData = useCallback(async () => {
    try {
      const [hist, fc] = await Promise.all([
        api.history(satId, paramType, 168),
        api.forecast(satId, paramType, model, horizon),
      ]);
      setHistory(prev => {
        const changed = JSON.stringify(prev) !== JSON.stringify(hist.points);
        if (changed) {
          setUpdateCount(c => c + 1);
          setLastUpdate(new Date());
        }
        return hist.points;
      });
      setForecast(fc);
      setError(null);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [satId, paramType, model, horizon]);

  useEffect(() => {
    api.satellites().then((r) => {
      setSatellites(r.satellites);
      if (r.satellites.length > 0 && !satId) {
        setSatId(r.satellites[0].satellite_id);
      }
    });
  }, []);

  useEffect(() => {
    if (!satId || !live) return;
    fetchData();
    intervalRef.current = window.setInterval(fetchData, 20000);
    const clockInterval = window.setInterval(() => setLastUpdate(new Date()), 1000);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
      clearInterval(clockInterval);
    };
  }, [satId, paramType, model, horizon, live, fetchData]);

  useEffect(() => {
    if (!live && intervalRef.current) {
      clearInterval(intervalRef.current);
    }
  }, [live]);

  const unit = paramType === "clock" ? "ns" : "m";

  const RiskBadge = ({ level }: { level: string }) => {
    const Icon = RISK_ICONS[level] || AlertCircle;
    return (
      <span className={`risk-badge ${RISK_COLORS[level] || ""} flex items-center gap-1 animate-pulse-subtle`}>
        <Icon className="h-3 w-3" />
        {level}
      </span>
    );
  };

  if (!satId) return <div className="flex-1 flex items-center justify-center text-space-500">No satellites</div>;

  return (
    <div className="flex-1 p-4 md:p-6 space-y-6 overflow-auto animate-fade-in">
      {/* Live Header */}
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-3">
          <div className="relative">
            <BarChart3 className="h-7 w-7 text-sky-400" />
            {live && <span className="absolute -top-1 -right-1 h-3 w-3 bg-green-400 rounded-full border-2 border-space-950 animate-live-ping" />}
          </div>
          <div>
            <h1 className="text-2xl font-bold text-space-50">Error Explorer</h1>
            <p className="text-space-400 text-sm">Live Error Telemetry — {paramType === "clock" ? "Clock" : "Ephemeris"} Error Forecast</p>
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
            <span className="text-space-100 font-mono">{Math.floor((Date.now() - lastUpdate.getTime()) / 1000)}s ago</span>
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
            <Satellite className="h-4 w-4" />
            Satellite:
            <select value={satId} onChange={(e) => setSatId(e.target.value)} className="bg-space-800 border border-space-600 text-space-50 rounded-lg px-3 py-2 min-w-[160px]">
              {satellites.filter((s) => s.parameter_type === "clock").map((s) => (
                <option key={s.satellite_id} value={s.satellite_id}>
                  {s.satellite_id} <RiskBadge level={s.risk_level} />
                </option>
              ))}
            </select>
          </label>
          <div className="flex gap-1 bg-space-800 rounded-lg p-1">
            {["clock", "ephemeris"].map((p) => (
              <button key={p} onClick={() => setParamType(p as "clock" | "ephemeris")} className={`px-3 py-1.5 rounded-md text-sm font-medium transition-all ${paramType === p ? "bg-sky-600 text-sky-50 shadow-lg shadow-sky-500/20" : "text-space-400 hover:text-space-100"}`}>
                {p === "clock" ? <Clock className="h-4 w-4" /> : <Ruler className="h-4 w-4" />}
                <span className="ml-1 hidden sm:inline capitalize">{p}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 ml-auto">
          <label className="flex items-center gap-2 text-sm text-space-400">
            Model:
            <select value={model} onChange={(e) => setModel(e.target.value as any)} className="bg-space-800 border border-space-600 text-space-50 rounded-lg px-3 py-2">
              {["Persistence", "XGBoost", "LSTM", "Transformer"].map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm text-space-400">
            Horizon:
            <select value={horizon} onChange={(e) => setHorizon(Number(e.target.value))} className="bg-space-800 border border-space-600 text-space-50 rounded-lg px-3 py-2">
              {[5, 15, 30, 60].map((h) => <option key={h} value={h}>{h} min</option>)}
            </select>
          </label>
          <div className="flex gap-1">
            <button onClick={() => setLive(!live)} className={`px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2 transition-all ${live ? "bg-green-600 hover:bg-green-700 text-green-50" : "bg-space-800 border border-space-600 text-space-400 hover:bg-space-700"}`}>
              {live ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              <span className="hidden sm:inline">{live ? "Pause" : "Resume"}</span>
            </button>
            <button onClick={() => { setLoading(true); fetchData(); }} disabled={loading} className="px-4 py-2 bg-sky-600 hover:bg-sky-700 text-sky-50 rounded-lg text-sm font-medium flex items-center gap-2 disabled:opacity-50">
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

      {/* Live Status Cards */}
      {forecast && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 animate-slide-up">
          <LiveMetricCard icon={<Activity className="h-5 w-5 text-yellow-400" />} label="Current Error" value={forecast.current_error?.toFixed(3) + " " + unit} subtitle="Live telemetry" trend="stable" />
          <LiveMetricCard icon={<Zap className="h-5 w-5 text-blue-400" />} label="Predicted" value={forecast.prediction?.toFixed(3) + " " + unit} subtitle={`${forecast.horizon_minutes} min ahead`} trend={forecast.prediction !== null && forecast.current_error !== null && forecast.prediction > forecast.current_error ? "up" : "down"} />
          <LiveMetricCard icon={<TrendingUp className="h-5 w-5 text-green-400" />} label="90% CI Width" value={(forecast.upper90 !== null && forecast.lower90 !== null ? (forecast.upper90 - forecast.lower90).toFixed(3) : "—") + " " + unit} subtitle="Uncertainty" trend="stable" />
          <LiveMetricCard icon={<Activity className="h-5 w-5 text-sky-400" />} label="Steps Ahead" value={forecast.steps_ahead?.toString() ?? "—"} subtitle="Epochs ahead" trend="stable" />
          <LiveMetricCard icon={<BarChart3 className="h-5 w-5 text-purple-400" />} label="Model" value={forecast.model} subtitle="Active model" trend="stable" />
        </div>
      )}

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Live Chart */}
        <div className="bg-space-900/50 border border-space-700 rounded-xl overflow-hidden animate-slide-up relative">
          <div className="px-4 py-3 border-b border-space-700 flex items-center justify-between">
            <h3 className="font-semibold text-space-100 flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-sky-400" />
              Live Error Forecast — {paramType === "clock" ? "Clock" : "Ephemeris"} ({model})
            </h3>
            <div className="flex items-center gap-2 text-xs">
              <span className={`flex items-center gap-1 px-2 py-0.5 rounded ${live ? "bg-green-900/30 text-green-400" : "bg-space-800 text-space-500"}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${live ? "bg-green-400 animate-pulse" : "bg-red-400"}`} />
                {live ? "STREAMING" : "PAUSED"}
              </span>
              <span className="text-space-500 font-mono">Updated {Math.floor((Date.now() - lastUpdate.getTime()) / 1000)}s ago</span>
            </div>
          </div>
          <div className="p-4">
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
              unit={unit}
            />
          </div>
        </div>

        {/* Forecast Details + Live Stats */}
        <div className="space-y-4">
          <div className="bg-space-900/50 border border-space-700 rounded-xl p-4 animate-slide-up">
            <h3 className="font-semibold text-space-100 mb-3 flex items-center gap-2">
              <Activity className="h-4 w-4 text-sky-400 animate-pulse" />
              Forecast Details (Live)
            </h3>
            {forecast && (
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <dt className="text-space-400">Model</dt>
                <dd className="text-space-50 font-mono">{forecast.model}</dd>
                <dt className="text-space-400">Horizon</dt>
                <dd className="text-space-50 font-mono">{forecast.horizon_minutes} min (eff. {forecast.effective_horizon_minutes} min)</dd>
                <dt className="text-space-400">Steps Ahead</dt>
                <dd className="text-space-50 font-mono">{forecast.steps_ahead ?? "—"}</dd>
                <dt className="text-space-400">Current Error</dt>
                <dd className="text-space-50 font-mono animate-value-transition">{forecast.current_error?.toFixed(3) ?? "—"} {unit}</dd>
                <dt className="text-space-400">Predicted</dt>
                <dd className="text-space-50 font-mono text-yellow-300 animate-value-transition">{forecast.prediction?.toFixed(3) ?? "—"} {unit}</dd>
                <dt className="text-space-400">90% Interval</dt>
                <dd className="text-space-50 font-mono">[{forecast.lower90?.toFixed(3) ?? "—"}, {forecast.upper90?.toFixed(3) ?? "—"}] {unit}</dd>
                <dt className="text-space-400">Risk Level</dt>
                <dd className="text-space-50">
                  <span className="inline-flex items-center gap-1">
                    {forecast.prediction !== null && forecast.current_error !== null && forecast.prediction > forecast.current_error
                      ? <TrendingUp className="h-3 w-3 text-red-400" />
                      : <TrendingDown className="h-3 w-3 text-green-400" />}
                    <span className="text-space-300">{forecast.prediction !== null && forecast.current_error !== null && forecast.prediction > forecast.current_error ? "Building" : "Stable/Decaying"}</span>
                  </span>
                </dd>
                <dt className="text-space-400">Status</dt>
                <dd className="text-space-50 flex items-center gap-2">
                  <span className={`h-2 w-2 rounded-full ${live ? "bg-green-400 animate-ping" : "bg-red-400"}`} />
                  {live ? "Live Streaming" : "Paused"}
                </dd>
              </dl>
            )}
          </div>

          <div className="bg-space-900/50 border border-space-700 rounded-xl p-4 animate-slide-up">
            <h3 className="font-semibold text-space-100 mb-3 flex items-center gap-2">
              <Activity className="h-4 w-4 text-sky-400 animate-pulse" />
              Live Actions
            </h3>
            <div className="flex flex-wrap gap-3">
              <button onClick={() => api.validation(satId, paramType, horizon).then((v) => console.log("Validation", v))} className="px-4 py-2 bg-space-800 border border-space-600 text-space-300 rounded-lg hover:bg-space-700 hover:border-sky-500 text-sm flex items-center gap-2 transition-all">
                <GitCompare className="h-4 w-4" />
                View Validation
              </button>
              <a href={`/api/satellites/${encodeURIComponent(satId)}/history?parameter_type=${paramType}&hours=168`} target="_blank" rel="noopener noreferrer" className="px-4 py-2 bg-space-800 border border-space-600 text-space-300 rounded-lg hover:bg-space-700 hover:border-sky-500 text-sm flex items-center gap-2 transition-all">
                <Download className="h-4 w-4" />
                Download History
              </a>
              <button onClick={fetchData} disabled={loading} className="px-4 py-2 bg-sky-600 hover:bg-sky-700 text-sky-50 rounded-lg text-sm flex items-center gap-2 disabled:opacity-50 transition-all">
                <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                Refresh Now
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function LiveMetricCard({ icon, label, value, subtitle, trend }: { icon: React.ReactNode; label: string; value: any; subtitle: string; trend: "up" | "down" | "stable" }) {

  return (
    <div className="bg-space-900/50 border border-space-700 rounded-xl p-4 animate-slide-up relative overflow-hidden hover-lift">
      <div className="absolute inset-0 bg-gradient-to-br from-sky-500/5 to-transparent opacity-0 hover:opacity-100 transition-opacity duration-300" />
      <div className="flex items-center gap-3 relative z-10">
        <div className="p-2 bg-space-800 rounded-lg">{icon}</div>
        <div className="flex-1 min-w-0">
          <p className="text-space-400 text-sm">{label}</p>
          <p className="text-xl font-bold text-space-50 font-mono animate-value-transition">{value}</p>
        </div>
        {trend !== "stable" && (
          <div className={`flex items-center gap-1 ${trend === "up" ? "text-red-400" : "text-green-400"}`}>
            {trend === "up" ? <TrendingUp className="h-4 w-4 animate-trend-icon" /> : <TrendingDown className="h-4 w-4 animate-trend-icon" />}
          </div>
        )}
      </div>
      <p className="mt-2 text-xs text-space-500 relative z-10">{subtitle}</p>
      {trend !== "stable" && (
        <div className="absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-transparent via-current to-transparent opacity-50 animate-pulse" style={{ backgroundColor: trend === "up" ? "#ef4444" : "#10b981" }} />
      )}
    </div>
  );
}
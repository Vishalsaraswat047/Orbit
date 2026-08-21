import { useEffect, useState, useRef, useCallback } from "react";
import { BarChart3, RefreshCw, Target, TrendingUp, TrendingDown, Activity, Wifi, Play, Pause, ArrowUpDown, Award as AwardIcon } from "lucide-react";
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
  const [live, setLive] = useState(true);
  const [lastUpdate, setLastUpdate] = useState<Date>(new Date());
  const [updateCount, setUpdateCount] = useState(0);
  const intervalRef = useRef<number | null>(null);

  const fetchData = useCallback(async () => {
    if (!satId) return;
    setLoading(true);
    try {
      const res = await api.forecastLabCompare(satId, paramType, horizon);
      setData(prev => {
        const changed = JSON.stringify(prev) !== JSON.stringify(res);
        if (changed) {
          setUpdateCount(c => c + 1);
          setLastUpdate(new Date());
        }
        return res;
      });
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [satId, paramType, horizon]);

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
    intervalRef.current = window.setInterval(fetchData, 30000);
    const clockInterval = window.setInterval(() => setLastUpdate(new Date()), 1000);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
      clearInterval(clockInterval);
    };
  }, [satId, paramType, horizon, live, fetchData]);

  useEffect(() => {
    if (!live && intervalRef.current) clearInterval(intervalRef.current);
  }, [live]);

  if (!satId) return <div className="flex-1 flex items-center justify-center text-space-500">No satellites</div>;

  const timeAgo = () => {
    const diff = Math.floor((Date.now() - lastUpdate.getTime()) / 1000);
    if (diff < 60) return `${diff}s ago`;
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    return `${Math.floor(diff / 3600)}h ago`;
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
            <h1 className="text-2xl font-bold text-space-50 flex items-center gap-2">
              <BarChart3 className="h-6 w-6" />
              Forecast Lab
            </h1>
            <p className="text-space-400 text-sm">Live Model Comparison & Validation — PS-117</p>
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

      {/* Controls */}
      <div className="flex flex-wrap items-center gap-3 animate-slide-up">
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-sm text-space-400">
            <BarChart3 className="h-4 w-4" />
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
          <div className="flex gap-1">
            <button onClick={() => setLive(!live)} className={`px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2 transition-all ${live ? "bg-green-600 hover:bg-green-700 text-green-50" : "bg-space-800 border border-space-600 text-space-400 hover:bg-space-700"}`}>
              {live ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              <span className="hidden sm:inline">{live ? "Pause" : "Resume"}</span>
            </button>
            <button onClick={() => { setLoading(true); fetchData(); }} disabled={loading} className="px-4 py-2 bg-sky-600 hover:bg-sky-700 text-sky-50 rounded-lg text-sm flex items-center gap-2 disabled:opacity-50">
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </div>
        </div>
      </div>

      {data && (
        <>
          {/* Live Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 animate-slide-up">
            <LiveLabCard icon={<AwardIcon className="h-5 w-5 text-yellow-400" />} label="Best Model (MAE)" value={data.best_model ?? "—"} subtitle="Auto-selected" />
            <LiveMetricCard icon={<Activity className="h-5 w-5 text-blue-400" />} label="Models Active" value={data.metrics ? Object.keys(data.metrics).length : 0} subtitle="/ 4 models" />
            <LiveMetricCard icon={<Activity className="h-5 w-5 text-purple-400" />} label="Horizon" value={`${horizon} min`} subtitle="Forecast window" />
            <LiveMetricCard icon={<Activity className="h-5 w-5 text-sky-400" />} label="Satellite" value={`${data.satellite_id} / ${data.parameter_type}`} subtitle="Target" />
          </div>

          {/* Live Model Comparison Table */}
          <div className="bg-space-900/50 border border-space-700 rounded-xl overflow-hidden animate-slide-up">
            <div className="px-4 py-3 border-b border-space-700 flex items-center justify-between">
              <h2 className="font-semibold text-space-100 flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-sky-400" />
                Live Model Comparison — {horizon} min Horizon
              </h2>
              <div className="flex items-center gap-2 text-xs">
                <span className={`flex items-center gap-1 px-2 py-0.5 rounded ${live ? "bg-green-900/30 text-green-400" : "bg-space-800 text-space-500"}`}>
                  <span className={`h-1.5 w-1.5 rounded-full ${live ? "bg-green-400 animate-pulse" : "bg-red-400"}`} />
                  {live ? "LIVE" : "PAUSED"}
                </span>
                <span className="text-space-500 font-mono">Updated {timeAgo()}</span>
              </div>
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
                    const trend = m.bias > 0.001 ? "up" : m.bias < -0.001 ? "down" : "stable";
                    return [
                      <tr key={model} className={`hover:bg-space-800/50 transition-all ${isBest ? "bg-sky-900/20" : ""} animate-row-enter`}>
                        <td className="px-4 py-3 flex items-center gap-2">
                          <span className="w-3 h-3 rounded-full" style={{ backgroundColor: MODEL_COLORS[model] }} />
                          <span className="font-medium text-space-100">{model} {isBest && <span title="Best MAE"><AwardIcon className="h-4 w-4 text-yellow-400 ml-1 animate-pulse" /></span>}</span>
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-space-200 animate-value-transition">{m.mae.toFixed(4)}</td>
                        <td className="px-4 py-3 text-right font-mono text-space-200">{m.rmse.toFixed(4)}</td>
                        <td className="px-4 py-3 text-right font-mono text-space-200">{m.bias >= 0 ? "+" : ""}{m.bias.toFixed(4)}</td>
                        <td className="px-4 py-3 text-right font-mono text-space-200 animate-value-transition">{(m.coverage_90 * 100).toFixed(1)}%</td>
                        <td className="px-4 py-3 text-right font-mono text-space-400">{m.n_samples}</td>
                        <td className="px-4 py-3">
                          {isBest ? (
                            <span className="risk-badge risk-low flex items-center gap-1 animate-pulse-subtle"><Target className="h-3 w-3" /> Best MAE</span>
                          ) : (
                            <span className={`flex items-center gap-1 ${trend === "up" ? "text-red-400" : trend === "down" ? "text-green-400" : "text-space-400"}`}>
                              {trend === "up" ? <TrendingUp className="h-3 w-3" /> : trend === "down" ? <TrendingDown className="h-3 w-3" /> : <Activity className="h-3 w-3" />}
                              {trend === "up" ? "Over-predict" : trend === "down" ? "Under-predict" : "Neutral"}
                            </span>
                          )}
                        </td>
                      </tr>
                    ];
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Live Multi-Horizon Comparison */}
          <div className="bg-space-900/50 border border-space-700 rounded-xl p-4 animate-slide-up">
            <h3 className="font-semibold text-space-100 mb-3 flex items-center gap-2">
              <ArrowUpDown className="h-4 w-4 text-purple-400" />
              Model Metrics Across Horizons (Live)
            </h3>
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
                    <tr key={model} className="hover:bg-space-800/50 animate-row-enter">
                      <td className="px-4 py-3 font-medium text-space-100 flex items-center gap-2">
                        <span className="w-3 h-3 rounded-full" style={{ backgroundColor: MODEL_COLORS[model] }} />
                        {model}
                      </td>
                      {metrics.map((m: any) => (
                        <td key={m.horizon_minutes} className="px-4 py-3 text-right font-mono text-space-200 animate-value-transition">{m.mae.toFixed(4)}</td>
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

function LiveLabCard({ icon, label, value, subtitle }: { icon: React.ReactNode; label: string; value: string; subtitle: string }) {
  return (
    <div className="bg-space-900/50 border border-space-700 rounded-xl p-4 animate-slide-up text-center hover-lift">
      <div className="p-2 bg-space-800 rounded-lg inline-block mb-2">{icon}</div>
      <p className="text-space-400 text-sm mb-1">{label}</p>
      <p className="text-2xl font-bold text-space-50 font-mono animate-value-transition">{value}</p>
      <p className="mt-1 text-xs text-space-500">{subtitle}</p>
    </div>
  );
}

function LiveMetricCard({ icon, label, value, subtitle }: { icon: React.ReactNode; label: string; value: any; subtitle: string }) {
  return (
    <div className="bg-space-900/50 border border-space-700 rounded-xl p-4 animate-slide-up text-center hover-lift">
      <div className="p-2 bg-space-800 rounded-lg inline-block mb-2">{icon}</div>
      <p className="text-space-400 text-sm mb-1">{label}</p>
      <p className="text-xl font-bold text-space-50 font-mono animate-value-transition">{value}</p>
      <p className="mt-1 text-xs text-space-500">{subtitle}</p>
    </div>
  );
}
import { useEffect, useState, useRef, useCallback } from "react";
import { AlertTriangle, TrendingUp, TrendingDown, Minus, AlertCircle, CheckCircle, Clock, Ruler, Zap, RefreshCw, Satellite, Activity, Wifi } from "lucide-react";
import { api } from "../api/client";
import type { SatelliteSummary, RiskConfig } from "../types";

const TREND_ICONS: Record<string, any> = {
  INCREASING: TrendingUp,
  RAPID_GROWTH: Zap,
  DECREASING: TrendingDown,
  STABLE: Minus,
  OSCILLATING: AlertTriangle,
};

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

export default function DashboardView() {
  const [summaries, setSummaries] = useState<SatelliteSummary[]>([]);
  const [riskConfig, setRiskConfig] = useState<RiskConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [live] = useState(true);
  const [lastUpdate, setLastUpdate] = useState<Date>(new Date());
  const [updateCount, setUpdateCount] = useState(0);
  const refreshIntervalRef = useRef<number | null>(null);

  const fetchData = useCallback(async () => {
    try {
      const [sats, cfg] = await Promise.all([api.satellites(), api.riskConfig()]);
      setSummaries(prev => {
        // Only update if data actually changed to avoid unnecessary re-renders
        const newSats = sats.satellites;
        const changed = JSON.stringify(prev) !== JSON.stringify(newSats);
        if (changed) {
          setUpdateCount(c => c + 1);
          setLastUpdate(new Date());
        }
        return newSats;
      });
      setRiskConfig(cfg);
      setError(null);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
    // Auto-refresh every 15 seconds
    refreshIntervalRef.current = window.setInterval(fetchData, 15000);
    // Live clock update every second
    const clockInterval = window.setInterval(() => setLastUpdate(new Date()), 1000);
    return () => {
      if (refreshIntervalRef.current) clearInterval(refreshIntervalRef.current);
      clearInterval(clockInterval);
    };
  }, [fetchData]);

  // Format time ago
  const timeAgo = () => {
    const diff = Math.floor((Date.now() - lastUpdate.getTime()) / 1000);
    if (diff < 60) return `${diff}s ago`;
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    return `${Math.floor(diff / 3600)}h ago`;
  };

  const RiskBadge = ({ level }: { level: string }) => {
    const Icon = RISK_ICONS[level] || AlertCircle;
    return (
      <span className={`risk-badge ${RISK_COLORS[level] || ""} flex items-center gap-1 animate-pulse-subtle`}>
        <Icon className="h-3 w-3" />
        {level}
      </span>
    );
  };

  const TrendCell = ({ trend, arrow }: { trend: string; arrow: string }) => {
    const Icon = TREND_ICONS[trend];
    return (
      <td className="px-4 py-3 flex items-center gap-1">
        {Icon && <Icon className={`h-4 w-4 trend-${trend.toLowerCase()} animate-trend-icon`} />}
        <span className={`trend-${trend.toLowerCase()} font-mono`}>{arrow}</span>
      </td>
    );
  };

  if (loading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-4">
        <div className="relative">
          <div className="animate-spin rounded-full h-12 w-12 border-4 border-space-700 border-t-sky-400" />
          <div className="absolute inset-0 animate-ping rounded-full h-12 w-12 border-4 border-sky-400/30" />
        </div>
        <p className="text-space-400 text-sm">Initializing live telemetry...</p>
        <div className="h-1 w-48 bg-space-800 rounded-full overflow-hidden">
          <div className="h-full bg-gradient-to-r from-sky-400 to-blue-500 animate-live-progress" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-4 text-red-400">
        <AlertCircle className="h-12 w-12 animate-bounce" />
        <p className="text-lg">Telemetry Link Lost</p>
        <p className="text-space-400 text-sm">{error}</p>
        <button
          onClick={fetchData}
          className="mt-4 px-6 py-2 bg-sky-600 hover:bg-sky-700 text-sky-50 rounded-lg font-medium flex items-center gap-2"
        >
          <RefreshCw className="h-4 w-4" /> Re-establish Link
        </button>
      </div>
    );
  }

  return (
    <div className="flex-1 p-4 md:p-6 space-y-6 overflow-auto animate-fade-in">
      {/* Live Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="relative">
            <Satellite className="h-7 w-7 text-sky-400" />
            {live && <span className="absolute -top-1 -right-1 h-3 w-3 bg-green-400 rounded-full border-2 border-space-950 animate-ping" />}
          </div>
          <div>
            <h1 className="text-2xl font-bold text-space-50">Dashboard</h1>
            <p className="text-space-400 text-sm mt-1">Satellite Clock & Ephemeris Error Monitoring — PS-117</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <div className="flex items-center gap-2 px-3 py-1.5 bg-space-800/50 border border-space-700 rounded-lg">
            <Wifi className={`h-3 w-3 ${live ? "text-green-400 animate-pulse" : "text-red-400"}`} />
            <span className="text-space-300 font-mono">{live ? "LIVE" : "OFFLINE"}</span>
          </div>
          <div className="flex items-center gap-2 px-3 py-1.5 bg-space-800/50 border border-space-700 rounded-lg">
            <Activity className="h-3 w-3 text-sky-400" />
            <span className="text-space-400">Updated</span>
            <span className="text-space-100 font-mono">{timeAgo()}</span>
          </div>
          <div className="flex items-center gap-2 px-3 py-1.5 bg-space-800/50 border border-space-700 rounded-lg">
            <RefreshCw className={`h-3 w-3 text-space-400 ${updateCount > 0 ? "animate-spin" : ""}`} />
            <span className="text-space-400">Refreshes</span>
            <span className="text-space-100 font-mono">{updateCount}</span>
          </div>
        </div>
      </div>

      {/* Live Metrics Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <LiveStatCard
          icon={<AlertTriangle className="h-5 w-5 text-yellow-400" />}
          label="Total Satellites"
          value={summaries.length / 2}
          subtitle="Unique satellite IDs"
          trend="stable"
        />
        <LiveStatCard
          icon={<Clock className="h-5 w-5 text-blue-400" />}
          label="Clock Alerts"
          value={summaries.filter((s) => s.parameter_type === "clock" && s.risk_level !== "LOW").length}
          subtitle="Clock risk ≥ MEDIUM"
          trend={summaries.some(s => s.parameter_type === "clock" && s.risk_level === "CRITICAL") ? "up" : "stable"}
        />
        <LiveStatCard
          icon={<Ruler className="h-5 w-5 text-green-400" />}
          label="Ephemeris Alerts"
          value={summaries.filter((s) => s.parameter_type === "ephemeris" && s.risk_level !== "LOW").length}
          subtitle="Ephemeris risk ≥ MEDIUM"
          trend="stable"
        />
        <LiveStatCard
          icon={<AlertCircle className="h-5 w-5 text-red-400" />}
          label="High-Risk Sats"
          value={summaries.filter((s) => s.risk_level === "HIGH" || s.risk_level === "CRITICAL").length}
          subtitle="Immediate attention"
          trend={summaries.some(s => s.risk_level === "CRITICAL") ? "up" : "stable"}
        />
        <LiveStatCard
          icon={<CheckCircle className="h-5 w-5 text-sky-400" />}
          label="Avg Risk Score"
          value={
            summaries.length
              ? (summaries.reduce((a, s) => a + (s.risk_score ?? 0), 0) / summaries.length).toFixed(2)
              : "—"
          }
          subtitle="Lower is better"
          trend="down"
        />
      </div>

      {/* Live Satellite Table */}
      <div className="bg-space-900/50 border border-space-700 rounded-xl overflow-hidden animate-slide-up">
        <div className="px-4 py-3 border-b border-space-700 flex items-center justify-between">
          <h2 className="font-semibold text-space-100 flex items-center gap-2">
            <Activity className="h-4 w-4 text-sky-400 animate-pulse" />
            Satellite Error Summary
          </h2>
          <button
            onClick={fetchData}
            className="px-3 py-1.5 text-xs bg-space-800 border border-space-600 text-space-300 rounded-lg hover:bg-space-700 transition-colors flex items-center gap-1"
          >
            <RefreshCw className="h-3 w-3" /> Refresh
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-space-900/50">
              <tr className="text-left text-space-400 font-medium">
                <th className="px-4 py-3">Satellite</th>
                <th className="px-4 py-3">Parameter</th>
                <th className="px-4 py-3">Current Error</th>
                <th className="px-4 py-3">Trend</th>
                <th className="px-4 py-3">Risk</th>
                <th className="px-4 py-3">Score</th>
                <th className="px-4 py-3">Primary Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-space-800">
              {summaries.map((s, idx) => (
                <tr
                  key={`${s.satellite_id}-${s.parameter_type}`}
                  className="hover:bg-space-800/50 transition-all duration-200 animate-row-enter"
                  style={{ animationDelay: `${idx * 50}ms` }}
                >
                  <td className="px-4 py-3 font-mono text-space-200 flex items-center gap-2">
                    <span className={`h-2 w-2 rounded-full ${s.risk_level === "CRITICAL" ? "bg-red-400 animate-ping" : s.risk_level === "HIGH" ? "bg-orange-400" : s.risk_level === "MEDIUM" ? "bg-yellow-400" : "bg-green-400"}`} />
                    {s.satellite_id}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium ${s.parameter_type === "clock" ? "bg-blue-900/30 text-blue-300" : "bg-green-900/30 text-green-300"}`}>
                      {s.parameter_type === "clock" ? <Clock className="h-3 w-3" /> : <Ruler className="h-3 w-3" />}
                      {s.parameter_type}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono text-space-100">
                    {s.current_error !== null ? s.current_error.toFixed(3) : "—"}
                    <span className="text-space-400 ml-1">{s.parameter_type === "clock" ? "ns" : "m"}</span>
                  </td>
                  <TrendCell trend={s.trend} arrow={s.trend_arrow} />
                  <td className="px-4 py-3"><RiskBadge level={s.risk_level} /></td>
                  <td className="px-4 py-3 font-mono text-space-300">{s.risk_score.toFixed(2)}</td>
                  <td className="px-4 py-3 text-space-400 max-w-xs truncate flex items-center gap-1">
                    {s.risk_reasons.length > 0 && (
                      <>
                        <AlertTriangle className="h-3 w-3 text-yellow-400/70" />
                        <span>{s.risk_reasons[0]}</span>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Live Forecast Quick View */}
      <div className="bg-space-900/50 border border-space-700 rounded-xl p-4 animate-slide-up">
        <h3 className="font-semibold text-space-100 mb-3 flex items-center gap-2">
          <Zap className="h-4 w-4 text-yellow-400" />
          Quick Forecast Actions
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {summaries.filter(s => s.parameter_type === "clock").slice(0, 4).map((s) => (
            <button
              key={s.satellite_id}
              className="p-3 bg-space-800/50 border border-space-700 rounded-lg hover:border-sky-500 hover:bg-sky-900/20 transition-all text-left"
            >
              <div className="flex items-center justify-between mb-1">
                <span className="font-mono text-space-200">{s.satellite_id}</span>
                <RiskBadge level={s.risk_level} />
              </div>
              <div className="text-sm text-space-400">Clock: <span className="text-space-100 font-mono">{s.current_error?.toFixed(2)} ns</span></div>
              <div className="text-xs text-space-500 mt-1">Trend: {s.trend} {s.trend_arrow}</div>
            </button>
          ))}
        </div>
      </div>

      {riskConfig && (
        <details className="bg-space-900/50 border border-space-700 rounded-xl p-4 animate-slide-up">
          <summary className="cursor-pointer font-medium text-space-300 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4" />
            Risk Threshold Configuration (Reference — Not Official ISRO)
          </summary>
          <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4 text-sm text-space-400">
            <div><p className="font-medium text-space-200 mb-2">Clock (ns)</p><pre className="font-mono bg-space-950 p-3 rounded">{JSON.stringify(riskConfig.clock_ns, null, 2)}</pre></div>
            <div><p className="font-medium text-space-200 mb-2">Ephemeris (m)</p><pre className="font-mono bg-space-950 p-3 rounded">{JSON.stringify(riskConfig.ephem_m, null, 2)}</pre></div>
            <div><p className="font-medium text-space-200 mb-2">Growth / epoch</p><pre className="font-mono bg-space-950 p-3 rounded">{JSON.stringify(riskConfig.growth_per_epoch, null, 2)}</pre></div>
            <div><p className="font-medium text-space-200 mb-2">Weights</p><pre className="font-mono bg-space-950 p-3 rounded">{JSON.stringify(riskConfig.weights, null, 2)}</pre></div>
          </div>
        </details>
      )}
    </div>
  );
}

function LiveStatCard({ icon, label, value, subtitle, trend }: { icon: React.ReactNode; label: string; value: any; subtitle: string; trend: "up" | "down" | "stable" }) {
  const trendColors = { up: "text-red-400", down: "text-green-400", stable: "text-space-400" };

  return (
    <div className="bg-space-900/50 border border-space-700 rounded-xl p-4 animate-slide-up relative overflow-hidden">
      <div className="absolute inset-0 bg-gradient-to-br from-sky-500/5 to-transparent opacity-0 hover:opacity-100 transition-opacity duration-300" />
      <div className="flex items-center gap-3 relative z-10">
        <div className="p-2 bg-space-800 rounded-lg">{icon}</div>
        <div className="flex-1 min-w-0">
          <p className="text-space-400 text-sm">{label}</p>
          <p className="text-2xl font-bold text-space-50 font-mono">{value}</p>
        </div>
        {trend !== "stable" && (
          <div className={`flex items-center gap-1 ${trendColors[trend]}`}>
            {trend === "up" ? <TrendingUp className="h-4 w-4" /> : <TrendingDown className="h-4 w-4" />}
          </div>
        )}
      </div>
      <p className="mt-2 text-xs text-space-500 relative z-10">{subtitle}</p>
      {trend !== "stable" && (
        <div className="absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-transparent via-current to-transparent opacity-50 animate-pulse" style={{ backgroundColor: trendColors[trend] }} />
      )}
    </div>
  );
}
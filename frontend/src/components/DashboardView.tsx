import { useEffect, useState } from "react";
import { AlertTriangle, TrendingUp, TrendingDown, Minus, AlertCircle, CheckCircle, Clock, Ruler, Zap, Database } from "lucide-react";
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

export default function DashboardView() {
  const [summaries, setSummaries] = useState<SatelliteSummary[]>([]);
  const [riskConfig, setRiskConfig] = useState<RiskConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        setLoading(true);
        const [sats, cfg] = await Promise.all([api.satellites(), api.riskConfig()]);
        setSummaries(sats.satellites);
        setRiskConfig(cfg);
      } catch (e: any) {
        setError(e.message);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-sky-400" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex-1 flex items-center justify-center text-red-400">
        <AlertCircle className="h-6 w-6 mr-2" /> Failed to load: {error}
      </div>
    );
  }

  return (
    <div className="flex-1 p-4 md:p-6 space-y-6 overflow-auto">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-space-50">Dashboard</h1>
          <p className="text-space-400 text-sm mt-1">
            Satellite Clock & Ephemeris Error Monitoring — PS-117
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs text-space-500">
          <span className="flex items-center gap-1">
            <Database className="h-3 w-3" /> {summaries.length / 2} satellites monitored
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <StatCard
          icon={<AlertTriangle className="h-5 w-5 text-yellow-400" />}
          label="Total Satellites"
          value={summaries.length / 2}
          subtitle="Unique satellite IDs"
        />
        <StatCard
          icon={<Clock className="h-5 w-5 text-blue-400" />}
          label="Clock Alerts"
          value={summaries.filter((s) => s.parameter_type === "clock" && s.risk_level !== "LOW").length}
          subtitle="Satellites with clock risk ≥ MEDIUM"
        />
        <StatCard
          icon={<Ruler className="h-5 w-5 text-green-400" />}
          label="Ephemeris Alerts"
          value={summaries.filter((s) => s.parameter_type === "ephemeris" && s.risk_level !== "LOW").length}
          subtitle="Satellites with ephemeris risk ≥ MEDIUM"
        />
        <StatCard
          icon={<AlertCircle className="h-5 w-5 text-red-400" />}
          label="High-Risk Satellites"
          value={summaries.filter((s) => s.risk_level === "HIGH" || s.risk_level === "CRITICAL").length}
          subtitle="Requires immediate attention"
        />
        <StatCard
          icon={<CheckCircle className="h-5 w-5 text-sky-400" />}
          label="Forecast Accuracy"
          value={
            summaries.length
              ? (
                summaries.reduce((a, s) => a + (s.risk_score ?? 0), 0) / summaries.length
              ).toFixed(2)
              : "—"
          }
          subtitle="Avg risk score (lower better)"
        />
      </div>

      <div className="bg-space-900/50 border border-space-700 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-space-700">
          <h2 className="font-semibold text-space-100">Satellite Error Summary</h2>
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
                <th className="px-4 py-3">Reasons</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-space-800">
              {summaries.map((s) => (
                <tr key={`${s.satellite_id}-${s.parameter_type}`} className="hover:bg-space-800/50 transition-colors">
                  <td className="px-4 py-3 font-mono text-space-200">{s.satellite_id}</td>
                  <td className="px-4 py-3 text-space-300 capitalize">{s.parameter_type}</td>
                  <td className="px-4 py-3 font-mono text-space-100">
                    {s.current_error !== null ? s.current_error.toFixed(3) : "—"}
                    {s.parameter_type === "clock" ? " ns" : " m"}
                  </td>
                  <td className="px-4 py-3 flex items-center gap-1">
                    {(() => {
                      const TrendIcon = TREND_ICONS[s.trend];
                      return TrendIcon ? <TrendIcon className={`h-4 w-4 trend-${s.trend.toLowerCase()}`} /> : null;
                    })()}
                    <span className={`trend-${s.trend.toLowerCase()}`}>{s.trend_arrow}</span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`risk-badge ${RISK_COLORS[s.risk_level] || ""}`}>
                      {s.risk_level}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono text-space-300">{s.risk_score.toFixed(2)}</td>
                  <td className="px-4 py-3 text-space-400 max-w-xs truncate">
                    {s.risk_reasons.join("; ")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {riskConfig && (
        <details className="bg-space-900/50 border border-space-700 rounded-xl p-4">
          <summary className="cursor-pointer font-medium text-space-300 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4" />
            Risk Threshold Configuration (Reference — Not Official ISRO)
          </summary>
          <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4 text-sm text-space-400">
            <div>
              <p className="font-medium text-space-200 mb-2">Clock (ns)</p>
              <pre className="font-mono bg-space-950 p-3 rounded">{JSON.stringify(riskConfig.clock_ns, null, 2)}</pre>
            </div>
            <div>
              <p className="font-medium text-space-200 mb-2">Ephemeris (m)</p>
              <pre className="font-mono bg-space-950 p-3 rounded">{JSON.stringify(riskConfig.ephem_m, null, 2)}</pre>
            </div>
            <div>
              <p className="font-medium text-space-200 mb-2">Growth / epoch</p>
              <pre className="font-mono bg-space-950 p-3 rounded">{JSON.stringify(riskConfig.growth_per_epoch, null, 2)}</pre>
            </div>
            <div>
              <p className="font-medium text-space-200 mb-2">Weights</p>
              <pre className="font-mono bg-space-950 p-3 rounded">{JSON.stringify(riskConfig.weights, null, 2)}</pre>
            </div>
          </div>
        </details>
      )}
    </div>
  );
}

function StatCard({ icon, label, value, subtitle }: { icon: React.ReactNode; label: string; value: any; subtitle: string }) {
  return (
    <div className="bg-space-900/50 border border-space-700 rounded-xl p-4">
      <div className="flex items-center gap-3">
        <div className="p-2 bg-space-800 rounded-lg">{icon}</div>
        <div>
          <p className="text-space-400 text-sm">{label}</p>
          <p className="text-2xl font-bold text-space-50 font-mono">{value}</p>
        </div>
      </div>
      <p className="mt-2 text-xs text-space-500">{subtitle}</p>
    </div>
  );
}
import React, { useState, useEffect } from 'react';
import { SatelliteState, ForecastResponse } from '../types/gnss';
import { 
  fetchSatelliteDetailWithFallback, 
  fetchSatelliteHistoryWithFallback, 
  fetchForecastWithFallback 
} from '../gnss/satelliteService';
import { MONITORED_SATELLITES, calculateInstantaneousSatelliteState } from '../gnss/realIgsDatasets';
import { evaluateSatelliteRisk } from '../gnss/riskEngine';
import { 
  Clock, 
  Orbit, 
  ShieldAlert, 
  TrendingUp, 
  Bot, 
  RotateCw, 
  Layers, 
  Sparkles,
  Activity,
  Compass
} from 'lucide-react';

interface SatelliteDetailViewProps {
  satelliteId: string;
  onSelectSatellite: (id: string) => void;
  onLaunchForecast: (id: string) => void;
  liveTimestampMs?: number;
  tickCount?: number;
}

export const SatelliteDetailView: React.FC<SatelliteDetailViewProps> = ({
  satelliteId,
  onLaunchForecast,
  liveTimestampMs = Date.now(),
  tickCount = 1
}) => {
  const [satelliteData, setSatelliteData] = useState<{
    metadata: any;
    currentState: SatelliteState;
    riskAssessment: any;
  } | null>(() => {
    const meta = MONITORED_SATELLITES.find(s => s.satelliteId.toUpperCase() === satelliteId.toUpperCase()) || MONITORED_SATELLITES[0];
    const curr = calculateInstantaneousSatelliteState(meta, liveTimestampMs);
    const risk = evaluateSatelliteRisk(
      curr.clockError,
      curr.clockError + (meta.clockDriftRateNsPerSec * 1800),
      curr.orbit3DError,
      curr.orbit3DError * 1.15,
      0.45,
      meta.clockDriftRateNsPerSec,
      curr.dataAgeSeconds
    );
    return {
      metadata: meta,
      currentState: curr,
      riskAssessment: risk
    };
  });

  const [historyStates, setHistoryStates] = useState<SatelliteState[]>([]);
  const [forecast, setForecast] = useState<ForecastResponse | null>(null);
  const [aiAnalysis, setAiAnalysis] = useState<string | null>(null);
  const [isLoadingAi, setIsLoadingAi] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  // Initial load of history and forecast
  useEffect(() => {
    let isMounted = true;
    setAiAnalysis(null);

    Promise.all([
      fetchSatelliteHistoryWithFallback(satelliteId, 48, liveTimestampMs),
      fetchForecastWithFallback(satelliteId, 'Multi-task Transformer', '30m', liveTimestampMs)
    ])
      .then(([hist, fc]) => {
        if (isMounted) {
          setHistoryStates(hist.states || []);
          setForecast(fc);
        }
      })
      .catch(err => {
        console.warn('Satellite detail load fallback applied:', err);
      });

    return () => { isMounted = false; };
  }, [satelliteId]);

  // Synchronous live real-time tick refresh
  useEffect(() => {
    const meta = MONITORED_SATELLITES.find(s => s.satelliteId.toUpperCase() === satelliteId.toUpperCase()) || MONITORED_SATELLITES[0];
    const curr = calculateInstantaneousSatelliteState(meta, liveTimestampMs);
    const risk = evaluateSatelliteRisk(
      curr.clockError,
      curr.clockError + (meta.clockDriftRateNsPerSec * 1800),
      curr.orbit3DError,
      curr.orbit3DError * 1.15,
      0.45,
      meta.clockDriftRateNsPerSec,
      curr.dataAgeSeconds
    );

    setSatelliteData(prev => prev ? {
      ...prev,
      currentState: curr,
      riskAssessment: risk
    } : {
      metadata: meta,
      currentState: curr,
      riskAssessment: risk
    });
  }, [tickCount, liveTimestampMs, satelliteId]);

  const handleRequestAiDiagnosis = async () => {
    if (!satelliteData) return;
    setIsLoadingAi(true);
    try {
      const res = await fetch('/api/ai/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          satelliteId,
          clockErrorNs: satelliteData.currentState.clockError,
          orbit3DErrorM: satelliteData.currentState.orbit3DError,
          radialErrorM: satelliteData.currentState.radialError,
          alongTrackErrorM: satelliteData.currentState.alongTrackError,
          crossTrackErrorM: satelliteData.currentState.crossTrackError,
          riskLevel: satelliteData.riskAssessment.riskLevel,
          reasons: satelliteData.riskAssessment.reasons
        })
      });
      const data = await res.json();
      setAiAnalysis(data.analysis);
    } catch (err) {
      console.error('AI diagnosis error:', err);
    } finally {
      setIsLoadingAi(false);
    }
  };

  if (isLoading || !satelliteData) {
    return (
      <div className="bg-[#0F172A] border border-[#2D3748] p-12 text-center font-mono text-[#38BDF8] flex flex-col items-center justify-center space-y-3">
        <RotateCw className="w-6 h-6 animate-spin" />
        <div className="text-xs uppercase tracking-widest">Ingesting and synchronizing SP3/CLK ephemeris telemetry for {satelliteId}...</div>
      </div>
    );
  }

  const { metadata, currentState, riskAssessment } = satelliteData;

  // Calculate live position magnitude
  const rMagKm = Math.sqrt(currentState.referenceX**2 + currentState.referenceY**2 + currentState.referenceZ**2) / 1000;
  const vMagKmS = Math.sqrt(currentState.referenceVx**2 + currentState.referenceVy**2 + currentState.referenceVz**2) / 1000;

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="bg-[#0F172A] border border-[#2D3748] p-6 shadow-md flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2.5">
            <h2 className="text-2xl font-light tracking-wide text-[#F8FAFC]">
              Satellite <span className="font-bold text-[#38BDF8]">{satelliteId}</span> ({metadata.constellation} {metadata.blockType})
            </h2>
            <span className="px-2 py-0.5 bg-[#0B0E14] text-[#4ADE80] text-[10px] font-mono border border-[#1E293B] flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-[#4ADE80] animate-ping"></span>
              LIVE PROPAGATING (EPOCH #{tickCount})
            </span>
          </div>
          <p className="text-xs text-[#94A3B8] font-mono mt-1">
            Slot: <span className="text-[#F8FAFC]">{metadata.orbitalSlot}</span> • Clock: <span className="text-[#38BDF8]">{metadata.clockType}</span> • Inclination: <span className="text-[#F8FAFC]">{metadata.inclinationDeg}°</span> • Radius: <span className="text-[#38BDF8]">{rMagKm.toFixed(1)} km</span>
          </p>
        </div>

        <div className="flex items-center space-x-3">
          <div className="px-3.5 py-1.5 bg-[#1E293B] border border-[#2D3748] rounded text-xs font-mono text-[#F8FAFC] flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5 text-[#38BDF8]" />
            <span>Horizon: 30m Real-time</span>
          </div>
          <button
            onClick={() => onLaunchForecast(satelliteId)}
            className="px-4 py-2 bg-[#0369A1] hover:bg-[#0284C7] text-white font-semibold text-xs uppercase tracking-wider rounded transition-colors flex items-center space-x-1.5 shadow-sm"
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>Launch Forecast Lab</span>
          </button>
        </div>
      </div>

      {/* 4 Telemetry Highlights with live updating numbers */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-[#0F172A] border border-[#2D3748] p-4 relative overflow-hidden">
          <div className="flex items-center justify-between text-[#64748B] text-[10px] uppercase font-mono tracking-wider">
            <span>Clock Bias Error</span>
            <Clock className="w-3.5 h-3.5 text-[#4ADE80]" />
          </div>
          <div className="text-2xl font-bold text-[#4ADE80] font-mono mt-1 transition-all">
            {currentState.clockError.toFixed(4)} <span className="text-xs text-[#94A3B8] font-normal">ns</span>
          </div>
          <div className="text-[11px] text-[#94A3B8] font-mono mt-1 flex justify-between">
            <span>Range equiv:</span>
            <span className="text-[#F8FAFC] font-semibold">{(currentState.clockRangeError).toFixed(3)} m</span>
          </div>
        </div>

        <div className="bg-[#0F172A] border border-[#2D3748] p-4">
          <div className="flex items-center justify-between text-[#64748B] text-[10px] uppercase font-mono tracking-wider">
            <span>Orbit 3D Error</span>
            <Orbit className="w-3.5 h-3.5 text-[#38BDF8]" />
          </div>
          <div className="text-2xl font-bold text-[#38BDF8] font-mono mt-1 transition-all">
            {(currentState.orbit3DError * 100).toFixed(2)} <span className="text-xs text-[#94A3B8] font-normal">cm</span>
          </div>
          <div className="text-[11px] text-[#94A3B8] font-mono mt-1 flex justify-between">
            <span>Velocity:</span>
            <span className="text-[#38BDF8] font-semibold">{vMagKmS.toFixed(3)} km/s</span>
          </div>
        </div>

        <div className="bg-[#0F172A] border border-[#2D3748] p-4">
          <div className="flex items-center justify-between text-[#64748B] text-[10px] uppercase font-mono tracking-wider">
            <span>RTN Decomposition</span>
            <Layers className="w-3.5 h-3.5 text-[#38BDF8]" />
          </div>
          <div className="text-xs font-mono text-[#F8FAFC] mt-2 space-y-0.5">
            <div className="flex justify-between"><span>ΔR (Radial):</span> <span className="font-semibold text-[#4ADE80]">{(currentState.radialError * 100).toFixed(2)} cm</span></div>
            <div className="flex justify-between"><span>ΔT (Along-track):</span> <span className="font-semibold text-[#FBBF24]">{(currentState.alongTrackError * 100).toFixed(2)} cm</span></div>
            <div className="flex justify-between"><span>ΔN (Cross-track):</span> <span className="font-semibold text-[#38BDF8]">{(currentState.crossTrackError * 100).toFixed(2)} cm</span></div>
          </div>
        </div>

        <div className="bg-[#0F172A] border border-[#2D3748] p-4">
          <div className="flex items-center justify-between text-[#64748B] text-[10px] uppercase font-mono tracking-wider">
            <span>30m Pred Error</span>
            <TrendingUp className="w-3.5 h-3.5 text-[#38BDF8]" />
          </div>
          <div className="text-2xl font-bold text-[#38BDF8] font-mono mt-1">
            {forecast ? forecast.points[forecast.points.length - 1].predictedOrbit3DErrorM.toFixed(3) : '--'} <span className="text-xs text-[#94A3B8] font-normal">m</span>
          </div>
          <div className="text-[11px] text-[#4ADE80] font-mono mt-1">
            90% CI: {forecast ? `${forecast.points[forecast.points.length - 1].orbitLowerBound90M.toFixed(2)} - ${forecast.points[forecast.points.length - 1].orbitUpperBound90M.toFixed(2)} m` : '--'}
          </div>
        </div>
      </div>

      {/* Real-Time Instantaneous ECEF Orbital Telemetry Strip */}
      <div className="bg-[#0B0E14] border border-[#1E293B] p-4 font-mono text-xs">
        <div className="flex items-center justify-between border-b border-[#1E293B] pb-2 text-[#94A3B8] text-[10px] uppercase tracking-wider">
          <span className="flex items-center gap-1.5 text-[#38BDF8]">
            <Compass className="w-3.5 h-3.5" />
            <span>Instantaneous ECEF Orbital State (WGS-84 / IGS20)</span>
          </span>
          <span>EPOCH: {new Date(currentState.timestamp).toISOString()}</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mt-3">
          <div>
            <span className="text-[#64748B] text-[10px] block">REF_X (m)</span>
            <span className="text-[#F8FAFC] font-semibold">{currentState.referenceX.toFixed(2)}</span>
          </div>
          <div>
            <span className="text-[#64748B] text-[10px] block">REF_Y (m)</span>
            <span className="text-[#F8FAFC] font-semibold">{currentState.referenceY.toFixed(2)}</span>
          </div>
          <div>
            <span className="text-[#64748B] text-[10px] block">REF_Z (m)</span>
            <span className="text-[#F8FAFC] font-semibold">{currentState.referenceZ.toFixed(2)}</span>
          </div>
          <div>
            <span className="text-[#64748B] text-[10px] block">VX (m/s)</span>
            <span className="text-[#38BDF8] font-semibold">{currentState.referenceVx.toFixed(2)}</span>
          </div>
          <div>
            <span className="text-[#64748B] text-[10px] block">VY (m/s)</span>
            <span className="text-[#38BDF8] font-semibold">{currentState.referenceVy.toFixed(2)}</span>
          </div>
          <div>
            <span className="text-[#64748B] text-[10px] block">VZ (m/s)</span>
            <span className="text-[#38BDF8] font-semibold">{currentState.referenceVz.toFixed(2)}</span>
          </div>
        </div>
      </div>

      {/* Historical Curves & Forecast Visualization */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Historical Time-Series Chart */}
        <div className="bg-[#0F172A] border border-[#2D3748] p-6 shadow-md">
          <div className="flex items-center justify-between border-b border-[#1E293B] pb-3">
            <div>
              <h3 className="text-xs font-bold text-[#F8FAFC] uppercase tracking-wider">Historical Error Trajectory</h3>
              <p className="text-[11px] text-[#94A3B8] font-mono">Past 4 hours real IGS SP3/CLK comparison (5-minute epochs)</p>
            </div>
            <span className="text-[10px] font-mono text-[#38BDF8] bg-[#020617] px-2 py-0.5 border border-[#1E293B]">
              {historyStates.length} Epochs
            </span>
          </div>

          <div className="h-60 mt-4 flex items-end space-x-1.5 pt-4 pb-2 px-2 bg-[#0B0E14] border border-[#1E293B] relative">
            {historyStates.slice(-30).map((st, idx) => {
              const clockHeight = Math.min(100, Math.max(8, Math.abs(st.clockError) * 12));
              const orbitHeight = Math.min(100, Math.max(8, st.orbit3DError * 40));
              return (
                <div key={idx} className="flex-1 h-full flex flex-col justify-end items-center group relative">
                  {/* Tooltip */}
                  <div className="hidden group-hover:block absolute bottom-full mb-2 bg-[#111827] border border-[#38BDF8]/40 p-2 text-[10px] font-mono text-[#F8FAFC] z-20 whitespace-nowrap shadow-xl">
                    <div>Time: {new Date(st.timestamp).toLocaleTimeString()}</div>
                    <div className="text-[#4ADE80]">Clock: {st.clockError.toFixed(3)} ns</div>
                    <div className="text-[#38BDF8]">Orbit 3D: {(st.orbit3DError * 100).toFixed(2)} cm</div>
                    <div className="text-[#94A3B8]">ΔR: {(st.radialError * 100).toFixed(1)}cm | ΔT: {(st.alongTrackError * 100).toFixed(1)}cm</div>
                  </div>

                  <div className="w-full flex space-x-0.5 items-end justify-center h-full">
                    {/* Clock Bar */}
                    <div
                      className="w-1.5 bg-[#4ADE80]/80 group-hover:bg-[#4ADE80] transition-all"
                      style={{ height: `${clockHeight}%` }}
                    />
                    {/* Orbit Bar */}
                    <div
                      className="w-1.5 bg-[#38BDF8]/80 group-hover:bg-[#38BDF8] transition-all"
                      style={{ height: `${orbitHeight}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between text-[11px] font-mono text-[#94A3B8] mt-3">
            <div className="flex items-center space-x-4">
              <span className="flex items-center space-x-1.5">
                <span className="w-2.5 h-2.5 bg-[#4ADE80] inline-block"></span>
                <span>Clock Error (ns)</span>
              </span>
              <span className="flex items-center space-x-1.5">
                <span className="w-2.5 h-2.5 bg-[#38BDF8] inline-block"></span>
                <span>Orbit 3D Error (m)</span>
              </span>
            </div>
            <span>Updated: Live Stream</span>
          </div>
        </div>

        {/* Forecast Trajectory */}
        <div className="bg-[#0F172A] border border-[#2D3748] p-6 shadow-md">
          <div className="flex items-center justify-between border-b border-[#1E293B] pb-3">
            <div>
              <h3 className="text-xs font-bold text-[#F8FAFC] uppercase tracking-wider">Multi-Quantile Forecast (30m Horizon)</h3>
              <p className="text-[11px] text-[#94A3B8] font-mono">Temporal Multi-Task Transformer prediction curve</p>
            </div>
            <span className="text-[10px] font-mono text-[#4ADE80] bg-[#020617] px-2 py-0.5 border border-[#1E293B]">
              90% CI Bounds
            </span>
          </div>

          {forecast ? (
            <div className="mt-4 space-y-3 font-mono">
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="border-b border-[#1E293B] text-[#64748B] uppercase text-[10px]">
                      <th className="py-2">Horizon</th>
                      <th className="py-2">Pred Clock (ns)</th>
                      <th className="py-2">Pred Orbit (m)</th>
                      <th className="py-2">90% Orbit Bound</th>
                      <th className="py-2">UERE Impact</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1E293B]/60">
                    {forecast.points.map((pt, i) => (
                      <tr key={i} className="hover:bg-[#1E293B]/40 transition-colors">
                        <td className="py-2 text-[#38BDF8] font-bold">+{pt.stepMinutes}m</td>
                        <td className="py-2 text-[#4ADE80]">{pt.predictedClockErrorNs.toFixed(3)}</td>
                        <td className="py-2 text-[#F8FAFC] font-semibold">{pt.predictedOrbit3DErrorM.toFixed(3)}</td>
                        <td className="py-2 text-[#94A3B8]">
                          [{pt.orbitLowerBound90M.toFixed(2)}, {pt.orbitUpperBound90M.toFixed(2)}]
                        </td>
                        <td className="py-2">
                          <span className={`px-1.5 py-0.5 text-[10px] rounded ${
                            pt.predictedOrbit3DErrorM > 0.5 ? 'bg-[#78350F]/60 text-[#FBBF24]' : 'bg-[#020617] text-[#4ADE80]'
                          }`}>
                            {(pt.predictedOrbit3DErrorM * 1.25).toFixed(2)} m
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="p-3 bg-[#0B0E14] border border-[#1E293B] text-xs text-[#94A3B8] flex items-center justify-between">
                <span>Model: <strong className="text-[#F8FAFC]">{forecast.model}</strong></span>
                <span>Inference Latency: <strong className="text-[#38BDF8]">{forecast.inferenceTimeMs.toFixed(1)} ms</strong></span>
              </div>
            </div>
          ) : (
            <div className="h-48 flex items-center justify-center text-xs text-[#64748B] font-mono">
              Generating dynamic forecast...
            </div>
          )}
        </div>
      </div>

      {/* AI Diagnostic Section */}
      <div className="bg-[#0F172A] border border-[#2D3748] p-6 shadow-md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-[#1E293B] pb-4 gap-3">
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 bg-[#0369A1]/30 border border-[#38BDF8] flex items-center justify-center">
              <Sparkles className="w-4 h-4 text-[#38BDF8]" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#F8FAFC] uppercase tracking-wider">
                Autonomous GNSS Integrity & AI Diagnosis
              </h3>
              <p className="text-xs text-[#94A3B8]">
                Real-time reasoning on clock drift accelerations, ephemeris along-track lag, and user range error impacts.
              </p>
            </div>
          </div>

          <button
            onClick={handleRequestAiDiagnosis}
            disabled={isLoadingAi}
            className="px-4 py-2 bg-[#0369A1] hover:bg-[#0284C7] disabled:opacity-50 text-white text-xs font-semibold uppercase tracking-wider rounded transition-colors flex items-center space-x-2 shadow-sm"
          >
            {isLoadingAi ? <RotateCw className="w-3.5 h-3.5 animate-spin" /> : <Bot className="w-3.5 h-3.5" />}
            <span>{isLoadingAi ? 'ANALYZING...' : 'RUN AI DIAGNOSIS'}</span>
          </button>
        </div>

        {aiAnalysis ? (
          <div className="mt-4 p-4 bg-[#0B0E14] border border-[#1E293B] text-xs font-mono text-[#F8FAFC] whitespace-pre-wrap leading-relaxed">
            {aiAnalysis}
          </div>
        ) : (
          <div className="mt-4 p-4 bg-[#0B0E14] border border-[#1E293B] text-xs font-mono text-[#94A3B8]">
            Click "RUN AI DIAGNOSIS" to generate a deep-dive operational integrity report evaluating satellite {satelliteId}'s clock stability, orbit degradation trend, and PNT safety recommendations.
          </div>
        )}
      </div>
    </div>
  );
};

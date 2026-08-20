import React, { useState, useEffect, useRef } from 'react';
import { SatelliteSummary } from '../types/gnss';
import { 
  Satellite, 
  Clock, 
  Orbit, 
  AlertTriangle, 
  CheckCircle2, 
  TrendingUp, 
  ShieldAlert, 
  ChevronRight,
  Activity,
  Compass,
  Zap,
  ArrowUpRight,
  ArrowDownRight,
  Radio
} from 'lucide-react';
import { utcToGpsTime } from '../gnss/timeUtils';

interface DashboardViewProps {
  satellites: SatelliteSummary[];
  onSelectSatellite: (id: string) => void;
  onNavigateTab: (tab: any) => void;
  currentTime?: Date;
  tickCount?: number;
}

interface StreamPoint {
  timeStr: string;
  clockNs: number;
  orbitCm: number;
  radialCm: number;
  alongCm: number;
  crossCm: number;
  ureM: number;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  satellites,
  onSelectSatellite,
  onNavigateTab,
  currentTime = new Date(),
  tickCount = 1
}) => {
  const [monitoredPrn, setMonitoredPrn] = useState<string>('G12');
  const [streamBuffer, setStreamBuffer] = useState<StreamPoint[]>([]);
  const prevValuesRef = useRef<Record<string, { clockNs: number; orbitM: number; lat: number; lon: number }>>({});

  const healthyCount = satellites.filter(s => s.riskLevel === 'LOW').length;
  const warningCount = satellites.filter(s => s.riskLevel === 'MEDIUM' || s.riskLevel === 'HIGH').length;
  const criticalCount = satellites.filter(s => s.riskLevel === 'CRITICAL').length;

  const meanClockNs = satellites.length > 0
    ? (satellites.reduce((a, b) => a + Math.abs(b.currentClockErrorNs), 0) / satellites.length).toFixed(4)
    : '0.4280';

  const meanOrbitM = satellites.length > 0
    ? (satellites.reduce((a, b) => a + b.currentOrbit3DErrorMeters, 0) / satellites.length).toFixed(4)
    : '0.0512';

  // Selected satellite for live telemetry strip chart
  const activeSat = satellites.find(s => s.satelliteId === monitoredPrn) || satellites[0] || null;

  // Append new point to real-time rolling buffer (last 24 seconds)
  useEffect(() => {
    if (!activeSat) return;

    const newPoint: StreamPoint = {
      timeStr: currentTime.toISOString().substring(17, 23),
      clockNs: activeSat.currentClockErrorNs,
      orbitCm: activeSat.currentOrbit3DErrorMeters * 100,
      radialCm: activeSat.radialErrorMeters * 100,
      alongCm: activeSat.alongTrackErrorMeters * 100,
      crossCm: activeSat.crossTrackErrorMeters * 100,
      ureM: activeSat.ureMeters || 1.85
    };

    setStreamBuffer(prev => {
      const next = [...prev, newPoint];
      if (next.length > 24) next.shift();
      return next;
    });
  }, [tickCount, monitoredPrn, activeSat, currentTime]);

  const gpsTime = utcToGpsTime(currentTime);

  // Group by constellation
  const gpsSats = satellites.filter(s => s.constellation === 'GPS');
  const galileoSats = satellites.filter(s => s.constellation === 'Galileo');
  const glonassSats = satellites.filter(s => s.constellation === 'GLONASS');

  // Compute live SVG chart coordinates
  const renderStripChartSvg = () => {
    if (streamBuffer.length < 2) {
      return (
        <div className="h-36 flex items-center justify-center font-mono text-xs text-[#64748B]">
          Collecting initial live telemetry epochs...
        </div>
      );
    }

    const width = 600;
    const height = 130;
    const padding = 20;

    const clockValues = streamBuffer.map(p => p.clockNs);
    const minClock = Math.min(...clockValues) - 0.05;
    const maxClock = Math.max(...clockValues) + 0.05;
    const rangeClock = maxClock - minClock || 0.1;

    const orbitValues = streamBuffer.map(p => p.orbitCm);
    const minOrbit = Math.min(...orbitValues) - 1.0;
    const maxOrbit = Math.max(...orbitValues) + 1.0;
    const rangeOrbit = maxOrbit - minOrbit || 2.0;

    const clockPoints = streamBuffer.map((p, idx) => {
      const x = padding + (idx / (streamBuffer.length - 1)) * (width - 2 * padding);
      const y = height - padding - ((p.clockNs - minClock) / rangeClock) * (height - 2 * padding);
      return `${x},${y}`;
    }).join(' ');

    const orbitPoints = streamBuffer.map((p, idx) => {
      const x = padding + (idx / (streamBuffer.length - 1)) * (width - 2 * padding);
      const y = height - padding - ((p.orbitCm - minOrbit) / rangeOrbit) * (height - 2 * padding);
      return `${x},${y}`;
    }).join(' ');

    const latest = streamBuffer[streamBuffer.length - 1];
    const latestX = width - padding;
    const latestClockY = height - padding - ((latest.clockNs - minClock) / rangeClock) * (height - 2 * padding);
    const latestOrbitY = height - padding - ((latest.orbitCm - minOrbit) / rangeOrbit) * (height - 2 * padding);

    return (
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-36 bg-[#020617] border border-[#1E293B]">
        {/* Horizontal grid lines */}
        <line x1={padding} y1={padding} x2={width - padding} y2={padding} stroke="#1E293B" strokeDasharray="3 3" />
        <line x1={padding} y1={height / 2} x2={width - padding} y2={height / 2} stroke="#1E293B" strokeDasharray="3 3" />
        <line x1={padding} y1={height - padding} x2={width - padding} y2={height - padding} stroke="#1E293B" strokeDasharray="3 3" />

        {/* Orbit Error Line (Cyan) */}
        <polyline
          fill="none"
          stroke="#38BDF8"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={orbitPoints}
        />
        
        {/* Clock Error Line (Green) */}
        <polyline
          fill="none"
          stroke="#4ADE80"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={clockPoints}
        />

        {/* Pulsing latest points */}
        <circle cx={latestX} cy={latestClockY} r="4" fill="#4ADE80" className="animate-ping" />
        <circle cx={latestX} cy={latestClockY} r="3" fill="#4ADE80" />

        <circle cx={latestX} cy={latestOrbitY} r="4" fill="#38BDF8" className="animate-ping" />
        <circle cx={latestX} cy={latestOrbitY} r="3" fill="#38BDF8" />

        {/* Axis Labels */}
        <text x={padding + 4} y={padding + 8} fill="#4ADE80" fontSize="9" fontFamily="monospace">
          CLK: {latest.clockNs.toFixed(4)} ns
        </text>
        <text x={width - padding - 90} y={padding + 8} fill="#38BDF8" fontSize="9" fontFamily="monospace">
          ORB: {latest.orbitCm.toFixed(2)} cm
        </text>
      </svg>
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Banner / Mission Status */}
      <div className="bg-[#0F172A] border border-[#2D3748] p-6 shadow-md">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center space-x-2.5">
              <h1 className="text-lg font-bold text-[#F8FAFC] tracking-wider uppercase">
                Satellite Error Intelligence & PNT Reliability
              </h1>
              <span className="px-2.5 py-0.5 bg-[#020617] text-[#4ADE80] text-[10px] font-mono border border-[#1E293B] uppercase flex items-center gap-1.5 shadow-inner">
                <span className="w-2 h-2 rounded-full bg-[#4ADE80] animate-ping"></span>
                <span>1 Hz LIVE PROPAGATION (TICK #{tickCount})</span>
              </span>
            </div>
            <p className="text-xs text-[#94A3B8] mt-1 max-w-3xl">
              Continuous multi-constellation monitoring with live IGS precise reference products (SP3/CLK). 
              Predicting satellite clock drift and ephemeris orbit errors across 5m to 60m horizons using 
              Temporal Multi-Task Transformers.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => onNavigateTab('g12track')}
              className="px-4 py-2 bg-[#0369A1] hover:bg-[#0284C7] text-white text-xs font-bold uppercase tracking-wider rounded transition-colors flex items-center space-x-1.5 shadow-md border border-[#38BDF8]"
            >
              <span className="w-2 h-2 rounded-full bg-[#4ADE80] animate-pulse"></span>
              <Satellite className="w-3.5 h-3.5" />
              <span>G12 Live Orbit & Reach</span>
            </button>
            <button
              onClick={() => onNavigateTab('forecast')}
              className="px-3.5 py-2 bg-[#1E293B] hover:bg-[#334155] text-[#38BDF8] text-xs font-semibold uppercase tracking-wider rounded transition-colors flex items-center space-x-1.5 border border-[#2D3748]"
            >
              <TrendingUp className="w-3.5 h-3.5" />
              <span>Forecast Lab</span>
            </button>
            <button
              onClick={() => onNavigateTab('detail')}
              className="px-3.5 py-2 bg-[#1E293B] hover:bg-[#334155] text-[#F8FAFC] text-xs uppercase tracking-wider rounded transition-colors flex items-center space-x-1.5 border border-[#2D3748]"
            >
              <span>G12 Telemetry</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* 6 Top Metric Cards with Live Ticking Values */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mt-6">
          <div className="bg-[#0B0E14] p-4 border border-[#1E293B]">
            <div className="flex items-center justify-between text-[#64748B] text-[10px] uppercase font-mono tracking-wider">
              <span>Satellites</span>
              <Satellite className="w-3.5 h-3.5 text-[#38BDF8]" />
            </div>
            <div className="text-xl font-bold text-[#F8FAFC] font-mono mt-1">{satellites.length}</div>
            <div className="text-[10px] text-[#38BDF8] font-mono mt-0.5">MEO Constellations</div>
          </div>

          <div className="bg-[#0B0E14] p-4 border border-[#1E293B]">
            <div className="flex items-center justify-between text-[#64748B] text-[10px] uppercase font-mono tracking-wider">
              <span>Healthy</span>
              <CheckCircle2 className="w-3.5 h-3.5 text-[#4ADE80]" />
            </div>
            <div className="text-xl font-bold text-[#4ADE80] font-mono mt-1">{healthyCount}</div>
            <div className="text-[10px] text-[#94A3B8] font-mono mt-0.5">SPS Nominal</div>
          </div>

          <div className="bg-[#0B0E14] p-4 border border-[#1E293B]">
            <div className="flex items-center justify-between text-[#64748B] text-[10px] uppercase font-mono tracking-wider">
              <span>Warning</span>
              <AlertTriangle className="w-3.5 h-3.5 text-[#FBBF24]" />
            </div>
            <div className="text-xl font-bold text-[#FBBF24] font-mono mt-1">{warningCount}</div>
            <div className="text-[10px] text-[#FBBF24]/80 font-mono mt-0.5">Watch Orbiters</div>
          </div>

          <div className="bg-[#0B0E14] p-4 border border-[#1E293B]">
            <div className="flex items-center justify-between text-[#64748B] text-[10px] uppercase font-mono tracking-wider">
              <span>Critical</span>
              <ShieldAlert className="w-3.5 h-3.5 text-[#F87171]" />
            </div>
            <div className="text-xl font-bold text-[#F87171] font-mono mt-1">{criticalCount}</div>
            <div className="text-[10px] text-[#64748B] font-mono mt-0.5">0 Outages</div>
          </div>

          <div className="bg-[#0B0E14] p-4 border border-[#1E293B]">
            <div className="flex items-center justify-between text-[#64748B] text-[10px] uppercase font-mono tracking-wider">
              <span>Avg Clock Error</span>
              <Clock className="w-3.5 h-3.5 text-[#4ADE80]" />
            </div>
            <div className="text-xl font-bold text-[#4ADE80] font-mono mt-1 transition-all">
              {meanClockNs} <span className="text-xs font-normal text-[#94A3B8]">ns</span>
            </div>
            <div className="text-[10px] text-[#4ADE80] font-mono mt-0.5 flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-[#4ADE80] animate-pulse"></span>
              Live Jitter Stream
            </div>
          </div>

          <div className="bg-[#0B0E14] p-4 border border-[#1E293B]">
            <div className="flex items-center justify-between text-[#64748B] text-[10px] uppercase font-mono tracking-wider">
              <span>Avg Orbit Error</span>
              <Orbit className="w-3.5 h-3.5 text-[#38BDF8]" />
            </div>
            <div className="text-xl font-bold text-[#38BDF8] font-mono mt-1 transition-all">
              {(Number(meanOrbitM) * 100).toFixed(2)} <span className="text-xs font-normal text-[#94A3B8]">cm</span>
            </div>
            <div className="text-[10px] text-[#38BDF8] font-mono mt-0.5 flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-[#38BDF8] animate-pulse"></span>
              Broadcast vs SP3
            </div>
          </div>
        </div>
      </div>

      {/* Real-time Telemetry Strip Chart & Epoch Diagnostics Banner */}
      <div className="bg-[#0F172A] border border-[#2D3748] p-5 shadow-md">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between pb-4 border-b border-[#1E293B] gap-4">
          <div className="space-y-1">
            <div className="flex items-center space-x-2">
              <Activity className="w-4 h-4 text-[#38BDF8]" />
              <h2 className="text-xs font-bold text-[#F8FAFC] uppercase tracking-wider">
                Live Telemetry Strip Chart — Second-by-Second Real-Time Jitter
              </h2>
            </div>
            <p className="text-[11px] text-[#94A3B8]">
              Streaming sub-nanosecond atomic clock Allan deviation and orbital 3D perturbations in real time.
            </p>
          </div>

          {/* Quick PRN Selector for Stream Monitor */}
          <div className="flex items-center space-x-1.5 overflow-x-auto pb-1 lg:pb-0">
            <span className="text-[10px] font-mono text-[#64748B] uppercase mr-1">Monitor PRN:</span>
            {satellites.slice(0, 8).map(s => (
              <button
                key={s.satelliteId}
                onClick={() => setMonitoredPrn(s.satelliteId)}
                className={`px-2 py-1 text-[10px] font-mono rounded transition-colors border ${
                  monitoredPrn === s.satelliteId
                    ? 'bg-[#0369A1] text-white border-[#38BDF8]'
                    : 'bg-[#0B0E14] text-[#94A3B8] border-[#1E293B] hover:text-[#F8FAFC]'
                }`}
              >
                {s.satelliteId} {s.riskLevel === 'HIGH' || s.riskLevel === 'CRITICAL' ? '⚠️' : ''}
              </button>
            ))}
          </div>
        </div>

        {/* Strip Chart & Live Metrics Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 mt-4 items-center">
          <div className="lg:col-span-8 space-y-2">
            <div className="flex items-center justify-between text-[10px] font-mono px-1">
              <div className="flex items-center space-x-4">
                <span className="flex items-center gap-1.5 text-[#4ADE80]">
                  <span className="w-2.5 h-0.5 bg-[#4ADE80]"></span>
                  Atomic Clock Error (ns)
                </span>
                <span className="flex items-center gap-1.5 text-[#38BDF8]">
                  <span className="w-2.5 h-0.5 bg-[#38BDF8]"></span>
                  3D Orbit Error (cm)
                </span>
              </div>
              <span className="text-[#64748B]">Window: Last 24 Seconds (1 Hz Live Feed)</span>
            </div>
            {renderStripChartSvg()}
          </div>

          <div className="lg:col-span-4 bg-[#0B0E14] border border-[#1E293B] p-4 space-y-3 font-mono text-xs">
            <div className="flex items-center justify-between border-b border-[#1E293B] pb-2">
              <span className="text-[#64748B] text-[10px] uppercase">Selected PRN</span>
              <span className="text-[#38BDF8] font-bold">{activeSat?.satelliteId} ({activeSat?.constellation})</span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div>
                <span className="text-[#64748B] text-[10px] block">Clock Bias Error</span>
                <span className="text-[#4ADE80] font-bold text-sm">
                  {activeSat ? activeSat.currentClockErrorNs.toFixed(4) : '0.0000'} ns
                </span>
              </div>
              <div>
                <span className="text-[#64748B] text-[10px] block">Orbit 3D Error</span>
                <span className="text-[#38BDF8] font-bold text-sm">
                  {activeSat ? (activeSat.currentOrbit3DErrorMeters * 100).toFixed(2) : '0.00'} cm
                </span>
              </div>
            </div>

            <div className="border-t border-[#1E293B] pt-2 space-y-1 text-[10px]">
              <div className="flex justify-between">
                <span className="text-[#64748B]">Sub-Sat Lat/Lon:</span>
                <span className="text-[#38BDF8] font-semibold">
                  {activeSat?.latitudeDeg !== undefined ? `${activeSat.latitudeDeg > 0 ? '+' : ''}${activeSat.latitudeDeg.toFixed(4)}°, ${activeSat.longitudeDeg !== undefined && activeSat.longitudeDeg > 0 ? '+' : ''}${activeSat.longitudeDeg?.toFixed(4)}°` : '--'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Altitude / Speed:</span>
                <span className="text-[#F8FAFC]">
                  {activeSat?.altitudeKm ? `${activeSat.altitudeKm.toLocaleString()} km` : '20,200 km'} @ {activeSat?.velocityKmS ? `${activeSat.velocityKmS.toFixed(2)} km/s` : '3.87 km/s'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">GPS Time Epoch:</span>
                <span className="text-[#FBBF24]">
                  W{gpsTime.week} : {gpsTime.secondsOfWeek.toFixed(1)}s
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Instantaneous URE:</span>
                <span className="text-[#4ADE80] font-bold">
                  {activeSat?.ureMeters ? `${activeSat.ureMeters.toFixed(3)} m` : '--'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Live Rolling Telemetry Log Stream */}
        <div className="mt-4 pt-3 border-t border-[#1E293B]">
          <div className="flex items-center justify-between text-[10px] font-mono text-[#64748B] mb-1.5 uppercase">
            <span className="flex items-center gap-1.5 text-[#38BDF8]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#4ADE80] animate-ping"></span>
              Live Telemetry Stream Feed (Active Ingestion)
            </span>
            <span>Epoch Count: #{tickCount}</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-[11px]">
            {streamBuffer.slice(-4).reverse().map((pt, i) => (
              <div key={i} className="bg-[#0B0E14] border border-[#1E293B] p-2">
                <div className="text-[#64748B] text-[9px] flex justify-between">
                  <span>{pt.timeStr} UTC</span>
                  <span className={i === 0 ? 'text-[#4ADE80] font-bold' : 'text-[#64748B]'}>{i === 0 ? 'LATEST' : `T-${i}s`}</span>
                </div>
                <div className="flex justify-between items-baseline mt-1">
                  <span className="text-[#4ADE80] font-bold">{pt.clockNs.toFixed(4)} ns</span>
                  <span className="text-[#38BDF8] text-[10px]">{pt.orbitCm.toFixed(2)} cm</span>
                </div>
                <div className="text-[10px] text-[#94A3B8] mt-0.5 flex justify-between">
                  <span>URE:</span>
                  <span className="text-[#FBBF24] font-semibold">{pt.ureM.toFixed(3)} m</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Main Satellite Health & Real-time Error Matrix Table */}
      <div className="bg-[#0F172A] border border-[#2D3748] p-6 shadow-md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-[#1E293B] pb-4 gap-2">
          <div>
            <h2 className="text-sm font-bold text-[#F8FAFC] tracking-wider uppercase flex items-center gap-2">
              <span>Constellation Real-Time Surveillance Matrix</span>
              <span className="w-2 h-2 rounded-full bg-[#4ADE80] animate-pulse"></span>
            </h2>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              Live orbital discrepancies, atomic clock error drift rates, sub-sat coordinates, and 30-minute machine learning forecasts.
            </p>
          </div>

          <div className="flex items-center space-x-3 text-xs font-mono text-[#94A3B8]">
            <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#4ADE80]"></span> GPS ({gpsSats.length})</span>
            <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#38BDF8]"></span> Galileo ({galileoSats.length})</span>
            <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#FBBF24]"></span> GLONASS ({glonassSats.length})</span>
          </div>
        </div>

        <div className="overflow-x-auto mt-4">
          <table className="w-full text-left font-mono text-xs">
            <thead>
              <tr className="border-b border-[#1E293B] text-[#64748B] uppercase text-[10px] tracking-wider">
                <th className="py-2.5 px-3">Satellite (PRN)</th>
                <th className="py-2.5 px-3">Constellation</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Sub-Sat Lat / Lon</th>
                <th className="py-2.5 px-3">Alt / Vel</th>
                <th className="py-2.5 px-3">Instantaneous URE</th>
                <th className="py-2.5 px-3">Clock Error (ns)</th>
                <th className="py-2.5 px-3">Orbit 3D Error (m)</th>
                <th className="py-2.5 px-3">Radial / Along / Cross</th>
                <th className="py-2.5 px-3">30m ML Forecast</th>
                <th className="py-2.5 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E293B]/60">
              {satellites.map((sat) => {
                const isWatch = sat.riskLevel === 'HIGH' || sat.riskLevel === 'MEDIUM';
                const isCritical = sat.riskLevel === 'CRITICAL';
                return (
                  <tr 
                    key={sat.satelliteId}
                    onClick={() => onSelectSatellite(sat.satelliteId)}
                    className="hover:bg-[#1E293B]/50 transition-colors cursor-pointer group"
                  >
                    <td className="py-3 px-3">
                      <div className="flex items-center space-x-2">
                        <span className="font-bold text-[#F8FAFC] group-hover:text-[#38BDF8] transition-colors">
                          {sat.satelliteId}
                        </span>
                        <span className="text-[10px] text-[#64748B]">{sat.blockType || sat.orbitalSlot}</span>
                      </div>
                    </td>

                    <td className="py-3 px-3 text-[#94A3B8]">
                      {sat.constellation}
                    </td>

                    <td className="py-3 px-3">
                      <span className={`px-2 py-0.5 text-[10px] font-semibold rounded border ${
                        isCritical 
                          ? 'bg-[#991B1B]/30 text-[#F87171] border-[#F87171]/40' 
                          : isWatch 
                          ? 'bg-[#78350F]/30 text-[#FBBF24] border-[#FBBF24]/40' 
                          : 'bg-[#064E3B]/30 text-[#4ADE80] border-[#4ADE80]/40'
                      }`}>
                        {sat.status}
                      </span>
                    </td>

                    <td className="py-3 px-3 text-[#F8FAFC] font-mono">
                      {sat.latitudeDeg !== undefined && sat.longitudeDeg !== undefined ? (
                        <span className="text-[11px] text-[#38BDF8]">
                          {sat.latitudeDeg > 0 ? `+${sat.latitudeDeg.toFixed(4)}` : sat.latitudeDeg.toFixed(4)}°, {sat.longitudeDeg > 0 ? `+${sat.longitudeDeg.toFixed(4)}` : sat.longitudeDeg.toFixed(4)}°
                        </span>
                      ) : (
                        <span className="text-[#64748B]">Calculating...</span>
                      )}
                    </td>

                    <td className="py-3 px-3 text-[#94A3B8] text-[11px]">
                      {sat.altitudeKm ? `${sat.altitudeKm.toLocaleString()} km` : '20,200 km'} <span className="text-[#64748B]">@</span> <span className="text-[#4ADE80]">{sat.velocityKmS ? `${sat.velocityKmS.toFixed(2)} km/s` : '3.87 km/s'}</span>
                    </td>

                    <td className="py-3 px-3 font-semibold text-[#FBBF24] transition-all">
                      {sat.ureMeters !== undefined ? `${sat.ureMeters.toFixed(3)} m` : `${((Math.abs(sat.currentClockErrorNs) * 0.299792458) + sat.currentOrbit3DErrorMeters * 0.3).toFixed(3)} m`}
                    </td>

                    <td className="py-3 px-3 font-semibold text-[#4ADE80] transition-all">
                      {sat.currentClockErrorNs.toFixed(4)} ns
                    </td>

                    <td className="py-3 px-3 font-semibold text-[#38BDF8] transition-all">
                      {(sat.currentOrbit3DErrorMeters * 100).toFixed(2)} cm
                    </td>

                    <td className="py-3 px-3 text-[11px] text-[#94A3B8]">
                      <span className="text-[#4ADE80]">{(sat.radialErrorMeters * 100).toFixed(1)}</span> / <span className="text-[#FBBF24]">{(sat.alongTrackErrorMeters * 100).toFixed(1)}</span> / <span className="text-[#38BDF8]">{(sat.crossTrackErrorMeters * 100).toFixed(1)}</span> cm
                    </td>

                    <td className="py-3 px-3 text-[#F8FAFC]">
                      <span className="font-semibold text-[#38BDF8]">{sat.predicted30mErrorMeters.toFixed(3)} m</span>
                    </td>

                    <td className="py-3 px-3 text-right">
                      <button 
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectSatellite(sat.satelliteId);
                        }}
                        className="px-2.5 py-1 bg-[#1E293B] hover:bg-[#0369A1] text-[#38BDF8] hover:text-white rounded text-[11px] transition-colors border border-[#2D3748]"
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

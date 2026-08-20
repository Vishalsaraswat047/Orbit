import React, { useState, useEffect } from 'react';
import { PNTImpactSimulationResult } from '../types/gnss';
import { REFERENCE_GROUND_STATIONS } from '../gnss/pntEngine';
import { fetchPntSimulationWithFallback } from '../gnss/satelliteService';
import { 
  Satellite, 
  ShieldCheck, 
  RotateCw, 
  Radio, 
  Compass,
  AlertTriangle
} from 'lucide-react';

export const PntSimulatorView: React.FC = () => {
  const [selectedStation, setSelectedStation] = useState(REFERENCE_GROUND_STATIONS[0].name);
  const [selectedScenario, setSelectedScenario] = useState<string>('Satellite Clock Anomaly');
  const [elevationMask, setElevationMask] = useState<number>(10.0);
  const [simulation, setSimulation] = useState<PNTImpactSimulationResult | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const runSimulation = async () => {
    setIsLoading(true);
    try {
      const data = await fetchPntSimulationWithFallback(selectedStation, selectedScenario, elevationMask);
      setSimulation(data);
    } catch (err) {
      console.warn('Simulation fallback applied:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    runSimulation();
  }, [selectedStation, selectedScenario, elevationMask]);

  return (
    <div className="space-y-6">
      {/* Header & Simulator Parameter Controls */}
      <div className="bg-[#0F172A] border border-[#2D3748] p-6 shadow-md">
        <div className="flex flex-col md:flex-row md:items-center justify-between border-b border-[#1E293B] pb-4 gap-4">
          <div>
            <div className="flex items-center space-x-2.5">
              <h1 className="text-lg font-bold text-[#F8FAFC] uppercase tracking-wider">PNT User-Domain Impact Simulator</h1>
              <span className="px-2 py-0.5 bg-[#020617] text-[#38BDF8] text-[10px] font-mono border border-[#1E293B] uppercase">
                Geometric Dilution
              </span>
            </div>
            <p className="text-xs text-[#94A3B8] mt-1">
              Simulates how individual satellite clock and orbit forecast errors propagate through receiver geometry 
              into 3D User Positioning Domain errors and Protection Levels.
            </p>
          </div>

          <button
            onClick={runSimulation}
            disabled={isLoading}
            className="px-4 py-2 bg-[#0369A1] hover:bg-[#0284C7] text-white text-xs font-semibold uppercase tracking-wider rounded transition-colors flex items-center space-x-2 shadow-sm"
          >
            {isLoading ? <RotateCw className="w-4 h-4 animate-spin" /> : <Radio className="w-4 h-4" />}
            <span>{isLoading ? 'SIMULATING...' : 'UPDATE SIMULATION'}</span>
          </button>
        </div>

        {/* Control Selectors */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-4 text-xs font-mono">
          <div>
            <label className="text-[#64748B] block mb-1.5 uppercase text-[10px]">Receiver Ground Station:</label>
            <select
              value={selectedStation}
              onChange={(e) => setSelectedStation(e.target.value)}
              className="w-full bg-[#0B0E14] border border-[#1E293B] rounded p-2 text-[#F8FAFC] focus:border-[#38BDF8] focus:outline-none"
            >
              {REFERENCE_GROUND_STATIONS.map((st) => (
                <option key={st.name} value={st.name}>
                  {st.name} ({st.lat > 0 ? `${st.lat}°N` : `${Math.abs(st.lat)}°S`}, {st.lon > 0 ? `${st.lon}°E` : `${Math.abs(st.lon)}°W`})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-[#64748B] block mb-1.5 uppercase text-[10px]">Operational Scenario:</label>
            <select
              value={selectedScenario}
              onChange={(e) => setSelectedScenario(e.target.value)}
              className="w-full bg-[#0B0E14] border border-[#1E293B] rounded p-2 text-[#F8FAFC] focus:border-[#38BDF8] focus:outline-none"
            >
              <option value="Nominal Operations">Nominal Operations (Standard GPS SPS)</option>
              <option value="Satellite Clock Anomaly">Satellite Clock Anomaly (G12/G24 Divergence)</option>
              <option value="Space Weather Disturbance">Space Weather Disturbance (High Solar Flux)</option>
              <option value="Degraded Ephemeris">Degraded Ephemeris (Stale IOD Broadcast)</option>
            </select>
          </div>

          <div>
            <label className="text-[#64748B] block mb-1.5 uppercase text-[10px]">Elevation Cut-off Mask:</label>
            <select
              value={elevationMask}
              onChange={(e) => setElevationMask(parseFloat(e.target.value))}
              className="w-full bg-[#0B0E14] border border-[#1E293B] rounded p-2 text-[#F8FAFC] focus:border-[#38BDF8] focus:outline-none"
            >
              <option value="5.0">5.0° (Open Sky / Marine)</option>
              <option value="10.0">10.0° (Standard Geodetic Mask)</option>
              <option value="15.0">15.0° (Urban / Obstructed Mask)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Simulation Results */}
      {simulation && (
        <>
          {/* Top DOPs & Positioning Error Comparison */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 font-mono">
            {/* Baseline 3D Error */}
            <div className="bg-[#0F172A] border border-[#2D3748] p-5">
              <div className="flex items-center justify-between text-xs text-[#64748B] uppercase">
                <span>Baseline 3D Position Error</span>
                <AlertTriangle className="w-3.5 h-3.5 text-[#FBBF24]" />
              </div>
              <div className="text-2xl font-bold text-[#FBBF24] mt-1">
                ±{simulation.baseline3DPosErrorMeters} <span className="text-xs font-normal text-[#94A3B8]">m</span>
              </div>
              <div className="text-[11px] text-[#94A3B8] mt-1">
                Horizontal: ±{simulation.baselineHorizontalErrorMeters}m | Vertical: ±{simulation.baselineVerticalErrorMeters}m
              </div>
            </div>

            {/* AI-Mitigated 3D Error */}
            <div className="bg-[#0F172A] border border-[#38BDF8]/50 p-5 shadow-sm">
              <div className="flex items-center justify-between text-xs text-[#38BDF8] uppercase">
                <span>AI-Mitigated 3D Error</span>
                <ShieldCheck className="w-3.5 h-3.5 text-[#38BDF8]" />
              </div>
              <div className="text-2xl font-bold text-[#38BDF8] mt-1">
                ±{simulation.mitigated3DPosErrorMeters} <span className="text-xs font-normal text-[#94A3B8]">m</span>
              </div>
              <div className="text-[11px] text-[#4ADE80] mt-1">
                Horizontal: ±{simulation.mitigatedHorizontalErrorMeters}m ({simulation.improvementPercent}% Error Reduction)
              </div>
            </div>

            {/* Geometry DOPs */}
            <div className="bg-[#0F172A] border border-[#2D3748] p-5">
              <div className="flex items-center justify-between text-xs text-[#64748B] uppercase">
                <span>Dilution of Precision</span>
                <Compass className="w-3.5 h-3.5 text-[#818CF8]" />
              </div>
              <div className="text-xs text-[#F8FAFC] mt-2 space-y-0.5">
                <div className="flex justify-between"><span>PDOP (Position):</span> <span className="font-bold">{simulation.pdop}</span></div>
                <div className="flex justify-between"><span>HDOP (Horizontal):</span> <span className="text-[#94A3B8]">{simulation.hdop}</span></div>
                <div className="flex justify-between"><span>VDOP (Vertical):</span> <span className="text-[#94A3B8]">{simulation.vdop}</span></div>
              </div>
            </div>

            {/* Protection Level (Stanford Bound) */}
            <div className="bg-[#0F172A] border border-[#2D3748] p-5">
              <div className="flex items-center justify-between text-xs text-[#64748B] uppercase">
                <span>Horizontal Protection Level</span>
                <ShieldCheck className="w-3.5 h-3.5 text-[#4ADE80]" />
              </div>
              <div className="text-2xl font-bold text-[#4ADE80] mt-1">
                {simulation.mitigatedProtectionLevelMeters} <span className="text-xs font-normal text-[#94A3B8]">m</span>
              </div>
              <div className="text-[10px] text-[#64748B] mt-1">
                Baseline PL: {simulation.baselineProtectionLevelMeters}m (Stanford Bound)
              </div>
            </div>
          </div>

          {/* Visible Satellites in Sky Solution Table */}
          <div className="bg-[#0F172A] border border-[#2D3748] overflow-hidden shadow-lg">
            <div className="p-4 border-b border-[#1E293B] flex items-center justify-between">
              <div className="flex items-center space-x-2 font-mono">
                <Satellite className="w-4 h-4 text-[#38BDF8]" />
                <h3 className="text-xs font-bold text-[#F8FAFC] uppercase tracking-wider">
                  Visible Satellites at {simulation.receiverLocation.name.toUpperCase()} ({simulation.satellitesVisibleCount} in Geometry)
                </h3>
              </div>
              <span className="text-xs font-mono text-[#38BDF8] bg-[#020617] px-2.5 py-0.5 border border-[#1E293B]">
                Mask ≥ {elevationMask}°
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-mono border-collapse">
                <thead>
                  <tr className="bg-[#111827] text-[#64748B] uppercase border-b border-[#2D3748]">
                    <th className="py-2.5 px-3">PRN</th>
                    <th className="py-2.5 px-3">Constellation</th>
                    <th className="py-2.5 px-3">Elevation</th>
                    <th className="py-2.5 px-3">Azimuth</th>
                    <th className="py-2.5 px-3">Clock Error</th>
                    <th className="py-2.5 px-3">Orbit 3D Error</th>
                    <th className="py-2.5 px-3">Total UERE (Baseline)</th>
                    <th className="py-2.5 px-3">Residual With AI</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E293B]">
                  {simulation.satellites.map((sat) => (
                    <tr key={sat.satelliteId} className="hover:bg-[#1E293B]/40">
                      <td className="py-2.5 px-3 font-bold text-[#F8FAFC]">
                        <span className="px-2 py-0.5 bg-[#0B0E14] text-[#38BDF8] border border-[#2D3748]">
                          {sat.satelliteId}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-[#94A3B8]">{sat.constellation}</td>
                      <td className="py-2.5 px-3 text-[#F8FAFC]">{sat.elevationDeg}°</td>
                      <td className="py-2.5 px-3 text-[#F8FAFC]">{sat.azimuthDeg}°</td>
                      <td className="py-2.5 px-3 text-[#4ADE80]">{sat.clockErrorMeters} m</td>
                      <td className="py-2.5 px-3 text-[#38BDF8]">{sat.orbitErrorMeters} m</td>
                      <td className="py-2.5 px-3 font-bold text-[#FBBF24]">{sat.totalUereMeters} m</td>
                      <td className="py-2.5 px-3 font-bold text-[#4ADE80]">{sat.residualAfterAIPredictionMeters} m</td>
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
};

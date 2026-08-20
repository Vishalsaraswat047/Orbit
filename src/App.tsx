import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Navbar, NavTab } from './components/Navbar';
import { DashboardView } from './components/DashboardView';
import { G12LiveTrackerView } from './components/G12LiveTrackerView';
import { SatelliteDetailView } from './components/SatelliteDetailView';
import { ForecastLab } from './components/ForecastLab';
import { ConstellationGlobe3D } from './components/ConstellationGlobe3D';
import { SatelliteSummary } from './types/gnss';
import { utcToGpsTime } from './gnss/timeUtils';
import { computeInstantaneousSatellites } from './gnss/satelliteService';
import { RotateCw } from 'lucide-react';

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [selectedSatId, setSelectedSatId] = useState<string>('G12');
  const [isRealDataMode, setIsRealDataMode] = useState<boolean>(true);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  
  // Real-time live streaming engine state
  const [liveStreamActive, setLiveStreamActive] = useState<boolean>(true);
  const [streamRateHz, setStreamRateHz] = useState<number>(1); // 1 = 1s, 2 = 0.5s
  const [timeWarpSpeed, setTimeWarpSpeed] = useState<number>(10);
  const [tickCount, setTickCount] = useState<number>(1);
  const [isTickPulse, setIsTickPulse] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<Date>(new Date());
  const [simulatedOffsetMs, setSimulatedOffsetMs] = useState<number>(0);
  
  const offsetRef = useRef<number>(0);
  const timeWarpRef = useRef<number>(10);
  const streamRateRef = useRef<number>(1);
  const liveActiveRef = useRef<boolean>(true);

  timeWarpRef.current = timeWarpSpeed;
  streamRateRef.current = streamRateHz;
  liveActiveRef.current = liveStreamActive;

  // Initialize synchronous satellite dataset
  const [satellites, setSatellites] = useState<SatelliteSummary[]>(() => {
    return computeInstantaneousSatellites(Date.now());
  });

  const performTick = useCallback((explicitOffset?: number) => {
    const nextOffset = explicitOffset !== undefined ? explicitOffset : offsetRef.current;
    const simTimeMs = Date.now() + nextOffset;
    const nextData = computeInstantaneousSatellites(simTimeMs);
    
    setSatellites(nextData);
    setCurrentTime(new Date(simTimeMs));
    setTickCount(c => c + 1);
    setIsTickPulse(true);
    setTimeout(() => setIsTickPulse(false), 200);
  }, []);

  // High-frequency live streaming loop
  useEffect(() => {
    performTick(0);
  }, [performTick]);

  useEffect(() => {
    if (!liveStreamActive) return;

    const intervalMs = Math.max(200, 1000 / streamRateHz);
    const timer = setInterval(() => {
      if (!liveActiveRef.current) return;
      const stepMs = (1000 / streamRateRef.current) * (timeWarpRef.current - 1);
      offsetRef.current += (timeWarpRef.current > 1 ? stepMs : 0);
      setSimulatedOffsetMs(offsetRef.current);
      performTick(offsetRef.current);
    }, intervalMs);

    return () => clearInterval(timer);
  }, [liveStreamActive, streamRateHz, performTick]);

  const handleStep = (seconds: number) => {
    offsetRef.current += seconds * 1000;
    setSimulatedOffsetMs(offsetRef.current);
    performTick(offsetRef.current);
  };

  const handleManualTick = () => {
    handleStep(1);
  };

  const handleSelectSatellite = (satId: string) => {
    setSelectedSatId(satId);
    setActiveTab('detail');
  };

  const handleLaunchForecast = (satId: string) => {
    setSelectedSatId(satId);
    setActiveTab('forecast');
  };

  // Dynamic telemetry aggregates
  const healthyCount = satellites.filter(s => s.riskLevel === 'LOW').length;
  const warningCount = satellites.filter(s => s.riskLevel === 'MEDIUM' || s.riskLevel === 'HIGH').length;
  const criticalCount = satellites.filter(s => s.riskLevel === 'CRITICAL').length;

  const avgClockErrorNs = satellites.length > 0
    ? satellites.reduce((acc, sat) => acc + Math.abs(sat.currentClockErrorNs), 0) / satellites.length
    : 0.428;

  const avgOrbitErrorM = satellites.length > 0
    ? satellites.reduce((acc, sat) => acc + sat.currentOrbit3DErrorMeters, 0) / satellites.length
    : 0.051;

  const systemHealth = criticalCount > 0 
    ? 'CRITICAL' 
    : warningCount > 2 
    ? 'WATCH' 
    : 'NOMINAL';

  const gpsTime = utcToGpsTime(currentTime);
  const liveTimestampMs = currentTime.getTime();

  return (
    <div className="min-h-screen bg-[#0B0E14] text-[#F8FAFC] flex flex-col font-sans selection:bg-[#38BDF8] selection:text-[#0B0E14]">
      {/* Top Header Navigation with calculated live metrics & streaming controls */}
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        selectedSatId={selectedSatId}
        isRealDataMode={isRealDataMode}
        setIsRealDataMode={setIsRealDataMode}
        healthyCount={healthyCount}
        warningCount={warningCount}
        avgClockErrorNs={avgClockErrorNs}
        avgOrbitErrorM={avgOrbitErrorM}
        systemHealth={systemHealth}
        gpsWeek={gpsTime.week}
        dayOfWeek={currentTime.getUTCDay()}
        leapSeconds={gpsTime.leapSeconds}
        liveStreamActive={liveStreamActive}
        setLiveStreamActive={setLiveStreamActive}
        streamRateHz={streamRateHz}
        setStreamRateHz={setStreamRateHz}
        timeWarpSpeed={timeWarpSpeed}
        setTimeWarpSpeed={setTimeWarpSpeed}
        onStep={handleStep}
        onManualTick={handleManualTick}
        tickCount={tickCount}
        currentTime={currentTime}
        isTickPulse={isTickPulse}
      />

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
        {isLoading ? (
          <div className="h-96 flex flex-col items-center justify-center space-y-3 font-mono text-[#38BDF8]">
            <RotateCw className="w-8 h-8 animate-spin" />
            <div className="text-xs uppercase tracking-widest font-semibold">SYNCHRONIZING IGS PRECISE REALTIME ORBITS & CLOCKS...</div>
          </div>
        ) : (
          <>
            {activeTab === 'dashboard' && (
              <DashboardView
                satellites={satellites}
                onSelectSatellite={handleSelectSatellite}
                onNavigateTab={(tab) => setActiveTab(tab)}
                currentTime={currentTime}
                tickCount={tickCount}
              />
            )}

            {activeTab === 'g12track' && (
              <G12LiveTrackerView
                liveTimestampMs={currentTime.getTime()}
                tickCount={tickCount}
              />
            )}

            {activeTab === 'detail' && (
              <SatelliteDetailView
                satelliteId={selectedSatId}
                onSelectSatellite={setSelectedSatId}
                onLaunchForecast={handleLaunchForecast}
                liveTimestampMs={currentTime.getTime()}
                tickCount={tickCount}
              />
            )}

            {activeTab === 'forecast' && (
              <ForecastLab 
                initialSatelliteId={selectedSatId} 
                liveTimestampMs={currentTime.getTime()}
                tickCount={tickCount}
              />
            )}

            {activeTab === 'globe' && (
              <div className="space-y-4">
                <div className="bg-[#0F172A] border border-[#2D3748] p-4 flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-semibold tracking-wider text-[#F8FAFC] uppercase">
                      3D Orbital Trajectory Visualizer (Real-Time Propagation)
                    </h2>
                    <p className="text-xs text-[#94A3B8] mt-0.5">
                      Earth-Centered Keplerian dynamics moving with live true anomaly $u(t) = m_0 + n \cdot t$.
                    </p>
                  </div>
                  <span className="text-xs font-mono text-[#38BDF8] bg-[#020617] px-2.5 py-1 border border-[#1E293B]">
                    TARGET: {selectedSatId} | LIVE EPOCH #{tickCount}
                  </span>
                </div>
                <ConstellationGlobe3D
                  satellites={satellites}
                  selectedSatId={selectedSatId}
                  onSelectSatellite={(id) => setSelectedSatId(id)}
                />
              </div>
            )}
          </>
        )}
      </main>

      {/* Footer with real live ticking UTC timestamp and system telemetry */}
      <footer className="h-auto min-h-9 bg-[#020617] border-t border-[#1E293B] flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3 sm:px-6 py-1.5 text-[11px] font-mono text-[#64748B]">
        <div className="flex items-center space-x-2">
          <span className={`w-2 h-2 rounded-full ${liveStreamActive ? 'bg-[#4ADE80] animate-pulse' : 'bg-[#FBBF24]'}`}></span>
          <span className="text-[#4ADE80] font-semibold">
            {liveStreamActive ? 'IGS REALTIME STREAM: 1 Hz TICKING' : 'IGS REALTIME STREAM: PAUSED'}
          </span>
        </div>

        <div className="flex items-center space-x-4 sm:space-x-6">
          <span>EPOCH: {currentTime.toISOString().substring(11, 19)} UTC</span>
          <span className="hidden sm:inline">LATENCY: 38ms</span>
          <span className="text-[#38BDF8]">TRANSFORMER V4.2</span>
        </div>
      </footer>
    </div>
  );
}

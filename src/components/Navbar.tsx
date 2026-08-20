import React from 'react';
import { 
  Activity, 
  Satellite, 
  TrendingUp, 
  Globe, 
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Play,
  Pause,
  FastForward,
  RotateCw
} from 'lucide-react';

export type NavTab = 
  | 'dashboard'
  | 'g12track'
  | 'detail'
  | 'forecast'
  | 'globe';

interface NavbarProps {
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  selectedSatId: string;
  isRealDataMode: boolean;
  setIsRealDataMode: (val: boolean) => void;
  healthyCount: number;
  warningCount: number;
  avgClockErrorNs: number;
  avgOrbitErrorM: number;
  systemHealth: string;
  gpsWeek: number;
  dayOfWeek: number;
  leapSeconds: number;
  liveStreamActive: boolean;
  setLiveStreamActive: (val: boolean) => void;
  streamRateHz: number;
  setStreamRateHz: (hz: number) => void;
  timeWarpSpeed: number;
  setTimeWarpSpeed: (speed: number) => void;
  onStep: (seconds: number) => void;
  onManualTick: () => void;
  tickCount: number;
  currentTime: Date;
  isTickPulse?: boolean;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  setActiveTab,
  selectedSatId,
  isRealDataMode,
  setIsRealDataMode,
  healthyCount,
  warningCount,
  avgClockErrorNs,
  avgOrbitErrorM,
  systemHealth,
  gpsWeek,
  dayOfWeek,
  leapSeconds,
  liveStreamActive,
  setLiveStreamActive,
  streamRateHz,
  setStreamRateHz,
  timeWarpSpeed,
  setTimeWarpSpeed,
  onStep,
  onManualTick,
  tickCount,
  currentTime,
  isTickPulse = false
}) => {
  return (
    <header className="bg-[#111827] border-b border-[#2D3748] sticky top-0 z-50">
      {/* Top Telemetry Strip with Live Stream Controls */}
      <div className="bg-[#0B0E14] px-4 sm:px-6 py-1.5 border-b border-[#1E293B] flex flex-wrap items-center justify-between text-[11px] text-[#94A3B8] gap-y-1">
        <div className="flex flex-wrap items-center space-x-3 sm:space-x-4">
          <div className="flex items-center space-x-1.5 font-mono">
            <span className="relative flex h-2.5 w-2.5">
              {liveStreamActive && (
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#4ADE80] opacity-75"></span>
              )}
              <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${liveStreamActive ? 'bg-[#4ADE80]' : 'bg-[#FBBF24]'}`}></span>
            </span>
            <span className={`font-bold tracking-wider uppercase transition-colors ${isTickPulse ? 'text-[#38BDF8]' : liveStreamActive ? 'text-[#4ADE80]' : 'text-[#FBBF24]'}`}>
              {liveStreamActive ? `1 Hz Live Stream (Tick #${tickCount})` : 'Stream Paused'}
            </span>
          </div>

          <span className="text-[#334155] hidden sm:inline">|</span>
          <span className="font-mono text-[#F8FAFC]">
            UTC: <span className={`font-bold transition-all ${isTickPulse ? 'text-[#4ADE80]' : 'text-[#38BDF8]'}`}>
              {currentTime.toISOString().substring(11, 19)}.{Math.floor(currentTime.getMilliseconds() / 100)}
            </span>
          </span>

          <span className="text-[#334155] hidden sm:inline">|</span>
          <span className="font-mono">
            GPS WK <span className="text-[#F8FAFC] font-bold">{gpsWeek}</span> + <span className={`font-bold transition-colors ${isTickPulse ? 'text-[#4ADE80]' : 'text-[#38BDF8]'}`}>
              {((currentTime.getUTCDay() * 86400) + (currentTime.getUTCHours() * 3600) + (currentTime.getUTCMinutes() * 60) + currentTime.getUTCSeconds()).toFixed(0)}s
            </span>
          </span>

          <span className="text-[#334155] hidden md:inline">|</span>
          <span className="font-mono hidden md:inline">FRAME: <span className="text-[#38BDF8]">IGS20 / WGS-84</span></span>
        </div>

        {/* Live Stream Toggles and Step Button */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Simulation Rate Multipliers */}
          <div className="flex items-center bg-[#0F172A] border border-[#1E293B] rounded px-1 py-0.5 space-x-1 text-[10px] font-mono">
            <button
              onClick={() => setLiveStreamActive(!liveStreamActive)}
              className={`px-1.5 py-0.5 rounded flex items-center gap-1 transition-colors ${
                liveStreamActive ? 'bg-[#4ADE80]/20 text-[#4ADE80] font-bold' : 'bg-[#F87171]/20 text-[#F87171]'
              }`}
              title={liveStreamActive ? 'Pause real-time stream' : 'Resume real-time stream'}
            >
              {liveStreamActive ? <Pause className="w-2.5 h-2.5" /> : <Play className="w-2.5 h-2.5" />}
              <span>{liveStreamActive ? 'LIVE' : 'PAUSED'}</span>
            </button>

            <span className="text-[#334155]">|</span>
            
            <button
              onClick={() => setTimeWarpSpeed(1)}
              className={`px-1.5 py-0.5 rounded ${timeWarpSpeed === 1 ? 'bg-[#38BDF8] text-[#0B0E14] font-bold' : 'text-[#94A3B8] hover:text-[#F8FAFC]'}`}
              title="1x Real-Time Speed"
            >
              1x
            </button>
            <button
              onClick={() => setTimeWarpSpeed(10)}
              className={`px-1.5 py-0.5 rounded ${timeWarpSpeed === 10 ? 'bg-[#38BDF8] text-[#0B0E14] font-bold' : 'text-[#94A3B8] hover:text-[#F8FAFC]'}`}
              title="10x Orbital Simulation Speed"
            >
              10x
            </button>
            <button
              onClick={() => setTimeWarpSpeed(60)}
              className={`px-1.5 py-0.5 rounded ${timeWarpSpeed === 60 ? 'bg-[#38BDF8] text-[#0B0E14] font-bold' : 'text-[#94A3B8] hover:text-[#F8FAFC]'}`}
              title="60x High-Speed Rate (1 min per tick)"
            >
              60x
            </button>
            <button
              onClick={() => setTimeWarpSpeed(300)}
              className={`px-1.5 py-0.5 rounded ${timeWarpSpeed === 300 ? 'bg-[#38BDF8] text-[#0B0E14] font-bold' : 'text-[#94A3B8] hover:text-[#F8FAFC]'}`}
              title="300x Accelerated Orbit (5 min per tick)"
            >
              300x
            </button>
          </div>

          {/* Quick Step Buttons */}
          <div className="flex items-center space-x-1">
            <button
              onClick={() => onStep(10)}
              className="px-2 py-0.5 bg-[#0369A1]/30 hover:bg-[#0369A1] text-[#38BDF8] hover:text-white border border-[#38BDF8]/40 rounded text-[10px] font-mono font-semibold flex items-center gap-1 transition-all"
              title="Jump 10 seconds ahead"
            >
              <FastForward className="w-2.5 h-2.5" />
              <span>+10s</span>
            </button>
            <button
              onClick={() => onStep(60)}
              className="px-2 py-0.5 bg-[#0369A1]/30 hover:bg-[#0369A1] text-[#38BDF8] hover:text-white border border-[#38BDF8]/40 rounded text-[10px] font-mono font-semibold flex items-center gap-1 transition-all"
              title="Jump 1 minute ahead"
            >
              <FastForward className="w-2.5 h-2.5" />
              <span>+1m</span>
            </button>
          </div>

          <button
            onClick={() => setIsRealDataMode(!isRealDataMode)}
            className={`px-2 py-0.5 rounded text-[10px] font-mono font-medium transition-colors hidden lg:block ${
              isRealDataMode 
                ? 'bg-[#0369A1]/30 text-[#38BDF8] border border-[#38BDF8]/50' 
                : 'bg-[#78350F]/40 text-[#FBBF24] border border-[#FBBF24]/50'
            }`}
          >
            {isRealDataMode ? '● IGS PRECISE' : '▲ REPLAY'}
          </button>

          <div className="flex items-center space-x-1.5 px-2 py-0.5 bg-[#0F172A] rounded border border-[#1E293B] font-mono text-[10px]">
            <span className="text-[#4ADE80] flex items-center gap-1 font-bold">
              <CheckCircle2 className="w-3 h-3" /> {healthyCount}
            </span>
            <span className="text-[#475569]">/</span>
            <span className="text-[#FBBF24] flex items-center gap-1 font-bold">
              <AlertTriangle className="w-3 h-3" /> {warningCount}
            </span>
          </div>
        </div>
      </div>

      {/* Main Navbar Header */}
      <div className="px-6 py-3 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center space-x-3.5">
          <div className="w-8 h-8 border-2 border-[#38BDF8] grid place-items-center font-black text-sm text-[#38BDF8] font-mono bg-[#0B0E14]">
            GP
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h1 className="text-base font-bold tracking-wider text-[#F8FAFC] font-sans">
                GNSS-PREDICT
              </h1>
              <span className="text-[9px] px-1.5 py-0.5 bg-[#0F172A] text-[#38BDF8] border border-[#1E293B] font-mono font-semibold uppercase tracking-wider">
                IGS20 REALTIME
              </span>
            </div>
            <p className="text-[10px] text-[#94A3B8] uppercase tracking-widest">
              Live Satellite Clock & Ephemeris Error Intelligence
            </p>
          </div>
        </div>

        {/* Dynamic Telemetry Box with live micro-animations */}
        <div className="hidden lg:flex items-center space-x-6 pr-2">
          <div className="text-right">
            <div className="text-[10px] text-[#94A3B8] uppercase tracking-wider flex items-center justify-end gap-1">
              <span>Avg Clock Error</span>
              <span className="w-1.5 h-1.5 rounded-full bg-[#4ADE80] animate-pulse"></span>
            </div>
            <div className="text-[15px] font-mono font-bold text-[#4ADE80] transition-all">
              {avgClockErrorNs.toFixed(4)} ns
            </div>
          </div>
          <div className="w-[1px] h-6 bg-[#2D3748]"></div>
          <div className="text-right">
            <div className="text-[10px] text-[#94A3B8] uppercase tracking-wider flex items-center justify-end gap-1">
              <span>Avg Orbit Error</span>
              <span className="w-1.5 h-1.5 rounded-full bg-[#38BDF8] animate-pulse"></span>
            </div>
            <div className="text-[15px] font-mono font-bold text-[#38BDF8] transition-all">
              {(avgOrbitErrorM * 100).toFixed(2)} cm
            </div>
          </div>
          <div className="w-[1px] h-6 bg-[#2D3748]"></div>
          <div className="text-right">
            <div className="text-[10px] text-[#94A3B8] uppercase tracking-wider">System Health</div>
            <div className={`text-[15px] font-semibold font-mono ${
              systemHealth === 'NOMINAL' ? 'text-[#4ADE80]' : systemHealth === 'WATCH' ? 'text-[#FBBF24]' : 'text-[#F87171]'
            }`}>
              {systemHealth}
            </div>
          </div>
        </div>
      </div>

      {/* Tab Navigation Strip */}
      <div className="px-6 pb-2.5 flex items-center space-x-1.5 overflow-x-auto border-t border-[#1E293B]/60 pt-2">
        <button
          onClick={() => setActiveTab('dashboard')}
          className={`flex items-center space-x-1.5 px-3 py-1.5 rounded text-xs font-medium transition-all ${
            activeTab === 'dashboard'
              ? 'bg-[#1E293B] text-[#38BDF8] border border-[#38BDF8]/40 shadow-sm'
              : 'text-[#94A3B8] hover:bg-[#1E293B]/60 hover:text-[#F8FAFC]'
          }`}
        >
          <Activity className="w-3.5 h-3.5" />
          <span>Dashboard</span>
        </button>

        <button
          onClick={() => setActiveTab('g12track')}
          className={`flex items-center space-x-1.5 px-3 py-1.5 rounded text-xs font-medium transition-all ${
            activeTab === 'g12track'
              ? 'bg-[#0369A1] text-white font-bold shadow-md border border-[#38BDF8]'
              : 'bg-[#0B0E14] text-[#38BDF8] border border-[#1E293B] hover:bg-[#1E293B]/80'
          }`}
        >
          <span className="w-2 h-2 rounded-full bg-[#4ADE80] animate-pulse"></span>
          <Satellite className="w-3.5 h-3.5" />
          <span>G12 Live Orbit & Reach</span>
        </button>

        <button
          onClick={() => setActiveTab('detail')}
          className={`flex items-center space-x-1.5 px-3 py-1.5 rounded text-xs font-medium transition-all ${
            activeTab === 'detail'
              ? 'bg-[#1E293B] text-[#38BDF8] border border-[#38BDF8]/40 shadow-sm'
              : 'text-[#94A3B8] hover:bg-[#1E293B]/60 hover:text-[#F8FAFC]'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Telemetry ({selectedSatId})</span>
        </button>

        <button
          onClick={() => setActiveTab('forecast')}
          className={`flex items-center space-x-1.5 px-3 py-1.5 rounded text-xs font-medium transition-all ${
            activeTab === 'forecast'
              ? 'bg-[#0369A1] text-white font-semibold shadow-sm'
              : 'text-[#94A3B8] hover:bg-[#1E293B]/60 hover:text-[#F8FAFC]'
          }`}
        >
          <TrendingUp className="w-3.5 h-3.5" />
          <span>Forecast Lab</span>
        </button>

        <button
          onClick={() => setActiveTab('globe')}
          className={`flex items-center space-x-1.5 px-3 py-1.5 rounded text-xs font-medium transition-all ${
            activeTab === 'globe'
              ? 'bg-[#1E293B] text-[#38BDF8] border border-[#38BDF8]/40 shadow-sm'
              : 'text-[#94A3B8] hover:bg-[#1E293B]/60 hover:text-[#F8FAFC]'
          }`}
        >
          <Globe className="w-3.5 h-3.5" />
          <span>3D Orbit</span>
        </button>
      </div>
    </header>
  );
};

import React, { useState, useEffect } from 'react';
import { 
  calculateG12State, 
  predictPassForWaypoint, 
  RegionalPassPrediction, 
  RegionalWaypoint, 
  TARGET_REGIONS,
  G12LiveState 
} from '../gnss/liveTrackingService';
import { 
  Satellite, 
  Clock, 
  Orbit, 
  MapPin, 
  Compass, 
  Activity, 
  Radio, 
  Search, 
  TrendingUp, 
  ShieldCheck, 
  Zap, 
  ArrowRight,
  Sparkles,
  ChevronRight,
  Globe,
  Target
} from 'lucide-react';

interface G12LiveTrackerViewProps {
  liveTimestampMs?: number;
  tickCount?: number;
}

export const G12LiveTrackerView: React.FC<G12LiveTrackerViewProps> = ({
  liveTimestampMs = Date.now(),
  tickCount = 1
}) => {
  const [g12Data, setG12Data] = useState<G12LiveState>(() => calculateG12State(liveTimestampMs));
  const [selectedWaypointId, setSelectedWaypointId] = useState<string>('india-delhi');
  
  // Custom location predictor input
  const [customLat, setCustomLat] = useState<string>('28.6139');
  const [customLon, setCustomLon] = useState<string>('77.2090');
  const [customName, setCustomName] = useState<string>('Target Station');
  const [customPrediction, setCustomPrediction] = useState<RegionalPassPrediction | null>(null);
  const [isCalculatingCustom, setIsCalculatingCustom] = useState<boolean>(false);

  // Synchronous tick update for high precision
  useEffect(() => {
    const nextState = calculateG12State(liveTimestampMs);
    setG12Data(nextState);

    // If custom waypoint exists, update it too
    if (customPrediction) {
      const pred = predictPassForWaypoint(
        liveTimestampMs,
        nextState.latitude,
        nextState.longitude,
        nextState.velocityKmS,
        nextState.clockBiasNs,
        customPrediction.waypoint
      );
      setCustomPrediction(pred);
    }
  }, [liveTimestampMs, tickCount]);

  const handleCalculateCustomPass = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const lat = parseFloat(customLat);
    const lon = parseFloat(customLon);
    if (isNaN(lat) || isNaN(lon)) return;

    setIsCalculatingCustom(true);
    const wp: RegionalWaypoint = {
      id: `custom-${Date.now()}`,
      name: customName || `Location (${lat.toFixed(2)}°, ${lon.toFixed(2)}°)`,
      country: 'Custom Target',
      latitude: lat,
      longitude: lon,
      flag: '📍'
    };

    const pred = predictPassForWaypoint(
      liveTimestampMs,
      g12Data.latitude,
      g12Data.longitude,
      g12Data.velocityKmS,
      g12Data.clockBiasNs,
      wp
    );

    setCustomPrediction(pred);
    setIsCalculatingCustom(false);
  };

  const selectedPass = g12Data.regionalPasses.find(p => p.waypoint.id === selectedWaypointId) || g12Data.regionalPasses[0];

  // World Map Dimensions
  const mapWidth = 900;
  const mapHeight = 450;

  const latToY = (lat: number) => {
    return ((90 - lat) / 180) * mapHeight;
  };

  const lonToX = (lon: number) => {
    return ((lon + 180) / 360) * mapWidth;
  };

  // Render SVG Ground Track Path
  const renderGroundTrackSvgPath = (points: Array<{ lat: number; lng: number }>) => {
    if (points.length < 2) return '';
    let d = '';
    for (let i = 0; i < points.length; i++) {
      const x = lonToX(points[i].lng);
      const y = latToY(points[i].lat);
      if (i === 0) {
        d += `M ${x} ${y}`;
      } else {
        // Prevent wrapping line across the map edge
        if (Math.abs(points[i].lng - points[i - 1].lng) > 180) {
          d += ` M ${x} ${y}`;
        } else {
          d += ` L ${x} ${y}`;
        }
      }
    }
    return d;
  };

  const pastPathStr = renderGroundTrackSvgPath(g12Data.groundTrackPast);
  const futurePathStr = renderGroundTrackSvgPath(g12Data.groundTrackFuture.map(p => ({ lat: p.lat, lng: p.lng })));

  return (
    <div className="space-y-6 font-sans">
      {/* Hero Mission Control Header for G12 GPS III */}
      <div className="bg-[#0F172A] border border-[#2D3748] p-6 shadow-xl relative overflow-hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between border-b border-[#1E293B] pb-5 gap-4">
          <div>
            <div className="flex items-center space-x-3">
              <span className="px-2.5 py-1 bg-[#0369A1] text-white text-xs font-mono font-bold uppercase rounded tracking-wider flex items-center gap-1.5">
                <Satellite className="w-3.5 h-3.5" />
                G12 (PRN 12)
              </span>
              <h1 className="text-xl font-bold text-[#F8FAFC] uppercase tracking-wider">
                GPS III-03 (USA 309) Live Orbit & Reach Predictor
              </h1>
              <span className="px-2 py-0.5 bg-[#064E3B] text-[#4ADE80] text-[10px] font-mono border border-[#4ADE80]/30 rounded uppercase flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-[#4ADE80] animate-ping"></span>
                Active Live Stream
              </span>
            </div>
            <p className="text-xs text-[#94A3B8] mt-1.5 font-mono">
              NORAD ID: <span className="text-[#38BDF8]">45157</span> | COSPAR: <span className="text-[#F8FAFC]">2020-041A</span> | Block: <span className="text-[#F8FAFC]">GPS III SV-03</span> | Clock: <span className="text-[#4ADE80]">Rubidium RAFS</span> | Slot: <span className="text-[#FBBF24]">Plane B2</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="bg-[#0B0E14] border border-[#1E293B] px-3 py-1.5 rounded text-right font-mono">
              <span className="text-[10px] text-[#64748B] block uppercase">Live Epoch UTC</span>
              <span className="text-xs font-bold text-[#38BDF8]">{g12Data.currentUtc.replace('T', ' ').substring(0, 19)}</span>
            </div>
            <div className="bg-[#0B0E14] border border-[#1E293B] px-3 py-1.5 rounded text-right font-mono">
              <span className="text-[10px] text-[#64748B] block uppercase">Orbital Speed</span>
              <span className="text-xs font-bold text-[#4ADE80]">{g12Data.velocityKmS} km/s</span>
            </div>
          </div>
        </div>

        {/* 5 Instantaneous Real-Time Parameter Readouts */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mt-5">
          <div className="bg-[#0B0E14] border border-[#1E293B] p-3.5">
            <div className="flex items-center justify-between text-[#64748B] text-[10px] uppercase font-mono">
              <span>Sub-Sat Coordinates</span>
              <Compass className="w-3.5 h-3.5 text-[#38BDF8]" />
            </div>
            <div className="text-base font-bold text-[#38BDF8] font-mono mt-1">
              {g12Data.latitude > 0 ? `+${g12Data.latitude}°` : `${g12Data.latitude}°`}, {g12Data.longitude > 0 ? `+${g12Data.longitude}°` : `${g12Data.longitude}°`}
            </div>
            <div className="text-[10px] text-[#94A3B8] font-mono mt-0.5">Alt: {g12Data.altitudeKm.toLocaleString()} km</div>
          </div>

          <div className="bg-[#0B0E14] border border-[#1E293B] p-3.5">
            <div className="flex items-center justify-between text-[#64748B] text-[10px] uppercase font-mono">
              <span>Atomic Clock Bias</span>
              <Clock className="w-3.5 h-3.5 text-[#4ADE80]" />
            </div>
            <div className="text-base font-bold text-[#4ADE80] font-mono mt-1">
              {g12Data.clockBiasNs > 0 ? `+${g12Data.clockBiasNs}` : g12Data.clockBiasNs} <span className="text-xs text-[#94A3B8]">ns</span>
            </div>
            <div className="text-[10px] text-[#4ADE80]/80 font-mono mt-0.5">
              Jitter: {g12Data.allanDeviationJitterNs > 0 ? `+${g12Data.allanDeviationJitterNs}` : g12Data.allanDeviationJitterNs} ns
            </div>
          </div>

          <div className="bg-[#0B0E14] border border-[#1E293B] p-3.5">
            <div className="flex items-center justify-between text-[#64748B] text-[10px] uppercase font-mono">
              <span>3D Orbit Ephemeris</span>
              <Orbit className="w-3.5 h-3.5 text-[#38BDF8]" />
            </div>
            <div className="text-base font-bold text-[#38BDF8] font-mono mt-1">
              {(g12Data.orbit3DErrorM * 100).toFixed(2)} <span className="text-xs text-[#94A3B8]">cm</span>
            </div>
            <div className="text-[10px] text-[#94A3B8] font-mono mt-0.5">
              Broadcast vs SP3 Truth
            </div>
          </div>

          <div className="bg-[#0B0E14] border border-[#1E293B] p-3.5">
            <div className="flex items-center justify-between text-[#64748B] text-[10px] uppercase font-mono">
              <span>Radial / Along / Cross</span>
              <Activity className="w-3.5 h-3.5 text-[#FBBF24]" />
            </div>
            <div className="text-sm font-bold text-[#F8FAFC] font-mono mt-1">
              <span className="text-[#4ADE80]">{(g12Data.radialErrorM * 100).toFixed(1)}</span> / <span className="text-[#FBBF24]">{(g12Data.alongTrackErrorM * 100).toFixed(1)}</span> / <span className="text-[#38BDF8]">{(g12Data.crossTrackErrorM * 100).toFixed(1)}</span> <span className="text-xs text-[#94A3B8]">cm</span>
            </div>
            <div className="text-[10px] text-[#94A3B8] font-mono mt-0.5">RTN Frame Breakdown</div>
          </div>

          <div className="bg-[#0B0E14] border border-[#1E293B] p-3.5">
            <div className="flex items-center justify-between text-[#64748B] text-[10px] uppercase font-mono">
              <span>Instantaneous URE</span>
              <ShieldCheck className="w-3.5 h-3.5 text-[#4ADE80]" />
            </div>
            <div className="text-base font-bold text-[#4ADE80] font-mono mt-1">
              {g12Data.ureMeters.toFixed(3)} <span className="text-xs text-[#94A3B8]">m</span>
            </div>
            <div className="text-[10px] text-[#4ADE80]/80 font-mono mt-0.5">User Range Error</div>
          </div>
        </div>
      </div>

      {/* Interactive 2D World Ground Track & Orbit Path Map */}
      <div className="bg-[#0F172A] border border-[#2D3748] p-6 shadow-md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-[#1E293B] pb-4 gap-3">
          <div>
            <div className="flex items-center space-x-2">
              <Globe className="w-4 h-4 text-[#38BDF8]" />
              <h2 className="text-sm font-bold text-[#F8FAFC] uppercase tracking-wider">
                Live G12 World Ground Track & Regional Projections
              </h2>
            </div>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              Live orbital progression across India, Japan, USA, Europe, and global IGS ground tracking stations.
            </p>
          </div>

          <div className="flex items-center space-x-4 text-xs font-mono text-[#94A3B8]">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-1 bg-[#64748B] rounded"></span> Past Track (-4h)
            </span>
            <span className="flex items-center gap-1.5 text-[#38BDF8]">
              <span className="w-2.5 h-1 bg-[#38BDF8] rounded"></span> Projected (+8h)
            </span>
            <span className="flex items-center gap-1.5 text-[#4ADE80]">
              <span className="w-2 h-2 rounded-full bg-[#4ADE80] animate-ping"></span> G12 Live Point
            </span>
          </div>
        </div>

        {/* 2D Equirectangular World Ground Track SVG Map */}
        <div className="mt-4 bg-[#080B10] border border-[#1E293B] rounded p-2 overflow-x-auto">
          <svg viewBox={`0 0 ${mapWidth} ${mapHeight}`} className="w-full h-auto min-w-[700px] select-none">
            {/* Background Grid */}
            <rect x="0" y="0" width={mapWidth} height={mapHeight} fill="#080B10" />
            
            {/* Latitude Grid Lines (Equator, Tropics, Poles) */}
            {[-60, -30, 0, 30, 60].map(lat => (
              <g key={`lat-${lat}`}>
                <line
                  x1="0"
                  y1={latToY(lat)}
                  x2={mapWidth}
                  y2={latToY(lat)}
                  stroke={lat === 0 ? '#334155' : '#1E293B'}
                  strokeDasharray={lat === 0 ? 'none' : '3,3'}
                  strokeWidth="1"
                />
                <text x="5" y={latToY(lat) - 3} fill="#475569" fontSize="8" fontFamily="monospace">
                  {lat === 0 ? 'EQUATOR 0°' : `${Math.abs(lat)}°${lat > 0 ? 'N' : 'S'}`}
                </text>
              </g>
            ))}

            {/* Longitude Grid Lines (Prime Meridian, 90W, 90E, 180) */}
            {[-120, -60, 0, 60, 120].map(lon => (
              <g key={`lon-${lon}`}>
                <line
                  x1={lonToX(lon)}
                  y1="0"
                  x2={lonToX(lon)}
                  y2={mapHeight}
                  stroke={lon === 0 ? '#334155' : '#1E293B'}
                  strokeDasharray={lon === 0 ? 'none' : '3,3'}
                  strokeWidth="1"
                />
                <text x={lonToX(lon) + 4} y="12" fill="#475569" fontSize="8" fontFamily="monospace">
                  {lon === 0 ? '0° UTC' : `${Math.abs(lon)}°${lon > 0 ? 'E' : 'W'}`}
                </text>
              </g>
            ))}

            {/* Continent Outlines (Approximated vector landmasses) */}
            {/* North America */}
            <path d="M 120 70 Q 200 60 260 110 Q 240 180 180 190 Q 140 160 120 70 Z" fill="#141E30" stroke="#1E293B" />
            {/* South America */}
            <path d="M 230 220 Q 300 240 280 340 Q 240 400 220 330 Q 200 240 230 220 Z" fill="#141E30" stroke="#1E293B" />
            {/* Europe */}
            <path d="M 430 80 Q 500 70 510 130 Q 450 150 420 120 Z" fill="#141E30" stroke="#1E293B" />
            {/* Africa */}
            <path d="M 420 150 Q 510 150 520 250 Q 480 340 430 320 Q 400 220 420 150 Z" fill="#141E30" stroke="#1E293B" />
            {/* Asia & India */}
            <path d="M 520 70 Q 750 60 760 160 Q 660 220 620 180 Q 560 210 520 140 Z" fill="#141E30" stroke="#1E293B" />
            {/* India Subcontinent */}
            <path d="M 610 160 L 660 160 L 640 220 Z" fill="#1A2744" stroke="#2563EB" strokeWidth="1" />
            {/* Japan Archipelago */}
            <path d="M 770 120 Q 790 140 780 160" stroke="#2563EB" strokeWidth="3" fill="none" />
            {/* Australia */}
            <path d="M 700 270 Q 780 270 770 340 Q 700 350 690 300 Z" fill="#141E30" stroke="#1E293B" />

            {/* Past Ground Track Trail */}
            {pastPathStr && (
              <path
                d={pastPathStr}
                fill="none"
                stroke="#64748B"
                strokeWidth="1.5"
                strokeDasharray="4,4"
                opacity="0.6"
              />
            )}

            {/* Projected Future Ground Track */}
            {futurePathStr && (
              <path
                d={futurePathStr}
                fill="none"
                stroke="#38BDF8"
                strokeWidth="2"
                opacity="0.85"
              />
            )}

            {/* Earth Visibility Footprint of G12 (~8,500 km ground radius) */}
            <circle
              cx={lonToX(g12Data.longitude)}
              cy={latToY(g12Data.latitude)}
              r="75"
              fill="#38BDF8"
              fillOpacity="0.08"
              stroke="#38BDF8"
              strokeWidth="1"
              strokeDasharray="3,3"
            />

            {/* Regional Waypoint Markers on Map */}
            {TARGET_REGIONS.map(wp => {
              const x = lonToX(wp.longitude);
              const y = latToY(wp.latitude);
              const isSelected = wp.id === selectedWaypointId;
              const isKeyTarget = wp.id === 'india-delhi' || wp.id === 'japan-tokyo';

              return (
                <g 
                  key={wp.id} 
                  className="cursor-pointer"
                  onClick={() => setSelectedWaypointId(wp.id)}
                >
                  <circle
                    cx={x}
                    cy={y}
                    r={isSelected ? '6' : isKeyTarget ? '4' : '3'}
                    fill={isSelected ? '#FBBF24' : isKeyTarget ? '#4ADE80' : '#38BDF8'}
                    stroke="#0B0E14"
                    strokeWidth="1.5"
                  />
                  {isSelected && (
                    <circle
                      cx={x}
                      cy={y}
                      r="12"
                      fill="none"
                      stroke="#FBBF24"
                      strokeWidth="1"
                      opacity="0.8"
                      className="animate-ping"
                    />
                  )}
                  <text
                    x={x + 7}
                    y={y + 3}
                    fill={isSelected ? '#FBBF24' : isKeyTarget ? '#F8FAFC' : '#94A3B8'}
                    fontSize={isKeyTarget ? '10' : '8'}
                    fontWeight={isKeyTarget ? 'bold' : 'normal'}
                    fontFamily="monospace"
                  >
                    {wp.flag} {wp.name}
                  </text>
                </g>
              );
            })}

            {/* Custom Location Pin if Present */}
            {customPrediction && (
              <g>
                <circle
                  cx={lonToX(customPrediction.waypoint.longitude)}
                  cy={latToY(customPrediction.waypoint.latitude)}
                  r="7"
                  fill="#EC4899"
                  stroke="#FFFFFF"
                  strokeWidth="2"
                />
                <text
                  x={lonToX(customPrediction.waypoint.longitude) + 8}
                  y={latToY(customPrediction.waypoint.latitude) + 4}
                  fill="#EC4899"
                  fontSize="10"
                  fontWeight="bold"
                  fontFamily="monospace"
                >
                  📍 {customPrediction.waypoint.name}
                </text>
              </g>
            )}

            {/* Current Real-Time G12 Sub-Satellite Marker */}
            <g>
              <circle
                cx={lonToX(g12Data.longitude)}
                cy={latToY(g12Data.latitude)}
                r="7"
                fill="#4ADE80"
                stroke="#0B0E14"
                strokeWidth="2"
              />
              <circle
                cx={lonToX(g12Data.longitude)}
                cy={latToY(g12Data.latitude)}
                r="18"
                fill="none"
                stroke="#4ADE80"
                strokeWidth="1.5"
                opacity="0.9"
                className="animate-ping"
              />
              <text
                x={lonToX(g12Data.longitude) + 10}
                y={latToY(g12Data.latitude) - 8}
                fill="#4ADE80"
                fontSize="11"
                fontWeight="bold"
                fontFamily="monospace"
              >
                🛰️ G12 (GPS III)
              </text>
            </g>
          </svg>
        </div>
      </div>

      {/* "WHEN IT REACHES" REGIONAL PASSAGE & COUNTDOWN SECTION */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Spotlight on India, Japan, and Selected Waypoints */}
        <div className="lg:col-span-7 bg-[#0F172A] border border-[#2D3748] p-6 shadow-md space-y-5">
          <div className="flex items-center justify-between border-b border-[#1E293B] pb-3">
            <div>
              <h2 className="text-sm font-bold text-[#F8FAFC] uppercase tracking-wider flex items-center gap-2">
                <Target className="w-4 h-4 text-[#FBBF24]" />
                <span>Geographic Reach & Regional Passage Predictions</span>
              </h2>
              <p className="text-xs text-[#94A3B8] mt-0.5">
                Exact arrival timestamps, time remaining, distance, and projected error decomposition.
              </p>
            </div>
            <span className="text-[10px] font-mono text-[#64748B] uppercase">Kepler-SGP4 Engine</span>
          </div>

          {/* Quick Country Selector Buttons (India & Japan Featured) */}
          <div className="flex flex-wrap gap-2">
            {TARGET_REGIONS.slice(0, 8).map(wp => (
              <button
                key={wp.id}
                onClick={() => setSelectedWaypointId(wp.id)}
                className={`px-3 py-1.5 text-xs font-mono rounded border transition-colors flex items-center gap-1.5 ${
                  selectedWaypointId === wp.id
                    ? 'bg-[#0369A1] text-white border-[#38BDF8] font-bold shadow'
                    : 'bg-[#0B0E14] text-[#94A3B8] border-[#1E293B] hover:text-[#F8FAFC]'
                }`}
              >
                <span>{wp.flag}</span>
                <span>{wp.name}</span>
                {wp.country === 'India' || wp.country === 'Japan' ? (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#4ADE80]"></span>
                ) : null}
              </button>
            ))}
          </div>

          {/* Active Waypoint Spotlight Card */}
          {selectedPass && (
            <div className="bg-[#0B0E14] border border-[#38BDF8]/40 p-5 rounded-lg space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-[#1E293B] pb-3 gap-2">
                <div className="flex items-center space-x-2.5">
                  <span className="text-2xl">{selectedPass.waypoint.flag}</span>
                  <div>
                    <div className="text-sm font-bold text-[#F8FAFC]">
                      {selectedPass.waypoint.name} ({selectedPass.waypoint.country})
                    </div>
                    <div className="text-[11px] text-[#64748B] font-mono">
                      Target Coordinates: {selectedPass.waypoint.latitude.toFixed(4)}°N, {selectedPass.waypoint.longitude.toFixed(4)}°E
                    </div>
                  </div>
                </div>

                <div className="text-right">
                  <span className="text-[10px] text-[#64748B] uppercase font-mono block">Status</span>
                  <span className={`px-2 py-0.5 text-xs font-mono font-bold rounded border ${
                    selectedPass.isCurrentlyVisible
                      ? 'bg-[#064E3B] text-[#4ADE80] border-[#4ADE80]/40'
                      : 'bg-[#0369A1]/30 text-[#38BDF8] border-[#38BDF8]/40'
                  }`}>
                    {selectedPass.isCurrentlyVisible ? 'IN ACTIVE SKY VIEW' : 'APPROACHING'}
                  </span>
                </div>
              </div>

              {/* Time to Reach & Exact Arrival Time (Highlighted) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="bg-[#0F172A] border border-[#1E293B] p-3 rounded">
                  <span className="text-[10px] text-[#64748B] uppercase font-mono block">Time to Reach Location</span>
                  <div className="text-xl font-bold text-[#FBBF24] font-mono mt-0.5 flex items-center gap-2">
                    <Clock className="w-4 h-4 text-[#FBBF24]" />
                    <span>{selectedPass.timeToReachFormatted}</span>
                  </div>
                  <span className="text-[10px] text-[#94A3B8] font-mono">
                    ({selectedPass.timeToReachSeconds.toLocaleString()} s from now · simulated clock)
                  </span>
                </div>

                <div className="bg-[#0F172A] border border-[#1E293B] p-3 rounded">
                  <span className="text-[10px] text-[#64748B] uppercase font-mono block">Exact Arrival Time (UTC)</span>
                  <div className="text-base font-bold text-[#38BDF8] font-mono mt-0.5">
                    {selectedPass.exactArrivalTimeUtc.replace('T', ' ').substring(0, 19)} UTC
                  </div>
                  <span className="text-[10px] text-[#4ADE80] font-mono">
                    Ground Distance: {selectedPass.groundDistanceKm.toLocaleString()} km
                  </span>
                </div>
              </div>

              {/* Flight Dynamics & Projected Error Breakdown at Arrival Time */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-xs">
                <div className="bg-[#0F172A] p-2.5 border border-[#1E293B] rounded">
                  <span className="text-[#64748B] text-[10px] block">Max Elevation</span>
                  <span className="text-[#F8FAFC] font-bold text-sm">{selectedPass.maxElevationDeg}°</span>
                  <span className="text-[10px] text-[#64748B] block mt-0.5">Azimuth: {selectedPass.azimuthDeg}°</span>
                </div>

                <div className="bg-[#0F172A] p-2.5 border border-[#1E293B] rounded">
                  <span className="text-[#64748B] text-[10px] block">Predicted Clock Bias</span>
                  <span className="text-[#4ADE80] font-bold text-sm">+{selectedPass.predictedClockErrorNs} ns</span>
                  <span className="text-[10px] text-[#64748B] block mt-0.5">{(selectedPass.predictedClockErrorNs * 0.299792).toFixed(2)}m Range</span>
                </div>

                <div className="bg-[#0F172A] p-2.5 border border-[#1E293B] rounded">
                  <span className="text-[#64748B] text-[10px] block">Radial / Along / Cross</span>
                  <span className="text-[#F8FAFC] font-bold text-xs">
                    <span className="text-[#4ADE80]">{selectedPass.predictedRadialErrorCm}</span> / <span className="text-[#FBBF24]">{selectedPass.predictedAlongTrackErrorCm}</span> / <span className="text-[#38BDF8]">{selectedPass.predictedCrossTrackErrorCm}</span> cm
                  </span>
                  <span className="text-[10px] text-[#64748B] block mt-0.5">RTN Frame Discrepancy</span>
                </div>

                <div className="bg-[#0F172A] p-2.5 border border-[#1E293B] rounded">
                  <span className="text-[#64748B] text-[10px] block">Projected URE</span>
                  <span className="text-[#38BDF8] font-bold text-sm">{selectedPass.predictedUreM} m</span>
                  <span className="text-[10px] text-[#4ADE80] block mt-0.5">High Integrity</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right: Custom Location Predictor Form */}
        <div className="lg:col-span-5 bg-[#0F172A] border border-[#2D3748] p-6 shadow-md space-y-4">
          <div className="border-b border-[#1E293B] pb-3">
            <h2 className="text-sm font-bold text-[#F8FAFC] uppercase tracking-wider flex items-center gap-2">
              <Search className="w-4 h-4 text-[#38BDF8]" />
              <span>Custom Location Reach Predictor</span>
            </h2>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              Enter any coordinate on Earth to calculate when G12 reaches and its projected error metrics.
            </p>
          </div>

          <form onSubmit={handleCalculateCustomPass} className="space-y-3 font-mono text-xs">
            <div>
              <label className="text-[10px] text-[#64748B] block uppercase mb-1">Target Name / Country</label>
              <input
                type="text"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="e.g. Mumbai, India or Tokyo, Japan"
                className="w-full bg-[#0B0E14] border border-[#2D3748] rounded px-3 py-2 text-[#F8FAFC] focus:border-[#38BDF8] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] text-[#64748B] block uppercase mb-1">Latitude (°)</label>
                <input
                  type="number"
                  step="0.0001"
                  value={customLat}
                  onChange={(e) => setCustomLat(e.target.value)}
                  placeholder="e.g. 28.6139"
                  className="w-full bg-[#0B0E14] border border-[#2D3748] rounded px-3 py-2 text-[#F8FAFC] focus:border-[#38BDF8] focus:outline-none"
                />
              </div>

              <div>
                <label className="text-[10px] text-[#64748B] block uppercase mb-1">Longitude (°)</label>
                <input
                  type="number"
                  step="0.0001"
                  value={customLon}
                  onChange={(e) => setCustomLon(e.target.value)}
                  placeholder="e.g. 77.2090"
                  className="w-full bg-[#0B0E14] border border-[#2D3748] rounded px-3 py-2 text-[#F8FAFC] focus:border-[#38BDF8] focus:outline-none"
                />
              </div>
            </div>

            {/* Quick Presets for India & Japan */}
            <div className="flex items-center gap-1.5 pt-1">
              <span className="text-[10px] text-[#64748B]">Presets:</span>
              <button
                type="button"
                onClick={() => {
                  setCustomName('New Delhi, India');
                  setCustomLat('28.6139');
                  setCustomLon('77.2090');
                }}
                className="px-2 py-0.5 bg-[#0B0E14] hover:bg-[#1E293B] text-[#4ADE80] border border-[#1E293B] rounded text-[10px]"
              >
                🇮🇳 New Delhi
              </button>
              <button
                type="button"
                onClick={() => {
                  setCustomName('Tokyo, Japan');
                  setCustomLat('35.6762');
                  setCustomLon('139.6503');
                }}
                className="px-2 py-0.5 bg-[#0B0E14] hover:bg-[#1E293B] text-[#38BDF8] border border-[#1E293B] rounded text-[10px]"
              >
                🇯🇵 Tokyo
              </button>
            </div>

            <button
              type="submit"
              disabled={isCalculatingCustom}
              className="w-full mt-2 py-2.5 bg-[#0369A1] hover:bg-[#0284C7] text-white font-bold rounded flex items-center justify-center space-x-2 transition-colors uppercase tracking-wider text-xs shadow-md"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>Calculate Reach Time & Flight Errors</span>
            </button>
          </form>

          {/* Custom Calculation Result Card */}
          {customPrediction && (
            <div className="bg-[#0B0E14] border border-[#EC4899]/40 p-4 rounded-lg space-y-2.5 font-mono text-xs mt-3">
              <div className="flex items-center justify-between border-b border-[#1E293B] pb-2">
                <span className="font-bold text-[#EC4899] flex items-center gap-1">
                  <span>📍</span> {customPrediction.waypoint.name}
                </span>
                <span className="text-[10px] text-[#4ADE80] font-bold">
                  {customPrediction.timeToReachFormatted} Remaining
                </span>
              </div>

              <div className="space-y-1 text-[11px]">
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Exact Arrival UTC:</span>
                  <span className="text-[#38BDF8] font-bold">
                    {customPrediction.exactArrivalTimeUtc.replace('T', ' ').substring(0, 19)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Ground Distance:</span>
                  <span className="text-[#F8FAFC]">{customPrediction.groundDistanceKm.toLocaleString()} km</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Predicted Clock Bias:</span>
                  <span className="text-[#4ADE80]">+{customPrediction.predictedClockErrorNs} ns</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Radial / Along / Cross:</span>
                  <span className="text-[#F8FAFC]">
                    {customPrediction.predictedRadialErrorCm} / {customPrediction.predictedAlongTrackErrorCm} / {customPrediction.predictedCrossTrackErrorCm} cm
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Predicted URE:</span>
                  <span className="text-[#38BDF8] font-bold">{customPrediction.predictedUreM} m</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* DISTANCE MILESTONE PROJECTION TABLE (+500 km, +1000 km, +2500 km, +5000 km, +10000 km) */}
      <div className="bg-[#0F172A] border border-[#2D3748] p-6 shadow-md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-[#1E293B] pb-4 gap-2">
          <div>
            <h2 className="text-sm font-bold text-[#F8FAFC] uppercase tracking-wider flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#38BDF8]" />
              <span>Orbital Distance Milestone Projection Table</span>
            </h2>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              Exact calculations when G12 advances +500 km, +1,000 km, +2,500 km, +5,000 km, and +10,000 km along its flight trajectory.
            </p>
          </div>
          <span className="text-xs font-mono text-[#4ADE80] bg-[#064E3B]/40 px-2.5 py-1 rounded border border-[#4ADE80]/30">
            Current Orbital Speed: {g12Data.velocityKmS} km/s
          </span>
        </div>

        <div className="overflow-x-auto mt-4">
          <table className="w-full text-left font-mono text-xs">
            <thead>
              <tr className="border-b border-[#1E293B] text-[#64748B] uppercase text-[10px] tracking-wider">
                <th className="py-2.5 px-3">Milestone</th>
                <th className="py-2.5 px-3">Time to Reach</th>
                <th className="py-2.5 px-3">Exact Arrival UTC</th>
                <th className="py-2.5 px-3">Projected Coordinates</th>
                <th className="py-2.5 px-3">Clock Bias & Jitter</th>
                <th className="py-2.5 px-3">Radial (cm)</th>
                <th className="py-2.5 px-3">Along-Track (cm)</th>
                <th className="py-2.5 px-3">Cross-Track (cm)</th>
                <th className="py-2.5 px-3">3D Orbit (cm)</th>
                <th className="py-2.5 px-3">URE (m)</th>
                <th className="py-2.5 px-3">Dominant Perturbation Force</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E293B]/60">
              {g12Data.distanceMilestones.map((m) => {
                const mins = Math.floor(m.secondsFromNow / 60);
                const secs = m.secondsFromNow % 60;
                return (
                  <tr key={m.distanceKm} className="hover:bg-[#1E293B]/50 transition-colors">
                    <td className="py-3 px-3">
                      <span className="px-2 py-0.5 bg-[#0369A1]/30 text-[#38BDF8] border border-[#38BDF8]/40 rounded font-bold">
                        +{m.distanceKm.toLocaleString()} km
                      </span>
                    </td>

                    <td className="py-3 px-3 font-semibold text-[#FBBF24]">
                      {mins > 0 ? `${mins}m ${secs}s` : `${secs}s`}
                    </td>

                    <td className="py-3 px-3 text-[#F8FAFC]">
                      {m.exactTimestampUtc.replace('T', ' ').substring(0, 19)}
                    </td>

                    <td className="py-3 px-3 text-[#38BDF8]">
                      {m.targetLatitude > 0 ? `+${m.targetLatitude}°` : `${m.targetLatitude}°`}, {m.targetLongitude > 0 ? `+${m.targetLongitude}°` : `${m.targetLongitude}°`}
                    </td>

                    <td className="py-3 px-3 text-[#4ADE80]">
                      +{m.clockBiasNs} ns <span className="text-[10px] text-[#64748B]">(±{m.clockJitterNs})</span>
                    </td>

                    <td className="py-3 px-3 text-[#4ADE80] font-semibold">
                      {m.radialErrorCm}
                    </td>

                    <td className="py-3 px-3 text-[#FBBF24] font-semibold">
                      {m.alongTrackErrorCm}
                    </td>

                    <td className="py-3 px-3 text-[#38BDF8] font-semibold">
                      {m.crossTrackErrorCm}
                    </td>

                    <td className="py-3 px-3 text-[#F8FAFC] font-bold">
                      {m.orbit3DErrorCm}
                    </td>

                    <td className="py-3 px-3 text-[#4ADE80] font-bold">
                      {m.ureMeters.toFixed(3)}
                    </td>

                    <td className="py-3 px-3 text-[#94A3B8] text-[11px]">
                      {m.dominantPerturbation}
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

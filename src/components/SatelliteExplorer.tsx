import React, { useState, useMemo } from 'react';
import { SatelliteSummary } from '../types/gnss';
import { 
  Search, 
  Filter, 
  ArrowUpDown
} from 'lucide-react';

interface SatelliteExplorerProps {
  satellites: SatelliteSummary[];
  onSelectSatellite: (id: string) => void;
  onLaunchForecast: (id: string) => void;
}

type SortField = 'satelliteId' | 'constellation' | 'healthScore' | 'currentClockErrorNs' | 'currentOrbit3DErrorMeters' | 'predicted30mErrorMeters' | 'riskLevel';

export const SatelliteExplorer: React.FC<SatelliteExplorerProps> = ({
  satellites,
  onSelectSatellite,
  onLaunchForecast
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [constellationFilter, setConstellationFilter] = useState<string>('ALL');
  const [riskFilter, setRiskFilter] = useState<string>('ALL');
  const [sortField, setSortField] = useState<SortField>('satelliteId');
  const [sortAsc, setSortAsc] = useState(true);

  const filteredSatellites = useMemo(() => {
    return satellites
      .filter((s) => {
        const matchesSearch = s.satelliteId.toLowerCase().includes(searchTerm.toLowerCase()) ||
          s.constellation.toLowerCase().includes(searchTerm.toLowerCase()) ||
          (s.orbitalSlot && s.orbitalSlot.toLowerCase().includes(searchTerm.toLowerCase()));

        const matchesConstellation = constellationFilter === 'ALL' || s.constellation === constellationFilter;
        const matchesRisk = riskFilter === 'ALL' || s.riskLevel === riskFilter;

        return matchesSearch && matchesConstellation && matchesRisk;
      })
      .sort((a, b) => {
        let valA: any = a[sortField];
        let valB: any = b[sortField];

        if (sortField === 'currentClockErrorNs') {
          valA = Math.abs(a.currentClockErrorNs);
          valB = Math.abs(b.currentClockErrorNs);
        }

        if (valA < valB) return sortAsc ? -1 : 1;
        if (valA > valB) return sortAsc ? 1 : -1;
        return 0;
      });
  }, [satellites, searchTerm, constellationFilter, riskFilter, sortField, sortAsc]);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(true);
    }
  };

  return (
    <div className="space-y-4">
      {/* Search & Filter Bar */}
      <div className="bg-[#0F172A] border border-[#2D3748] p-4 flex flex-col md:flex-row items-center justify-between gap-3 shadow-md">
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search PRN (e.g. G12, E01) or Slot..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-[#0B0E14] border border-[#1E293B] rounded pl-9 pr-3 py-1.5 text-xs font-mono text-[#F8FAFC] placeholder-[#64748B] focus:outline-none focus:border-[#38BDF8]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          <div className="flex items-center space-x-1.5 text-xs font-mono text-[#94A3B8]">
            <Filter className="w-3.5 h-3.5" />
            <span className="uppercase text-[10px]">Constellation:</span>
          </div>
          <select
            value={constellationFilter}
            onChange={(e) => setConstellationFilter(e.target.value)}
            className="bg-[#0B0E14] border border-[#1E293B] rounded px-2.5 py-1.5 text-xs font-mono text-[#F8FAFC] focus:outline-none focus:border-[#38BDF8]"
          >
            <option value="ALL">All Constellations</option>
            <option value="GPS">GPS Only</option>
            <option value="Galileo">Galileo Only</option>
            <option value="GLONASS">GLONASS Only</option>
          </select>

          <div className="flex items-center space-x-1.5 text-xs font-mono text-[#94A3B8] ml-2">
            <span className="uppercase text-[10px]">Risk:</span>
          </div>
          <select
            value={riskFilter}
            onChange={(e) => setRiskFilter(e.target.value)}
            className="bg-[#0B0E14] border border-[#1E293B] rounded px-2.5 py-1.5 text-xs font-mono text-[#F8FAFC] focus:outline-none focus:border-[#38BDF8]"
          >
            <option value="ALL">All Levels</option>
            <option value="LOW">Low Risk</option>
            <option value="MEDIUM">Medium / Watch</option>
            <option value="HIGH">High Risk</option>
          </select>
        </div>
      </div>

      {/* High-density Table */}
      <div className="bg-[#0F172A] border border-[#2D3748] overflow-hidden shadow-lg">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs font-mono">
            <thead>
              <tr className="bg-[#111827] border-b border-[#2D3748] text-[#64748B] uppercase select-none">
                <th onClick={() => handleSort('satelliteId')} className="py-3 px-4 cursor-pointer hover:text-[#F8FAFC]">
                  <div className="flex items-center space-x-1">
                    <span>PRN</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </div>
                </th>
                <th onClick={() => handleSort('constellation')} className="py-3 px-3 cursor-pointer hover:text-[#F8FAFC]">
                  <div className="flex items-center space-x-1">
                    <span>Constellation</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </div>
                </th>
                <th className="py-3 px-3 text-[#64748B]">Clock Standard</th>
                <th className="py-3 px-3 text-[#64748B]">Sub-Sat Lat/Lon</th>
                <th onClick={() => handleSort('currentClockErrorNs')} className="py-3 px-3 cursor-pointer hover:text-[#F8FAFC]">
                  <div className="flex items-center space-x-1">
                    <span>Clock Bias</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </div>
                </th>
                <th onClick={() => handleSort('currentOrbit3DErrorMeters')} className="py-3 px-3 cursor-pointer hover:text-[#F8FAFC]">
                  <div className="flex items-center space-x-1">
                    <span>Orbit 3D (RTN)</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </div>
                </th>
                <th onClick={() => handleSort('predicted30mErrorMeters')} className="py-3 px-3 cursor-pointer hover:text-[#F8FAFC]">
                  <div className="flex items-center space-x-1">
                    <span>30m Pred</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </div>
                </th>
                <th onClick={() => handleSort('healthScore')} className="py-3 px-3 cursor-pointer hover:text-[#F8FAFC]">
                  <div className="flex items-center space-x-1">
                    <span>Health</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </div>
                </th>
                <th onClick={() => handleSort('riskLevel')} className="py-3 px-3 cursor-pointer hover:text-[#F8FAFC]">
                  <div className="flex items-center space-x-1">
                    <span>Risk</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </div>
                </th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E293B]">
              {filteredSatellites.map((sat) => {
                const isWatch = sat.riskLevel === 'MEDIUM' || sat.riskLevel === 'HIGH';
                return (
                  <tr
                    key={sat.satelliteId}
                    className={`hover:bg-[#1E293B]/50 transition-colors ${
                      isWatch ? 'bg-[#1E293B]/20' : 'bg-[#0F172A]'
                    }`}
                  >
                    <td className="py-3 px-4 font-bold text-[#F8FAFC]">
                      <div className="flex items-center space-x-2">
                        <span className="px-2 py-0.5 bg-[#0B0E14] text-[#38BDF8] border border-[#2D3748] text-xs">
                          {sat.satelliteId}
                        </span>
                        <span className="text-[11px] text-[#64748B] font-normal">Slot {sat.orbitalSlot}</span>
                      </div>
                    </td>

                    <td className="py-3 px-3 text-[#F8FAFC]">
                      <div>{sat.constellation}</div>
                      <div className="text-[10px] text-[#64748B]">{sat.blockType}</div>
                    </td>

                    <td className="py-3 px-3 text-[#94A3B8] text-[11px]">
                      {sat.clockType}
                    </td>

                    <td className="py-3 px-3 text-[#38BDF8] font-mono text-[11px]">
                      {sat.latitudeDeg !== undefined && sat.longitudeDeg !== undefined ? (
                        <span>
                          {sat.latitudeDeg > 0 ? `+${sat.latitudeDeg.toFixed(4)}` : sat.latitudeDeg.toFixed(4)}°, {sat.longitudeDeg > 0 ? `+${sat.longitudeDeg.toFixed(4)}` : sat.longitudeDeg.toFixed(4)}°
                        </span>
                      ) : (
                        <span>Tracking</span>
                      )}
                    </td>

                    <td className="py-3 px-3 font-semibold">
                      <div className={Math.abs(sat.currentClockErrorNs) > 5 ? 'text-[#FBBF24] font-bold' : 'text-[#4ADE80]'}>
                        {sat.currentClockErrorNs > 0 ? `+${sat.currentClockErrorNs.toFixed(4)}` : sat.currentClockErrorNs.toFixed(4)} ns
                      </div>
                      <div className="text-[10px] text-[#64748B] font-normal">
                        ≈ {(sat.currentClockErrorMeters).toFixed(3)}m URE
                      </div>
                    </td>

                    <td className="py-3 px-3">
                      <div className={sat.currentOrbit3DErrorMeters > 1.0 ? 'text-[#FBBF24] font-bold' : 'text-[#38BDF8]'}>
                        {(sat.currentOrbit3DErrorMeters * 100).toFixed(2)} cm
                      </div>
                      <div className="text-[10px] text-[#64748B] font-normal">
                        R:{(sat.radialErrorMeters * 100).toFixed(2)}cm T:{(sat.alongTrackErrorMeters * 100).toFixed(2)}cm
                      </div>
                    </td>

                    <td className="py-3 px-3">
                      <div className="text-[#38BDF8] font-bold">
                        {sat.predicted30mErrorMeters.toFixed(2)} m
                      </div>
                      <div className="text-[10px] text-[#4ADE80]">
                        {sat.confidencePercent}% confidence
                      </div>
                    </td>

                    <td className="py-3 px-3">
                      <div className="flex items-center space-x-2">
                        <div className="w-16 bg-[#0B0E14] border border-[#1E293B] h-2 overflow-hidden">
                          <div
                            className={`h-full ${
                              sat.healthScore >= 80 ? 'bg-[#4ADE80]' : sat.healthScore >= 60 ? 'bg-[#FBBF24]' : 'bg-[#F87171]'
                            }`}
                            style={{ width: `${sat.healthScore}%` }}
                          />
                        </div>
                        <span className="text-[#F8FAFC] font-bold">{sat.healthScore}</span>
                      </div>
                    </td>

                    <td className="py-3 px-3">
                      <span className={`px-2 py-0.5 text-[10px] font-bold uppercase ${
                        sat.riskLevel === 'LOW'
                          ? 'bg-[#020617] text-[#4ADE80] border border-[#4ADE80]/30'
                          : 'bg-[#020617] text-[#FBBF24] border border-[#FBBF24]/40'
                      }`}>
                        {sat.riskLevel}
                      </span>
                    </td>

                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end space-x-1.5">
                        <button
                          onClick={() => onSelectSatellite(sat.satelliteId)}
                          className="px-2.5 py-1 bg-[#1E293B] hover:bg-[#334155] text-[#F8FAFC] text-[11px] font-mono transition-colors border border-[#2D3748]"
                        >
                          Deep Dive
                        </button>
                        <button
                          onClick={() => onLaunchForecast(sat.satelliteId)}
                          className="px-2.5 py-1 bg-[#0369A1] hover:bg-[#0284C7] text-white text-[11px] font-mono transition-colors"
                        >
                          Forecast
                        </button>
                      </div>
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

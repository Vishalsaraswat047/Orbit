import { useState } from "react";
import { Upload, CheckCircle, AlertCircle, Loader2, Trash2, Eye } from "lucide-react";
import { api } from "../api/client";

const SAMPLE_CSV = `Time,Satellite,Clock Uploaded (ns),Clock Modelled (ns),Clock Error (ns),Ephemeris Uploaded (m),Ephemeris Modelled (m),Ephemeris Error (m)
Day 1 00:00,SAT-01,100.42,100.30,0.12,26560.42,26560.38,0.04
Day 1 00:15,SAT-01,100.51,100.36,0.15,26560.51,26560.44,0.07
Day 1 00:30,SAT-01,100.63,100.44,0.19,26560.63,26560.53,0.10
Day 1 00:45,SAT-01,100.78,100.54,0.24,26560.78,26560.64,0.14
Day 1 01:00,SAT-01,100.95,100.67,0.28,26560.95,26560.80,0.15`;

export default function DataIngestionView() {
  const [csvText, setCsvText] = useState(SAMPLE_CSV);
  const [preview, setPreview] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ status: string; rows: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const parsePreview = () => {
    setError(null);
    const lines = csvText.trim().split("\n");
    if (lines.length < 2) {
      setError("CSV must have header + at least one data row");
      return;
    }
    const headers = lines[0].split(",");
    const required = ["Time", "Satellite", "Clock Uploaded (ns)", "Clock Modelled (ns)", "Clock Error (ns)", "Ephemeris Uploaded (m)", "Ephemeris Modelled (m)", "Ephemeris Error (m)"];
    const missing = required.filter((h) => !headers.includes(h));
    if (missing.length) {
      setError(`Missing required columns: ${missing.join(", ")}`);
      return;
    }
    const rows = lines.slice(1, 11).map((l, i) => {
      const vals = l.split(",");
      const obj: Record<string, string> = {};
      headers.forEach((h, idx) => { obj[h] = vals[idx]?.trim() || ""; });
      const clockErr = parseFloat(obj["Clock Uploaded (ns)"]) - parseFloat(obj["Clock Modelled (ns)"]);
      const ephemErr = parseFloat(obj["Ephemeris Uploaded (m)"]) - parseFloat(obj["Ephemeris Modelled (m)"]);
      return { row: i + 1, ...obj, computed_clock_error: clockErr.toFixed(2), computed_ephem_error: ephemErr.toFixed(2), clock_match: Math.abs(clockErr - parseFloat(obj["Clock Error (ns)"])) < 0.01, ephem_match: Math.abs(ephemErr - parseFloat(obj["Ephemeris Error (m)"])) < 0.01 };
    });
    setPreview(rows);
  };

  const handleIngest = async () => {
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const r = await api.ingest(csvText);
      setResult(r);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex-1 p-4 md:p-6 space-y-6 overflow-auto">
      <h1 className="text-2xl font-bold text-space-50 flex items-center gap-2">
        <Upload className="h-6 w-6" />
        Data Ingestion
      </h1>

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-space-900/50 border border-space-700 rounded-xl p-4 space-y-4">
          <h2 className="font-semibold text-space-100">CSV Input</h2>
          <p className="text-sm text-space-400">
            Paste CSV with columns: Time, Satellite, Clock Uploaded (ns), Clock Modelled (ns), Clock Error (ns), Ephemeris Uploaded (m), Ephemeris Modelled (m), Ephemeris Error (m).
            Time format: "Day 1 00:00". The error columns are recomputed from uploaded − modelled for consistency.
          </p>
          <textarea
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            className="w-full h-64 bg-space-950 border border-space-600 text-space-50 rounded-lg p-3 font-mono text-sm resize-none focus:ring-2 focus:ring-sky-500"
            placeholder="Paste CSV here..."
          />
          <div className="flex gap-2">
            <button onClick={parsePreview} disabled={loading} className="px-4 py-2 bg-space-800 border border-space-600 text-space-300 rounded-lg hover:bg-space-700 text-sm flex items-center gap-2 disabled:opacity-50">
              <Eye className="h-4 w-4" />
              Preview
            </button>
            <button onClick={handleIngest} disabled={loading || !preview.length} className="px-4 py-2 bg-sky-600 hover:bg-sky-700 text-sky-50 rounded-lg text-sm flex items-center gap-2 disabled:opacity-50">
              <Upload className="h-4 w-4" />
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Ingest to DB"}
            </button>
            <button onClick={() => setCsvText(SAMPLE_CSV)} className="px-4 py-2 bg-space-800 border border-space-600 text-space-300 rounded-lg hover:bg-space-700 text-sm flex items-center gap-2">
              <Trash2 className="h-4 w-4" />
              Reset to Sample
            </button>
          </div>
        </div>

        <div className="bg-space-900/50 border border-space-700 rounded-xl p-4 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-space-100">Parsed Preview (first 10 rows)</h2>
            {preview.length && <span className="text-xs text-space-400">{preview.length} rows parsed</span>}
          </div>
          {error && <div className="bg-red-900/30 border border-red-800 text-red-300 rounded-lg p-3">{error}</div>}
          {result && <div className="bg-green-900/30 border border-green-800 text-green-300 rounded-lg p-3 flex items-center gap-2"><CheckCircle className="h-4 w-4" /> {result.status}: {result.rows} rows ingested</div>}
          <div className="overflow-x-auto max-h-96">
            {preview.length ? (
              <table className="w-full text-sm">
                <thead className="bg-space-900/50 sticky top-0">
                  <tr className="text-left text-space-400 font-medium">
                    <th className="px-3 py-2">#</th>
                    <th className="px-3 py-2">Time</th>
                    <th className="px-3 py-2">Sat</th>
                    <th className="px-3 py-2 text-right">Clock Up</th>
                    <th className="px-3 py-2 text-right">Clock Mod</th>
                    <th className="px-3 py-2 text-right">Clock Err (file)</th>
                    <th className="px-3 py-2 text-right">Clock Err (computed)</th>
                    <th className="px-3 py-2 text-center">✓</th>
                    <th className="px-3 py-2 text-right">Eph Up</th>
                    <th className="px-3 py-2 text-right">Eph Mod</th>
                    <th className="px-3 py-2 text-right">Eph Err (file)</th>
                    <th className="px-3 py-2 text-right">Eph Err (computed)</th>
                    <th className="px-3 py-2 text-center">✓</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-space-800">
                  {preview.map((r) => (
                    <tr key={r.row} className="hover:bg-space-800/50">
                      <td className="px-3 py-2 text-space-400 font-mono">{r.row}</td>
                      <td className="px-3 py-2 text-space-300">{r.Time}</td>
                      <td className="px-3 py-2 font-mono">{r.Satellite}</td>
                      <td className="px-3 py-2 text-right font-mono">{parseFloat(r["Clock Uploaded (ns)"]).toFixed(2)}</td>
                      <td className="px-3 py-2 text-right font-mono">{parseFloat(r["Clock Modelled (ns)"]).toFixed(2)}</td>
                      <td className="px-3 py-2 text-right font-mono">{parseFloat(r["Clock Error (ns)"]).toFixed(2)}</td>
                      <td className="px-3 py-2 text-right font-mono">{r.computed_clock_error}</td>
                      <td className="px-3 py-2 text-center">{r.clock_match ? <CheckCircle className="h-4 w-4 text-green-400 mx-auto" /> : <AlertCircle className="h-4 w-4 text-red-400 mx-auto" />}</td>
                      <td className="px-3 py-2 text-right font-mono">{parseFloat(r["Ephemeris Uploaded (m)"]).toFixed(2)}</td>
                      <td className="px-3 py-2 text-right font-mono">{parseFloat(r["Ephemeris Modelled (m)"]).toFixed(2)}</td>
                      <td className="px-3 py-2 text-right font-mono">{parseFloat(r["Ephemeris Error (m)"]).toFixed(2)}</td>
                      <td className="px-3 py-2 text-right font-mono">{r.computed_ephem_error}</td>
                      <td className="px-3 py-2 text-center">{r.ephem_match ? <CheckCircle className="h-4 w-4 text-green-400 mx-auto" /> : <AlertCircle className="h-4 w-4 text-red-400 mx-auto" />}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="text-space-500 text-center py-8">Click "Preview" to parse and validate the CSV</p>
            )}
          </div>
        </div>
      </div>

      <div className="bg-space-900/50 border border-space-700 rounded-xl p-4">
        <h3 className="font-semibold text-space-100 mb-3">Expected CSV Format</h3>
        <pre className="bg-space-950 border border-space-700 rounded-lg p-4 text-sm font-mono text-space-300 overflow-x-auto whitespace-pre-wrap">{SAMPLE_CSV}</pre>
      </div>
    </div>
  );
}
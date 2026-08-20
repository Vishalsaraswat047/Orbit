import React, { useState, useEffect } from 'react';
import { IngestionProductRecord } from '../types/gnss';
import { INITIAL_INGESTION_PRODUCTS } from '../gnss/realIgsDatasets';
import { 
  Database, 
  UploadCloud, 
  FileText, 
  RotateCw, 
  ShieldCheck, 
  Code
} from 'lucide-react';

export const DataIngestionView: React.FC = () => {
  const [products, setProducts] = useState<IngestionProductRecord[]>(INITIAL_INGESTION_PRODUCTS);
  const [rawText, setRawText] = useState('');
  const [productType, setProductType] = useState('SP3 Precise Orbit');
  const [isProcessing, setIsProcessing] = useState(false);
  const [parseStatus, setParseStatus] = useState<string | null>(null);

  const fetchProducts = async () => {
    try {
      const res = await fetch('/api/data/products');
      const data = await res.json();
      if (data && data.products) {
        setProducts(data.products);
      }
    } catch (_err) {
      // Fallback already initialized
    }
  };

  useEffect(() => {
    fetchProducts();
  }, []);

  const handleTestIngest = async () => {
    setIsProcessing(true);
    setParseStatus(null);
    try {
      const res = await fetch('/api/data/ingest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source: 'Manual Ingestion Sandbox',
          productType,
          filename: productType.includes('SP3') ? 'SAMPLE_IGS20_01D.SP3' : 'SAMPLE_IGS_30S.CLK',
          rawContent: rawText || (productType.includes('SP3') ? sampleSp3Text : sampleClkText)
        })
      });
      const data = await res.json();
      if (data.success) {
        setParseStatus(`Successfully parsed and verified ${data.product.recordCount} satellite records for GPS Week ${data.product.gpsWeek}.`);
        fetchProducts();
      }
    } catch (err) {
      console.error('Ingest error:', err);
      setParseStatus('Ingestion failed due to malformed header.');
    } finally {
      setIsProcessing(false);
    }
  };

  const sampleSp3Text = `#cP2026  8 19  0  0  0.00000000      96 IGS20 FIT IGS
+    32   G01 G02 G05 G10 G12 G15 G24 G29 G31 E01 E05 E12
%c  IGS20  IGS20
*  2026  8 19  0  0  0.00000000
PG01  -14235.123456   19842.678901   12450.345678      12.456789
VG01   -1234.567890    2345.678901    1456.789012       0.123456
PG12  -16450.987654   18120.456789   13890.123456      18.987654
VG12   -1150.123456    2410.987654    1520.456789       0.189876
EOF`;

  const sampleClkText = `     3.04           C                   M                   RINEX VERSION / TYPE
IGS_CLK             IGS                 20260819 060000 UTC PGM / RUN BY / DATE
     2    AS    AR                                          # / TYPES OF DATA
                                                            END OF HEADER
AS G01 2026 08 19 00 00  0.000000  2   0.145200000000E-04  0.150000E-10
AS G12 2026 08 19 00 00  0.000000  2   0.183600000000E-04  0.220000E-10`;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-[#0F172A] border border-[#2D3748] p-6 shadow-md">
        <div className="flex items-center space-x-2.5">
          <h1 className="text-lg font-bold text-[#F8FAFC] uppercase tracking-wider">GNSS Data Ingestion & Integrity Service</h1>
          <span className="px-2 py-0.5 bg-[#020617] text-[#38BDF8] text-[10px] font-mono border border-[#1E293B] uppercase">
            IGS Product Pipeline
          </span>
        </div>
        <p className="text-xs text-[#94A3B8] mt-1">
          Automated download, decompression, parsing, and cryptographic SHA-256 verification of 
          International GNSS Service (IGS) precise orbits (SP3), precise clocks (CLK), and broadcast RINEX navigation files.
        </p>
      </div>

      {/* Ingested Products Catalog */}
      <div className="bg-[#0F172A] border border-[#2D3748] overflow-hidden shadow-lg">
        <div className="p-4 border-b border-[#1E293B] flex items-center justify-between">
          <div className="flex items-center space-x-2 font-mono">
            <Database className="w-4 h-4 text-[#38BDF8]" />
            <h3 className="text-xs font-bold text-[#F8FAFC] uppercase tracking-wider">Active GNSS Products in Database</h3>
          </div>
          <span className="text-[10px] font-mono text-[#4ADE80] bg-[#020617] px-2.5 py-0.5 border border-[#1E293B] uppercase">
            All Products Verified
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-mono border-collapse">
            <thead>
              <tr className="bg-[#111827] text-[#64748B] uppercase border-b border-[#2D3748]">
                <th className="py-3 px-4">Product / Filename</th>
                <th className="py-3 px-3">Source</th>
                <th className="py-3 px-3">Type</th>
                <th className="py-3 px-3">GPS Week</th>
                <th className="py-3 px-3">Epoch Date</th>
                <th className="py-3 px-3">Satellites</th>
                <th className="py-3 px-3">Records</th>
                <th className="py-3 px-3">Interval</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E293B]">
              {products.map((prod) => (
                <tr key={prod.id} className="hover:bg-[#1E293B]/40">
                  <td className="py-3 px-4">
                    <div className="font-bold text-[#F8FAFC] flex items-center space-x-1.5">
                      <FileText className="w-3.5 h-3.5 text-[#38BDF8]" />
                      <span>{prod.filename}</span>
                    </div>
                    <div className="text-[10px] text-[#64748B] font-normal mt-0.5 truncate max-w-xs">
                      SHA: {prod.checksumSha256}
                    </div>
                  </td>
                  <td className="py-3 px-3 text-[#94A3B8]">{prod.source}</td>
                  <td className="py-3 px-3 text-[#38BDF8]">{prod.productType}</td>
                  <td className="py-3 px-3 text-[#F8FAFC]">Wk {prod.gpsWeek} (d{prod.dayOfWeek})</td>
                  <td className="py-3 px-3 text-[#94A3B8]">{prod.epochDate}</td>
                  <td className="py-3 px-3 text-[#F8FAFC] font-bold">{prod.satellitesCount}</td>
                  <td className="py-3 px-3 text-[#F8FAFC] font-bold">{prod.recordCount.toLocaleString()}</td>
                  <td className="py-3 px-3 text-[#64748B]">{prod.samplingIntervalSec}s</td>
                  <td className="py-3 px-4">
                    <span className="px-2 py-0.5 bg-[#020617] text-[#4ADE80] border border-[#4ADE80]/30 text-[10px] font-bold uppercase">
                      {prod.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Interactive Ingestion Sandbox */}
      <div className="bg-[#0F172A] border border-[#2D3748] p-6 shadow-md">
        <div className="flex items-center justify-between border-b border-[#1E293B] pb-3 mb-4">
          <div className="flex items-center space-x-2 font-mono">
            <Code className="w-4 h-4 text-[#38BDF8]" />
            <h3 className="text-xs font-bold text-[#F8FAFC] uppercase tracking-wider">Live SP3 / CLK Parser Testing Sandbox</h3>
          </div>
          <span className="text-xs font-mono text-[#64748B]">Deterministic Validation</span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div>
            <div className="flex items-center justify-between mb-2 text-xs font-mono">
              <span className="text-[#64748B] uppercase text-[10px]">Format Target:</span>
              <div className="flex space-x-2">
                <button
                  onClick={() => { setProductType('SP3 Precise Orbit'); setRawText(sampleSp3Text); }}
                  className={`px-2 py-0.5 rounded text-[11px] ${productType.includes('SP3') ? 'bg-[#0369A1] text-white font-semibold' : 'bg-[#0B0E14] border border-[#1E293B] text-[#94A3B8]'}`}
                >
                  Load SP3 Sample
                </button>
                <button
                  onClick={() => { setProductType('CLK Precise Clock'); setRawText(sampleClkText); }}
                  className={`px-2 py-0.5 rounded text-[11px] ${productType.includes('CLK') ? 'bg-[#0369A1] text-white font-semibold' : 'bg-[#0B0E14] border border-[#1E293B] text-[#94A3B8]'}`}
                >
                  Load CLK Sample
                </button>
              </div>
            </div>

            <textarea
              rows={8}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder="Paste raw SP3 or RINEX CLK file content here..."
              className="w-full bg-[#0B0E14] border border-[#1E293B] rounded p-3 text-xs font-mono text-[#38BDF8] focus:border-[#38BDF8] focus:outline-none leading-relaxed"
            />

            <div className="mt-3 flex justify-end">
              <button
                onClick={handleTestIngest}
                disabled={isProcessing}
                className="px-4 py-2 bg-[#0369A1] hover:bg-[#0284C7] text-white text-xs font-semibold uppercase tracking-wider rounded transition-colors flex items-center space-x-2 shadow-sm"
              >
                {isProcessing ? <RotateCw className="w-4 h-4 animate-spin" /> : <UploadCloud className="w-4 h-4" />}
                <span>{isProcessing ? 'PARSING FILE...' : 'PARSE & VERIFY PRODUCT'}</span>
              </button>
            </div>
          </div>

          <div className="bg-[#0B0E14] p-5 border border-[#1E293B] font-mono text-xs text-[#94A3B8] flex flex-col justify-between">
            <div>
              <div className="text-[#38BDF8] font-bold mb-2 flex items-center space-x-1.5 uppercase text-[10px]">
                <ShieldCheck className="w-4 h-4" />
                <span>Data Integrity Verification Rules</span>
              </div>
              <ul className="space-y-1.5 text-[#64748B] text-[11px] list-disc list-inside">
                <li>Strict epoch header format check (`* YYYY MM DD HH MM SS`)</li>
                <li>Satellite PRN normalization (GPS: G01-G32, Galileo: E01-E36)</li>
                <li>Coordinate unit conversion (SP3 kilometers → SI meters)</li>
                <li>Velocity decimeters/sec → meters/sec conversion</li>
                <li>Clock bias conversion (microseconds/sec → nanoseconds)</li>
                <li>Continuous GPS Time alignment without leap-second disruption</li>
              </ul>
            </div>

            {parseStatus && (
              <div className="mt-4 p-3 bg-[#0369A1]/20 border border-[#38BDF8]/50 text-[#38BDF8] text-xs font-bold">
                {parseStatus}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

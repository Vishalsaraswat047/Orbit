/**
 * RINEX CLK Precise Clock Parser
 * Parses standard RINEX Clock (version 3.0x / 2.0x) files.
 */

export interface ClockRecord {
  recordType: 'AS' | 'AR' | 'CR' | 'DR'; // AS = Satellite Clock, AR = Receiver Clock
  satelliteId: string; // e.g. 'G01', 'E12'
  timestamp: string; // ISO 8601 UTC
  numDataValues: number;
  clockBiasSeconds: number;
  clockBiasNs: number;
  clockSigmaSeconds?: number;
  clockDriftRate?: number; // 1/sec
}

export interface CLKFile {
  header: {
    version: string;
    program: string;
    agency: string;
    numTypes: number;
    clockDataTypes: string[];
  };
  records: ClockRecord[];
}

export function parseCLK(content: string): CLKFile {
  const lines = content.split('\n');
  const records: ClockRecord[] = [];
  
  let version = '3.04';
  let program = 'IGS_CLK';
  let agency = 'IGS';
  const clockDataTypes: string[] = ['AS', 'AR'];
  let inHeader = true;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;

    if (inHeader) {
      if (line.includes('RINEX VERSION / TYPE')) {
        version = line.substring(0, 9).trim();
      }
      if (line.includes('PGM / RUN BY / DATE')) {
        program = line.substring(0, 20).trim();
        agency = line.substring(20, 40).trim();
      }
      if (line.includes('END OF HEADER')) {
        inHeader = false;
      }
      continue;
    }

    // Data line:
    // AS G01 2026 08 19 00 00  0.000000  2   0.123456789012E-04  0.123456E-10
    if (line.startsWith('AS ') || line.startsWith('AR ') || line.startsWith('CR ')) {
      const recType = line.substring(0, 2).trim() as 'AS' | 'AR' | 'CR';
      const satId = line.substring(3, 7).trim();
      
      const year = parseInt(line.substring(8, 12).trim(), 10);
      const month = parseInt(line.substring(13, 15).trim(), 10);
      const day = parseInt(line.substring(16, 18).trim(), 10);
      const hour = parseInt(line.substring(19, 21).trim(), 10);
      const min = parseInt(line.substring(22, 24).trim(), 10);
      const sec = parseFloat(line.substring(25, 34).trim() || '0');

      if (isNaN(year) || isNaN(month)) continue;

      const timestamp = new Date(Date.UTC(year, month - 1, day, hour, min, Math.floor(sec))).toISOString();
      const numVals = parseInt(line.substring(35, 38).trim() || '1', 10);
      const biasSec = parseFloat(line.substring(40, 60).trim());

      if (!isNaN(biasSec)) {
        let sigmaSec: number | undefined;
        let drift: number | undefined;
        
        if (line.length >= 79) {
          const sigmaStr = line.substring(60, 79).trim();
          if (sigmaStr) sigmaSec = parseFloat(sigmaStr);
        }
        if (line.length >= 98) {
          const driftStr = line.substring(80, 98).trim();
          if (driftStr) drift = parseFloat(driftStr);
        }

        records.push({
          recordType: recType,
          satelliteId: satId,
          timestamp,
          numDataValues: numVals,
          clockBiasSeconds: biasSec,
          clockBiasNs: biasSec * 1e9,
          clockSigmaSeconds: isNaN(sigmaSec || 0) ? undefined : sigmaSec,
          clockDriftRate: isNaN(drift || 0) ? undefined : drift
        });
      }
    }
  }

  return {
    header: {
      version,
      program,
      agency,
      numTypes: clockDataTypes.length,
      clockDataTypes
    },
    records
  };
}

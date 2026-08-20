/**
 * SP3 Precise Orbit Parser
 * Parses standard NGS/IGS SP3-c and SP3-d format files.
 */

export interface SP3Record {
  satelliteId: string; // e.g. 'G01', 'E05'
  timestamp: string; // ISO 8601 UTC
  xMeters: number;
  yMeters: number;
  zMeters: number;
  clockBiasNs: number;
  vxMs?: number;
  vyMs?: number;
  vzMs?: number;
}

export interface SP3File {
  header: {
    version: string;
    posVelFlag: string;
    startTime: string;
    numEpochs: number;
    dataUsed: string;
    coordSystem: string;
    orbitType: string;
    agency: string;
    satellites: string[];
  };
  records: SP3Record[];
}

export function parseSP3(content: string): SP3File {
  const lines = content.split('\n');
  const satellites: string[] = [];
  const records: SP3Record[] = [];
  
  let currentEpoch = '';
  let version = 'c';
  let posVelFlag = 'P';
  let startTime = '';
  let numEpochs = 0;
  let coordSystem = 'IGS20';
  let agency = 'IGS';

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line || line.trim().length === 0) continue;

    // Header line 1: #c...
    if (line.startsWith('#')) {
      version = line.charAt(1) || 'c';
      posVelFlag = line.charAt(2) || 'P';
      const year = parseInt(line.substring(3, 7).trim(), 10);
      const month = parseInt(line.substring(8, 10).trim(), 10);
      const day = parseInt(line.substring(11, 13).trim(), 10);
      const hour = parseInt(line.substring(14, 16).trim(), 10);
      const min = parseInt(line.substring(17, 19).trim(), 10);
      const sec = parseFloat(line.substring(20, 31).trim() || '0');
      if (!isNaN(year) && !isNaN(month)) {
        startTime = new Date(Date.UTC(year, month - 1, day, hour, min, sec)).toISOString();
      }
      numEpochs = parseInt(line.substring(32, 39).trim() || '0', 10);
      continue;
    }

    // Header lines with satellite lists '+ '
    if (line.startsWith('+ ') && !line.startsWith('++')) {
      const satStr = line.substring(9);
      for (let s = 0; s < satStr.length; s += 3) {
        const sat = satStr.substring(s, s + 3).trim();
        if (sat && !satellites.includes(sat)) {
          satellites.push(sat);
        }
      }
      continue;
    }

    // Header line with coordinate system '%c'
    if (line.startsWith('%c')) {
      coordSystem = line.substring(3, 8).trim() || 'IGS20';
      continue;
    }

    // Header agency '%f'
    if (line.startsWith('%f')) {
      agency = line.substring(3, 7).trim() || 'IGS';
      continue;
    }

    // Epoch line '*  YYYY MM DD HH MM SS.SSSS'
    if (line.startsWith('*')) {
      const parts = line.trim().split(/\s+/);
      if (parts.length >= 7) {
        const year = parseInt(parts[1], 10);
        const month = parseInt(parts[2], 10);
        const day = parseInt(parts[3], 10);
        const hour = parseInt(parts[4], 10);
        const min = parseInt(parts[5], 10);
        const sec = parseFloat(parts[6]);
        currentEpoch = new Date(Date.UTC(year, month - 1, day, hour, min, Math.floor(sec))).toISOString();
      }
      continue;
    }

    // Position record 'PG01  -12345.678901   23456.789012   14567.890123      12.345678'
    // SP3 positions are in kilometers, clock bias in microseconds
    if (line.startsWith('P')) {
      const satId = line.substring(1, 4).trim();
      const xKm = parseFloat(line.substring(4, 18).trim());
      const yKm = parseFloat(line.substring(18, 32).trim());
      const zKm = parseFloat(line.substring(32, 46).trim());
      const clockMicrosec = parseFloat(line.substring(46, 60).trim() || '0');

      if (!isNaN(xKm) && !isNaN(yKm) && !isNaN(zKm) && currentEpoch) {
        records.push({
          satelliteId: satId,
          timestamp: currentEpoch,
          xMeters: xKm * 1000.0, // Convert km to meters
          yMeters: yKm * 1000.0,
          zMeters: zKm * 1000.0,
          clockBiasNs: clockMicrosec * 1000.0 // Convert microseconds to nanoseconds
        });
      }
      continue;
    }

    // Velocity record 'VG01   -1234.567890    2345.678901    1456.789012       0.123456'
    // SP3 velocities are in decimeters/second (dm/s)
    if (line.startsWith('V')) {
      const satId = line.substring(1, 4).trim();
      const vxDm = parseFloat(line.substring(4, 18).trim());
      const vyDm = parseFloat(line.substring(18, 32).trim());
      const vzDm = parseFloat(line.substring(32, 46).trim());

      if (!isNaN(vxDm) && records.length > 0) {
        const lastRec = records[records.length - 1];
        if (lastRec && lastRec.satelliteId === satId && lastRec.timestamp === currentEpoch) {
          lastRec.vxMs = vxDm * 0.1; // Convert dm/s to m/s
          lastRec.vyMs = vyDm * 0.1;
          lastRec.vzMs = vzDm * 0.1;
        }
      }
      continue;
    }
  }

  return {
    header: {
      version,
      posVelFlag,
      startTime: startTime || (records[0]?.timestamp ?? new Date().toISOString()),
      numEpochs: numEpochs || records.length,
      dataUsed: 'ORBIT/CLOCK',
      coordSystem,
      orbitType: 'FIT',
      agency,
      satellites
    },
    records
  };
}

/**
 * Time-Series Feature Engineering Module for Satellite Orbit & Clock Errors
 * Formulates multi-lag historical sequences and orbital dynamics without future leakage.
 */

import { SatelliteState } from '../types/gnss';

export interface EngineeredFeatures {
  timestamp: string;
  // Clock features
  clockError: number;
  clockLag1: number;
  clockLag2: number;
  clockLag3: number;
  clockDiff1: number;
  clockDiff2: number;
  clockRollingMean5: number;
  clockRollingStd5: number;
  clockRollingSlope: number;

  // Orbit RTN features
  radialError: number;
  radialLag1: number;
  radialDiff1: number;
  alongTrackError: number;
  alongTrackLag1: number;
  crossTrackError: number;
  crossTrackLag1: number;
  orbit3DError: number;
  orbit3DLag1: number;

  // Dynamics & Metadata
  velocityNorm: number;
  dataAgeSeconds: number;
  sinTrueAnomaly: number;
  cosTrueAnomaly: number;
}

export function extractEngineeredFeatures(states: SatelliteState[]): EngineeredFeatures[] {
  const dataset: EngineeredFeatures[] = [];

  for (let i = 4; i < states.length; i++) {
    const curr = states[i];
    const s1 = states[i - 1];
    const s2 = states[i - 2];
    const s3 = states[i - 3];
    const s4 = states[i - 4];

    // Clock dynamics
    const c0 = curr.clockError;
    const c1 = s1.clockError;
    const c2 = s2.clockError;
    const c3 = s3.clockError;
    const c4 = s4.clockError;

    const clockDiff1 = c0 - c1;
    const clockDiff2 = (c0 - c1) - (c1 - c2);

    const clockWindow = [c0, c1, c2, c3, c4];
    const clockMean = clockWindow.reduce((a, b) => a + b, 0) / 5.0;
    const clockVar = clockWindow.reduce((a, b) => a + Math.pow(b - clockMean, 2), 0) / 5.0;
    const clockStd = Math.sqrt(clockVar);
    const clockSlope = (c0 - c4) / 4.0;

    // Orbit RTN dynamics
    const radialErr = curr.radialError;
    const radialLag1 = s1.radialError;
    const radialDiff1 = radialErr - radialLag1;

    const alongErr = curr.alongTrackError;
    const alongLag1 = s1.alongTrackError;

    const crossErr = curr.crossTrackError;
    const crossLag1 = s1.crossTrackError;

    const orbit3D = curr.orbit3DError;
    const orbit3DLag1 = s1.orbit3DError;

    const vx = curr.referenceVx || 0;
    const vy = curr.referenceVy || 0;
    const vz = curr.referenceVz || 0;
    const vNorm = Math.sqrt(vx * vx + vy * vy + vz * vz);

    // Approximate orbital phase angle from coordinates
    const trueAnomApprox = Math.atan2(curr.referenceY, curr.referenceX);

    dataset.push({
      timestamp: curr.timestamp,
      clockError: c0,
      clockLag1: c1,
      clockLag2: c2,
      clockLag3: c3,
      clockDiff1,
      clockDiff2,
      clockRollingMean5: clockMean,
      clockRollingStd5: clockStd,
      clockRollingSlope: clockSlope,
      radialError: radialErr,
      radialLag1,
      radialDiff1,
      alongTrackError: alongErr,
      alongTrackLag1: alongLag1,
      crossTrackError: crossErr,
      crossTrackLag1: crossLag1,
      orbit3DError: orbit3D,
      orbit3DLag1,
      velocityNorm: vNorm,
      dataAgeSeconds: curr.dataAgeSeconds,
      sinTrueAnomaly: Math.sin(trueAnomApprox),
      cosTrueAnomaly: Math.cos(trueAnomApprox)
    });
  }

  return dataset;
}

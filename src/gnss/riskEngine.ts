/**
 * Transparent GNSS Risk & Health Engine
 * Evaluates operational risk level, health scores, and human-readable diagnostic reasons.
 */

import { RiskLevel } from '../types/gnss';

export interface RiskEvaluation {
  riskLevel: RiskLevel;
  healthScore: number; // 0 - 100
  status: 'HEALTHY' | 'NORMAL' | 'WATCH' | 'WARNING' | 'CRITICAL';
  reasons: string[];
  maxRangeImpactMeters: number;
}

export function evaluateSatelliteRisk(
  currentClockErrorNs: number,
  predictedClockErrorNs: number,
  currentOrbit3DErrorM: number,
  predictedOrbit3DErrorM: number,
  uncertaintyBandWidthM: number,
  clockDriftNsPerSec: number,
  dataAgeSeconds: number
): RiskEvaluation {
  const reasons: string[] = [];
  let penalty = 0;

  // 1. Clock Error Evaluation
  const clockErrorAbs = Math.abs(currentClockErrorNs);
  const predClockAbs = Math.abs(predictedClockErrorNs);
  const clockGrowth = predClockAbs - clockErrorAbs;

  if (clockErrorAbs > 12.0 || predClockAbs > 15.0) {
    penalty += 35;
    reasons.push(`Severe clock bias (${clockErrorAbs.toFixed(2)} ns, equivalent to ${(clockErrorAbs * 0.299792).toFixed(2)}m range error)`);
  } else if (clockErrorAbs > 6.0 || predClockAbs > 8.0) {
    penalty += 20;
    reasons.push(`Elevated satellite clock error (${clockErrorAbs.toFixed(2)} ns)`);
  }

  if (clockGrowth > 1.5) {
    penalty += 15;
    reasons.push(`Rapid clock error divergence (+${clockGrowth.toFixed(2)} ns over forecast horizon)`);
  }

  // 2. Orbit 3D Error Evaluation
  if (currentOrbit3DErrorM > 2.5 || predictedOrbit3DErrorM > 3.0) {
    penalty += 35;
    reasons.push(`Significant 3D orbit error (${currentOrbit3DErrorM.toFixed(2)} m)`);
  } else if (currentOrbit3DErrorM > 1.2 || predictedOrbit3DErrorM > 1.8) {
    penalty += 18;
    reasons.push(`Elevated ephemeris degradation (${currentOrbit3DErrorM.toFixed(2)} m)`);
  }

  const orbitGrowth = predictedOrbit3DErrorM - currentOrbit3DErrorM;
  if (orbitGrowth > 0.4) {
    penalty += 12;
    reasons.push(`Ephemeris error growth (+${orbitGrowth.toFixed(2)} m along orbital track)`);
  }

  // 3. Prediction Uncertainty Band Evaluation
  if (uncertaintyBandWidthM > 1.5) {
    penalty += 15;
    reasons.push(`95% uncertainty interval widening (${uncertaintyBandWidthM.toFixed(2)} m dispersion)`);
  }

  // 4. Data Age / Latency
  if (dataAgeSeconds > 7200) {
    penalty += 10;
    reasons.push(`Broadcast ephemeris age elevated (${(dataAgeSeconds / 3600).toFixed(1)} hrs since last IOD update)`);
  }

  // Calculate Health Score (0 - 100)
  const healthScore = Math.max(0, Math.min(100, Math.round(100 - penalty)));

  let riskLevel: RiskLevel = 'LOW';
  let status: 'HEALTHY' | 'NORMAL' | 'WATCH' | 'WARNING' | 'CRITICAL' = 'HEALTHY';

  if (healthScore >= 90) {
    riskLevel = 'LOW';
    status = 'HEALTHY';
    if (reasons.length === 0) {
      reasons.push('Nominal atomic clock stability and orbital tracking adherence');
    }
  } else if (healthScore >= 75) {
    riskLevel = 'LOW';
    status = 'NORMAL';
    if (reasons.length === 0) {
      reasons.push('Acceptable operational performance within standard GPS SPS thresholds');
    }
  } else if (healthScore >= 55) {
    riskLevel = 'MEDIUM';
    status = 'WATCH';
  } else if (healthScore >= 35) {
    riskLevel = 'HIGH';
    status = 'WARNING';
  } else {
    riskLevel = 'CRITICAL';
    status = 'CRITICAL';
  }

  const maxRangeImpactMeters = Math.sqrt(
    Math.max(predictedOrbit3DErrorM, currentOrbit3DErrorM)**2 +
    (Math.max(predClockAbs, clockErrorAbs) * 0.299792458)**2
  );

  return {
    riskLevel,
    healthScore,
    status,
    reasons,
    maxRangeImpactMeters
  };
}

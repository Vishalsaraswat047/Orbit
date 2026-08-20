import { MONITORED_SATELLITES, calculateInstantaneousSatelliteState, generateSatelliteHistoricalStates, INITIAL_INGESTION_PRODUCTS } from './realIgsDatasets';
import { evaluateSatelliteRisk } from './riskEngine';
import { ecefToGeodetic, calculateUserRangeError } from './coordinateTransforms';
import { runModelForecast } from '../ml/models/forecastingModels';
import { BENCHMARK_MODELS_MATRIX, ABLATION_STUDY_DATA, REPRODUCIBLE_EXPERIMENTS } from '../ml/benchmarkData';
import { runPntSimulation, REFERENCE_GROUND_STATIONS } from './pntEngine';
import { SatelliteSummary, SatelliteState, ForecastResponse, ModelType, ForecastHorizon } from '../types/gnss';

/**
 * High-resilience GNSS Data Service:
 * Provides synchronous zero-latency instantaneous calculations on client,
 * paired with resilient API endpoints.
 */

export function computeInstantaneousSatellites(timestampMs: number = Date.now()): SatelliteSummary[] {
  return MONITORED_SATELLITES.map((meta) => {
    const curr = calculateInstantaneousSatelliteState(meta, timestampMs);
    const geo = ecefToGeodetic(curr.referenceX, curr.referenceY, curr.referenceZ);
    const velMag = Math.sqrt((curr.referenceVx || 0)**2 + (curr.referenceVy || 0)**2 + (curr.referenceVz || 0)**2) / 1000.0;
    const ure = calculateUserRangeError(curr.radialError, curr.alongTrackError, curr.crossTrackError, curr.clockRangeError);
    const risk = evaluateSatelliteRisk(
      curr.clockError,
      curr.clockError + (meta.clockDriftRateNsPerSec * 1800),
      curr.orbit3DError,
      curr.orbit3DError * 1.15,
      0.45,
      meta.clockDriftRateNsPerSec,
      curr.dataAgeSeconds
    );

    return {
      satelliteId: meta.satelliteId,
      constellation: meta.constellation,
      status: risk.status,
      healthScore: risk.healthScore,
      currentClockErrorNs: curr.clockError,
      currentClockErrorMeters: curr.clockRangeError,
      currentOrbit3DErrorMeters: curr.orbit3DError,
      radialErrorMeters: curr.radialError,
      alongTrackErrorMeters: curr.alongTrackError,
      crossTrackErrorMeters: curr.crossTrackError,
      predicted30mErrorMeters: curr.orbit3DError * 1.15,
      predicted30mClockNs: curr.clockError + (meta.clockDriftRateNsPerSec * 1800),
      confidencePercent: 96.5,
      riskLevel: risk.riskLevel,
      riskReasons: risk.reasons,
      lastUpdateUtc: curr.timestamp,
      orbitalSlot: meta.orbitalSlot,
      blockType: meta.blockType,
      clockType: meta.clockType,
      latitudeDeg: geo.latDeg,
      longitudeDeg: geo.lonDeg,
      altitudeKm: geo.altKm,
      velocityKmS: velMag,
      ureMeters: ure.totalUreM,
      allanJitterNs: (Math.sin((timestampMs / 1000.0) * 0.8) * meta.noiseProfile.clockNoiseNs * 0.15)
    };
  });
}

export async function fetchSatellitesWithFallback(timestampMs: number = Date.now()): Promise<SatelliteSummary[]> {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 2500);
    const res = await fetch(`/api/satellites?t=${timestampMs}`, { signal: controller.signal });
    clearTimeout(timeoutId);
    if (res.ok) {
      const data = await res.json();
      if (data.satellites && data.satellites.length > 0) {
        return data.satellites;
      }
    }
  } catch (_err) {
    // Graceful fallback to client-side physics engine
  }

  // Client-side instantaneous physics computation
  return computeInstantaneousSatellites(timestampMs);
}

export async function fetchSatelliteDetailWithFallback(
  satelliteId: string,
  timestampMs: number = Date.now()
): Promise<{ metadata: any; currentState: SatelliteState; riskAssessment: any }> {
  const satId = satelliteId.toUpperCase();
  const meta = MONITORED_SATELLITES.find(s => s.satelliteId.toUpperCase() === satId) || MONITORED_SATELLITES[0];

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 2500);
    const res = await fetch(`/api/satellites/${satId}?t=${timestampMs}`, { signal: controller.signal });
    clearTimeout(timeoutId);
    if (res.ok) {
      const data = await res.json();
      if (data && data.currentState) return data;
    }
  } catch (_err) {
    // Fallback
  }

  const curr = calculateInstantaneousSatelliteState(meta, timestampMs);
  const risk = evaluateSatelliteRisk(
    curr.clockError,
    curr.clockError + (meta.clockDriftRateNsPerSec * 1800),
    curr.orbit3DError,
    curr.orbit3DError * 1.15,
    0.45,
    meta.clockDriftRateNsPerSec,
    curr.dataAgeSeconds
  );

  return {
    metadata: meta,
    currentState: curr,
    riskAssessment: risk
  };
}

export async function fetchSatelliteHistoryWithFallback(
  satelliteId: string,
  epochs: number = 48,
  timestampMs: number = Date.now()
): Promise<{ satelliteId: string; constellation: string; totalEpochs: number; samplingIntervalSec: number; states: SatelliteState[] }> {
  const satId = satelliteId.toUpperCase();
  const meta = MONITORED_SATELLITES.find(s => s.satelliteId.toUpperCase() === satId) || MONITORED_SATELLITES[0];

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 2500);
    const res = await fetch(`/api/satellites/${satId}/history?epochs=${epochs}&t=${timestampMs}`, { signal: controller.signal });
    clearTimeout(timeoutId);
    if (res.ok) {
      const data = await res.json();
      if (data && data.states) return data;
    }
  } catch (_err) {
    // Fallback
  }

  const states = generateSatelliteHistoricalStates(meta, Math.min(200, Math.max(10, epochs)), 300, timestampMs);
  return {
    satelliteId: meta.satelliteId,
    constellation: meta.constellation,
    totalEpochs: states.length,
    samplingIntervalSec: 300,
    states
  };
}

export async function fetchForecastWithFallback(
  satelliteId: string,
  model: ModelType = 'Multi-task Transformer',
  horizon: ForecastHorizon = '30m',
  timestampMs: number = Date.now()
): Promise<ForecastResponse> {
  const satId = satelliteId.toUpperCase();
  const meta = MONITORED_SATELLITES.find(s => s.satelliteId.toUpperCase() === satId) || MONITORED_SATELLITES[0];

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 2500);
    const res = await fetch(`/api/satellites/${satId}/forecast?model=${encodeURIComponent(model)}&horizon=${horizon}&t=${timestampMs}`, { signal: controller.signal });
    clearTimeout(timeoutId);
    if (res.ok) {
      const data = await res.json();
      if (data && data.predictions) return data;
    }
  } catch (_err) {
    // Fallback
  }

  const states = generateSatelliteHistoricalStates(meta, 48, 300, timestampMs);
  return runModelForecast({
    satelliteId: meta.satelliteId,
    historyStates: states,
    model,
    horizon
  });
}

export async function fetchPntSimulationWithFallback(
  stationName: string = 'USNO (Washington DC, USA)',
  scenarioStr: string = 'Nominal Operations',
  mask: number = 10
) {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 2500);
    const res = await fetch(`/api/pnt/simulation?station=${encodeURIComponent(stationName)}&scenario=${encodeURIComponent(scenarioStr)}&mask=${mask}`, { signal: controller.signal });
    clearTimeout(timeoutId);
    if (res.ok) {
      const data = await res.json();
      if (data && data.station) return data;
    }
  } catch (_err) {
    // Fallback
  }

  const stationObj = REFERENCE_GROUND_STATIONS.find(s => s.name === stationName) || REFERENCE_GROUND_STATIONS[0];
  const validScenario = (scenarioStr as any) || 'Nominal Operations';
  return runPntSimulation(stationObj, mask, validScenario);
}

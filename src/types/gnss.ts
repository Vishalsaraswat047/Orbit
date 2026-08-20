export type Constellation = 'GPS' | 'Galileo' | 'GLONASS' | 'BeiDou' | 'QZSS' | 'NavIC';

export type QualityFlag = 'VALID' | 'MISSING' | 'INTERPOLATED' | 'LOW_CONFIDENCE' | 'OUTLIER' | 'INVALID';

export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export type ForecastHorizon = '5m' | '15m' | '30m' | '60m';

export type ModelType = 
  | 'Persistence'
  | 'ARIMA'
  | 'XGBoost'
  | 'LSTM'
  | 'GRU'
  | 'Temporal Transformer'
  | 'Multi-task Transformer';

export interface SatelliteState {
  timestamp: string; // ISO 8601 UTC
  gpsWeek: number;
  secondsOfWeek: number;
  satelliteId: string; // e.g., 'G01', 'G12', 'E01'
  constellation: Constellation;
  
  // High-precision Reference ECEF coordinates (meters)
  referenceX: number;
  referenceY: number;
  referenceZ: number;
  referenceVx?: number;
  referenceVy?: number;
  referenceVz?: number;

  // Broadcast / Operational coordinates (meters)
  broadcastX: number;
  broadcastY: number;
  broadcastZ: number;
  broadcastVx?: number;
  broadcastVy?: number;
  broadcastVz?: number;

  // Coordinate discrepancies (meters)
  deltaX: number;
  deltaY: number;
  deltaZ: number;
  orbit3DError: number; // sqrt(dx^2 + dy^2 + dz^2)

  // Satellite-fixed Orbital Frame Errors (RTN - meters)
  radialError: number;
  alongTrackError: number;
  crossTrackError: number;

  // Clock errors
  referenceClockBias: number; // nanoseconds
  broadcastClockBias: number; // nanoseconds
  clockError: number; // nanoseconds (broadcast - reference)
  clockDrift: number; // ns/s
  clockAcceleration: number; // ns/s^2
  clockRangeError: number; // meters = (clockError * 1e-9) * c

  // Operational metadata
  dataAgeSeconds: number;
  productType: 'IGS_FINAL' | 'IGS_RAPID' | 'IGS_ULTRA_RAPID' | 'BROADCAST';
  qualityFlag: QualityFlag;
  sourceProduct: string;
  referenceProduct: string;
}

export interface SatelliteSummary {
  satelliteId: string;
  constellation: Constellation;
  status: 'HEALTHY' | 'NORMAL' | 'WATCH' | 'WARNING' | 'CRITICAL';
  healthScore: number; // 0 - 100
  currentClockErrorNs: number;
  currentClockErrorMeters: number;
  currentOrbit3DErrorMeters: number;
  radialErrorMeters: number;
  alongTrackErrorMeters: number;
  crossTrackErrorMeters: number;
  predicted30mErrorMeters: number;
  predicted30mClockNs: number;
  confidencePercent: number;
  riskLevel: RiskLevel;
  riskReasons: string[];
  lastUpdateUtc: string;
  orbitalSlot?: string;
  blockType?: string;
  clockType?: 'Rubidium' | 'Cesium' | 'Passive Hydrogen Maser';
  latitudeDeg?: number;
  longitudeDeg?: number;
  altitudeKm?: number;
  velocityKmS?: number;
  ureMeters?: number;
  allanJitterNs?: number;
}

export interface ForecastPoint {
  timestamp: string; // ISO 8601 UTC
  epochIndex: number;
  horizonMinutes: number;
  
  // Clock predictions
  predictedClockErrorNs: number;
  clockLowerBound90Ns: number;
  clockUpperBound90Ns: number;
  clockLowerBound95Ns: number;
  clockUpperBound95Ns: number;

  // Orbit predictions
  predictedOrbit3DErrorM: number;
  orbitLowerBound90M: number;
  orbitUpperBound90M: number;
  orbitLowerBound95M: number;
  orbitUpperBound95M: number;

  // Component predictions (for multi-task models)
  predictedRadialErrorM?: number;
  predictedAlongTrackErrorM?: number;
  predictedCrossTrackErrorM?: number;

  // Actual values if available for backtesting
  actualClockErrorNs?: number;
  actualOrbit3DErrorM?: number;
  residualClockNs?: number;
  residualOrbitM?: number;
}

export interface ForecastResponse {
  satelliteId: string;
  model: ModelType;
  horizon: ForecastHorizon;
  generatedAt: string;
  forecastWindowStart: string;
  forecastWindowEnd: string;
  points: ForecastPoint[];
  metrics: {
    clockRmseNs: number;
    clockMaeNs: number;
    orbit3DRmseM: number;
    orbitRadialRmseM: number;
    alongTrackRmseM: number;
    crossTrackRmseM: number;
    coverage90Percent: number;
    pinballLoss: number;
  };
  uncertaintyMethod: 'Quantile Regression (P10/P50/P90/P95)' | 'Monte Carlo Dropout' | 'Probabilistic Gaussian';
  isRealData: boolean;
}

export interface ModelBenchmarkRow {
  model: ModelType;
  modelFamily: 'Baseline' | 'Classical ML' | 'Deep Learning' | 'State-of-the-art';
  horizon5m: { clockRmseNs: number; orbitRmseM: number; maeNs: number; coverage90: number };
  horizon15m: { clockRmseNs: number; orbitRmseM: number; maeNs: number; coverage90: number };
  horizon30m: { clockRmseNs: number; orbitRmseM: number; maeNs: number; coverage90: number };
  horizon60m: { clockRmseNs: number; orbitRmseM: number; maeNs: number; coverage90: number };
  inferenceLatencyMs: number;
  trainEpochs?: number;
  parametersCount?: string;
  description: string;
}

export interface PNTReceiverConfig {
  latitude: number; // degrees
  longitude: number; // degrees
  altitude: number; // meters
  elevationMaskDeg: number;
  enabledConstellations: Constellation[];
  errorMitigationEnabled: boolean;
}

export interface VisibleSatelliteView {
  satelliteId: string;
  constellation: Constellation;
  elevationDeg: number;
  azimuthDeg: number;
  pseudorangeMeters: number;
  clockErrorMeters: number;
  orbitErrorMeters: number;
  totalUereMeters: number;
  residualAfterAIPredictionMeters: number;
  inSolution: boolean;
}

export interface PNTImpactSimulationResult {
  receiverLocation: {
    name: string;
    latitude: number;
    longitude: number;
    altitude: number;
  };
  satellitesVisibleCount: number;
  satellitesUsedCount: number;
  gdop: number;
  pdop: number;
  hdop: number;
  vdop: number;
  
  // Baseline (without AI Prediction error mitigation)
  baselineUereMeters: number;
  baseline3DPosErrorMeters: number;
  baselineHorizontalErrorMeters: number;
  baselineVerticalErrorMeters: number;
  baselineProtectionLevelMeters: number;

  // AI-Mitigated (with GNSS-PREDICT dynamic error correction)
  mitigatedUereMeters: number;
  mitigated3DPosErrorMeters: number;
  mitigatedHorizontalErrorMeters: number;
  mitigatedVerticalErrorMeters: number;
  mitigatedProtectionLevelMeters: number;

  improvementPercent: number;
  satellites: VisibleSatelliteView[];
  scenario: 'Nominal Operations' | 'Space Weather Disturbance' | 'Satellite Clock Anomaly' | 'Degraded Ephemeris';
  isSimulated: boolean;
}

export interface IngestionProductRecord {
  id: string;
  source: 'IGS (CDDIS/BKG)' | 'ESA' | 'CODE' | 'Local Cache';
  productType: 'SP3 Precise Orbit' | 'CLK Precise Clock' | 'RINEX Navigation' | 'Ultra-Rapid';
  filename: string;
  gpsWeek: number;
  dayOfWeek: number;
  epochDate: string;
  fileSizeBytes: number;
  status: 'PROCESSED' | 'VALIDATED' | 'DOWNLOADED' | 'FAILED';
  satellitesCount: number;
  recordCount: number;
  samplingIntervalSec: number;
  processingTimeMs: number;
  checksumSha256: string;
  isRealData: boolean;
}

export interface ExperimentRecord {
  id: string;
  name: string;
  model: ModelType;
  features: string[];
  inputWindowEpochs: number;
  forecastHorizonMinutes: number;
  datasetName: string;
  trainSplitRange: string;
  validationSplitRange: string;
  testSplitRange: string;
  samplingIntervalSec: number;
  clockRmseNs: number;
  orbit3DRmseM: number;
  lossClockWeight: number;
  lossOrbitWeight: number;
  createdAt: string;
  status: 'COMPLETED' | 'RUNNING' | 'QUEUED';
}

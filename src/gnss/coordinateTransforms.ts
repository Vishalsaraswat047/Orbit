/**
 * GNSS Coordinate Transformations & Geodesy Module
 * Implements ECEF to RTN (Radial, Along-Track, Cross-Track),
 * WGS-84 coordinate transformations, and satellite topocentric geometry.
 */

// WGS-84 Ellipsoid constants
export const WGS84_A = 6378137.0; // Semi-major axis (meters)
export const WGS84_F = 1.0 / 298.257223563; // Flattening
export const WGS84_E2 = 2 * WGS84_F - WGS84_F * WGS84_F; // First eccentricity squared
export const SPEED_OF_LIGHT = 299792458.0; // Speed of light in vacuum (m/s)

/**
 * Convert satellite clock bias in nanoseconds to equivalent user range error in meters.
 * rangeError = clockNs * 10^-9 * c
 */
export function clockNsToMeters(clockNs: number): number {
  return clockNs * 1e-9 * SPEED_OF_LIGHT;
}

export interface Vector3D {
  x: number;
  y: number;
  z: number;
}

export interface RTNError {
  radial: number;      // ΔR (meters) - strictly in line with earth center
  alongTrack: number;  // ΔT (meters) - in the direction of satellite velocity vector
  crossTrack: number;  // ΔN (meters) - normal to orbital plane
  orbit3D: number;     // 3D root-sum-square error (meters)
}

/**
 * Compute vector cross product: a x b
 */
export function crossProduct(a: Vector3D, b: Vector3D): Vector3D {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x
  };
}

/**
 * Compute vector dot product: a . b
 */
export function dotProduct(a: Vector3D, b: Vector3D): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

/**
 * Compute vector magnitude (norm)
 */
export function vectorNorm(v: Vector3D): number {
  return Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
}

/**
 * Normalize a 3D vector to unit length
 */
export function normalizeVector(v: Vector3D): Vector3D {
  const norm = vectorNorm(v);
  if (norm === 0) return { x: 0, y: 0, z: 0 };
  return {
    x: v.x / norm,
    y: v.y / norm,
    z: v.z / norm
  };
}

/**
 * Transform ECEF satellite position error (ΔX, ΔY, ΔZ) into the Satellite Orbital Local Frame (RTN).
 * 
 * @param pos Reference satellite position vector in ECEF (meters)
 * @param vel Satellite velocity vector in ECEF (m/s)
 * @param deltaPos Position error vector (Broadcast - Reference) in ECEF (meters)
 */
export function transformEcefToRTN(
  pos: Vector3D,
  vel: Vector3D,
  deltaPos: Vector3D
): RTNError {
  // 1. Radial unit vector (e_R) points from Earth center towards satellite
  const e_R = normalizeVector(pos);

  // 2. Cross-track (Normal) unit vector (e_C) is perpendicular to the orbital plane
  // e_C = (r x v) / ||r x v||
  const hVector = crossProduct(pos, vel);
  const e_C = normalizeVector(hVector);

  // 3. Along-track (In-track) unit vector (e_T) completes right-handed system
  // e_T = e_C x e_R
  const e_T = crossProduct(e_C, e_R);

  // Project error vector onto RTN basis
  const radial = dotProduct(deltaPos, e_R);
  const alongTrack = dotProduct(deltaPos, e_T);
  const crossTrack = dotProduct(deltaPos, e_C);

  const orbit3D = Math.sqrt(deltaPos.x * deltaPos.x + deltaPos.y * deltaPos.y + deltaPos.z * deltaPos.z);

  return {
    radial,
    alongTrack,
    crossTrack,
    orbit3D
  };
}

/**
 * Converts Geodetic Coordinates (lat, lon degrees, height meters) to ECEF (X, Y, Z).
 */
export function geodeticToEcef(latDeg: number, lonDeg: number, heightM: number): Vector3D {
  const latRad = (latDeg * Math.PI) / 180.0;
  const lonRad = (lonDeg * Math.PI) / 180.0;

  const sinLat = Math.sin(latRad);
  const cosLat = Math.cos(latRad);
  const sinLon = Math.sin(lonRad);
  const cosLon = Math.cos(lonRad);

  const N = WGS84_A / Math.sqrt(1.0 - WGS84_E2 * sinLat * sinLat);

  const x = (N + heightM) * cosLat * cosLon;
  const y = (N + heightM) * cosLat * sinLon;
  const z = (N * (1.0 - WGS84_E2) + heightM) * sinLat;

  return { x, y, z };
}

/**
 * Converts ECEF coordinates (meters) to Geodetic (Lat, Lon degrees, Alt km).
 */
export function ecefToGeodetic(x: number, y: number, z: number): { latDeg: number; lonDeg: number; altKm: number } {
  const lonRad = Math.atan2(y, x);
  const p = Math.sqrt(x * x + y * y);
  let latRad = Math.atan2(z, p * (1.0 - WGS84_E2));
  for (let i = 0; i < 4; i++) {
    const sinLat = Math.sin(latRad);
    const N = WGS84_A / Math.sqrt(1.0 - WGS84_E2 * sinLat * sinLat);
    latRad = Math.atan2(z + WGS84_E2 * N * sinLat, p);
  }
  const sinLat = Math.sin(latRad);
  const N = WGS84_A / Math.sqrt(1.0 - WGS84_E2 * sinLat * sinLat);
  const altM = p / Math.cos(latRad) - N;
  return {
    latDeg: (latRad * 180.0) / Math.PI,
    lonDeg: (lonRad * 180.0) / Math.PI,
    altKm: altM / 1000.0
  };
}

/**
 * Calculates topocentric Azimuth and Elevation (degrees) and geometric range
 * from a ground receiver to a GNSS satellite in ECEF.
 */
export function calculateAzimuthElevation(
  receiverLatDeg: number,
  receiverLonDeg: number,
  receiverEcef: Vector3D,
  satelliteEcef: Vector3D
): { azimuthDeg: number; elevationDeg: number; rangeMeters: number } {
  const dx = satelliteEcef.x - receiverEcef.x;
  const dy = satelliteEcef.y - receiverEcef.y;
  const dz = satelliteEcef.z - receiverEcef.z;

  const rangeMeters = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (rangeMeters === 0) return { azimuthDeg: 0, elevationDeg: 90, rangeMeters: 0 };

  const latRad = (receiverLatDeg * Math.PI) / 180.0;
  const lonRad = (receiverLonDeg * Math.PI) / 180.0;

  const sinLat = Math.sin(latRad);
  const cosLat = Math.cos(latRad);
  const sinLon = Math.sin(lonRad);
  const cosLon = Math.cos(lonRad);

  // Topocentric ENU (East, North, Up) coordinates
  const east = -sinLon * dx + cosLon * dy;
  const north = -sinLat * cosLon * dx - sinLat * sinLon * dy + cosLat * dz;
  const up = cosLat * cosLon * dx + cosLat * sinLon * dy + sinLat * dz;

  const horizDist = Math.sqrt(east * east + north * north);
  
  let azimuthRad = Math.atan2(east, north);
  if (azimuthRad < 0) azimuthRad += 2 * Math.PI;

  const elevationRad = Math.atan2(up, horizDist);

  return {
    azimuthDeg: (azimuthRad * 180.0) / Math.PI,
    elevationDeg: (elevationRad * 180.0) / Math.PI,
    rangeMeters
  };
}

/**
 * Calculate Global User Range Error (URE) for a GPS satellite given RTN errors and clock error.
 * GPS ICD standard formula:
 * URE_orbit = sqrt( 0.96 * R^2 + 0.04 * (T^2 + N^2) )
 * URE_total = sqrt( (URE_orbit)^2 + (c * dt)^2 )
 */
export function calculateUserRangeError(
  radialErrorM: number,
  alongTrackErrorM: number,
  crossTrackErrorM: number,
  clockErrorMeters: number
): { orbitUreM: number; totalUreM: number } {
  const orbitUreM = Math.sqrt(
    0.96 * (radialErrorM * radialErrorM) +
    0.04 * (alongTrackErrorM * alongTrackErrorM + crossTrackErrorM * crossTrackErrorM)
  );

  const totalUreM = Math.sqrt(orbitUreM * orbitUreM + clockErrorMeters * clockErrorMeters);

  return {
    orbitUreM,
    totalUreM
  };
}

/**
 * RINEX Navigation Broadcast Ephemeris Parser & Keplerian Propagator
 * Implements standard IS-GPS-200 / Galileo ICD satellite position & clock calculation.
 */

import { Vector3D } from '../coordinateTransforms';

// Earth's universal gravitational parameter for WGS-84 (m^3/s^2)
export const GM_EARTH = 3.986005e14;
// Earth's rotation rate (rad/s)
export const OMEGA_E_DOT = 7.2921151467e-5;
// Relativistic correction constant F = -2*sqrt(GM)/c^2 (s / sqrt(m))
export const F_RELATIVISTIC = -4.442807633e-10;

export interface BroadcastEphemeris {
  satelliteId: string;
  epochUtc: string;
  tocSecondsOfWeek: number;
  toeSecondsOfWeek: number;
  gpsWeek: number;
  
  // Satellite clock correction coefficients
  af0: number; // Clock bias (s)
  af1: number; // Clock drift (s/s)
  af2: number; // Frequency drift / acceleration (s/s^2)

  // Orbital parameters
  iode: number; // Issue of Data, Ephemeris
  crs: number; // Amplitude of sine harmonic correction to orbit radius (m)
  deltaN: number; // Mean motion difference from computed value (rad/s)
  m0: number; // Mean anomaly at reference time (rad)
  cuc: number; // Amplitude of cosine harmonic correction to argument of latitude (rad)
  eccentricity: number; // Eccentricity (dimensionless)
  cus: number; // Amplitude of sine harmonic correction to argument of latitude (rad)
  sqrtA: number; // Square root of semi-major axis (sqrt(m))
  cic: number; // Amplitude of cosine harmonic correction to inclination (rad)
  omega0: number; // Longitude of ascending node at weekly epoch (rad)
  cis: number; // Amplitude of sine harmonic correction to inclination (rad)
  i0: number; // Inclination angle at reference time (rad)
  crc: number; // Amplitude of cosine harmonic correction to orbit radius (m)
  omega: number; // Argument of perigee (rad)
  omegaDot: number; // Rate of right ascension (rad/s)
  idot: number; // Rate of inclination angle (rad/s)
}

/**
 * Propagates satellite position and clock bias in ECEF from broadcast ephemeris at target GPS seconds of week.
 */
export function propagateBroadcastOrbit(
  eph: BroadcastEphemeris,
  targetSow: number
): { position: Vector3D; velocity: Vector3D; clockBiasNs: number } {
  const a = eph.sqrtA * eph.sqrtA;
  const n0 = Math.sqrt(GM_EARTH / (a * a * a));
  const n = n0 + eph.deltaN;

  // Time from ephemeris reference epoch toe
  let tk = targetSow - eph.toeSecondsOfWeek;
  if (tk > 302400) tk -= 604800;
  if (tk < -302400) tk += 604800;

  // Mean anomaly
  const mk = eph.m0 + n * tk;

  // Solve Kepler's equation for Eccentric Anomaly Ek: Ek - e*sin(Ek) = Mk
  let ek = mk;
  for (let iter = 0; iter < 15; iter++) {
    const f = ek - eph.eccentricity * Math.sin(ek) - mk;
    const fPrime = 1.0 - eph.eccentricity * Math.cos(ek);
    const deltaEk = f / fPrime;
    ek -= deltaEk;
    if (Math.abs(deltaEk) < 1e-12) break;
  }

  // True anomaly vk
  const sinNu = (Math.sqrt(1.0 - eph.eccentricity * eph.eccentricity) * Math.sin(ek)) / (1.0 - eph.eccentricity * Math.cos(ek));
  const cosNu = (Math.cos(ek) - eph.eccentricity) / (1.0 - eph.eccentricity * Math.cos(ek));
  const vk = Math.atan2(sinNu, cosNu);

  // Argument of latitude
  const phiK = vk + eph.omega;

  // Second harmonic perturbations
  const sin2Phi = Math.sin(2.0 * phiK);
  const cos2Phi = Math.cos(2.0 * phiK);

  const deltaUk = eph.cus * sin2Phi + eph.cuc * cos2Phi;
  const deltaRk = eph.crs * sin2Phi + eph.crc * cos2Phi;
  const deltaIk = eph.cis * sin2Phi + eph.cic * cos2Phi;

  // Corrected argument of latitude, radius, inclination
  const uk = phiK + deltaUk;
  const rk = a * (1.0 - eph.eccentricity * Math.cos(ek)) + deltaRk;
  const ik = eph.i0 + deltaIk + eph.idot * tk;

  // Orbital plane positions
  const xPrime = rk * Math.cos(uk);
  const yPrime = rk * Math.sin(uk);

  // Corrected longitude of ascending node
  const omegaK = eph.omega0 + (eph.omegaDot - OMEGA_E_DOT) * tk - OMEGA_E_DOT * eph.toeSecondsOfWeek;

  // Earth-Centered Earth-Fixed (ECEF) coordinates
  const cosOmega = Math.cos(omegaK);
  const sinOmega = Math.sin(omegaK);
  const cosI = Math.cos(ik);
  const sinI = Math.sin(ik);

  const x = xPrime * cosOmega - yPrime * cosI * sinOmega;
  const y = xPrime * sinOmega + yPrime * cosI * cosOmega;
  const z = yPrime * sinI;

  // Satellite velocity estimation
  const ekDot = n / (1.0 - eph.eccentricity * Math.cos(ek));
  const phiKDot = (Math.sqrt(1.0 - eph.eccentricity * eph.eccentricity) / (1.0 - eph.eccentricity * Math.cos(ek))) * ekDot;
  const ukDot = phiKDot * (1.0 + 2.0 * (eph.cus * cos2Phi - eph.cuc * sin2Phi));
  const rkDot = a * eph.eccentricity * Math.sin(ek) * ekDot + 2.0 * (eph.crs * cos2Phi - eph.crc * sin2Phi) * phiKDot;
  const ikDot = eph.idot + 2.0 * (eph.cis * cos2Phi - eph.cic * sin2Phi) * phiKDot;

  const xPrimeDot = rkDot * Math.cos(uk) - rk * Math.sin(uk) * ukDot;
  const yPrimeDot = rkDot * Math.sin(uk) + rk * Math.cos(uk) * ukDot;
  const omegaKDot = eph.omegaDot - OMEGA_E_DOT;

  const vx = (xPrimeDot - yPrime * cosI * omegaKDot) * cosOmega - (xPrime * omegaKDot + yPrimeDot * cosI - yPrime * sinI * ikDot) * sinOmega;
  const vy = (xPrimeDot - yPrime * cosI * omegaKDot) * sinOmega + (xPrime * omegaKDot + yPrimeDot * cosI - yPrime * sinI * ikDot) * cosOmega;
  const vz = yPrimeDot * sinI + yPrime * cosI * ikDot;

  // Clock bias with relativistic correction
  let dtFromToc = targetSow - eph.tocSecondsOfWeek;
  if (dtFromToc > 302400) dtFromToc -= 604800;
  if (dtFromToc < -302400) dtFromToc += 604800;

  const dtr = F_RELATIVISTIC * eph.eccentricity * eph.sqrtA * Math.sin(ek);
  const clockBiasSec = eph.af0 + eph.af1 * dtFromToc + eph.af2 * dtFromToc * dtFromToc + dtr;
  const clockBiasNs = clockBiasSec * 1e9;

  return {
    position: { x, y, z },
    velocity: { x: vx, y: vy, z: vz },
    clockBiasNs
  };
}

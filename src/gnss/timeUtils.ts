/**
 * GNSS Time Utility Module
 * 
 * GPS Time started on 1980-01-06 00:00:00 UTC.
 * GPS Time is a continuous time scale not perturbed by leap seconds.
 * As of 2017-present, GPS Time is ahead of UTC by exactly 18 leap seconds.
 */

// GPS Epoch in milliseconds UTC (1980-01-06T00:00:00.000Z)
export const GPS_EPOCH_MS = Date.UTC(1980, 0, 6, 0, 0, 0, 0);

// Current leap seconds between GPS Time and UTC (18 seconds)
export const CURRENT_GPS_LEAP_SECONDS = 18;

// Speed of light in vacuum (m/s) as defined in GPS ICD-200
export const SPEED_OF_LIGHT = 299792458.0;

export interface GpsTime {
  week: number;
  secondsOfWeek: number;
  leapSeconds: number;
}

/**
 * Returns leap seconds for a given date.
 */
export function getLeapSeconds(date: Date): number {
  const t = date.getTime();
  if (t >= Date.UTC(2017, 0, 1)) return 18;
  if (t >= Date.UTC(2015, 6, 1)) return 17;
  if (t >= Date.UTC(2012, 6, 1)) return 16;
  if (t >= Date.UTC(2008, 11, 31)) return 15;
  if (t >= Date.UTC(2005, 11, 31)) return 14;
  return 18; // Default to modern GPS standard
}

/**
 * Converts a standard UTC Date to GPS Time (Week and Seconds of Week).
 */
export function utcToGpsTime(utcDate: Date): GpsTime {
  const leapSeconds = getLeapSeconds(utcDate);
  // Add leap seconds to UTC to get GPS time in milliseconds
  const gpsTimeMs = utcDate.getTime() + (leapSeconds * 1000) - GPS_EPOCH_MS;
  
  const totalSeconds = gpsTimeMs / 1000.0;
  const secondsInWeek = 604800; // 7 * 86400
  
  const week = Math.floor(totalSeconds / secondsInWeek);
  const secondsOfWeek = totalSeconds % secondsInWeek;

  return {
    week,
    secondsOfWeek: Math.round(secondsOfWeek * 1000) / 1000,
    leapSeconds
  };
}

/**
 * Converts GPS Time (Week and Seconds of Week) back to UTC Date.
 */
export function gpsTimeToUtc(week: number, secondsOfWeek: number, leapSeconds = CURRENT_GPS_LEAP_SECONDS): Date {
  const secondsInWeek = 604800;
  const totalGpsSeconds = (week * secondsInWeek) + secondsOfWeek;
  const gpsTimeMs = GPS_EPOCH_MS + (totalGpsSeconds * 1000);
  const utcMs = gpsTimeMs - (leapSeconds * 1000);
  return new Date(utcMs);
}

/**
 * Format GPS Time into standard readable string.
 */
export function formatGpsTime(week: number, secondsOfWeek: number): string {
  return `GPS Wk ${week} + ${secondsOfWeek.toFixed(1)}s`;
}

/**
 * Convert nanoseconds clock error to equivalent range error in meters.
 * range_error = c * time_error
 */
export function clockNsToMeters(clockErrorNs: number): number {
  return (clockErrorNs * 1e-9) * SPEED_OF_LIGHT;
}

/**
 * Convert range error in meters to equivalent clock error in nanoseconds.
 */
export function metersToClockNs(meters: number): number {
  return (meters / SPEED_OF_LIGHT) * 1e9;
}

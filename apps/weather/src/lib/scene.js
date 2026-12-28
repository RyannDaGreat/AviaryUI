/**
 * From a forecast model to what the hero shows at one moment: the weather row, and the props of the sky scene.
 *
 * Unit note: astro.js (suncalc v2) gives degrees with azimuth clockwise from north; SkyScene wants radians with azimuth
 * 0 at south and positive toward west (suncalc v1). This file is the one place that converts.
 */
import {indexAt} from "./forecast.js";
import {sunPosition, moonInfo, toInstant} from "./astro.js";

const RAD = Math.PI / 180;
const HALF_TURN_DEG = 180;  // north-based azimuth minus this is south-based

/**
 * Pure function. Wraps an angle in radians to [-pi, pi).
 *
 * @param {number} angle
 * @returns {number}
 *
 * @example wrapPi(3 * Math.PI / 2) // -1.5707963267948966
 * @example wrapPi(0.5)              // 0.5
 */
export function wrapPi(angle) {
  return ((((angle + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
}

/**
 * Pure function. The weather at a time as one flat row (the model's `current` shape). The moment of `model.now` is the
 * current block itself (live data has 15-minute values); any other time is the hourly row holding it.
 *
 * @param {object} model - forecast.js normalize() result
 * @param {number|null} ms - Naive ms, or null for now
 * @returns {object} {time, temperature, apparent, code, isDay, windSpeed, ...}
 *
 * @example // rowAt(model, null).temperature // the current temperature
 * @example // rowAt(model, model.hourly.time[30]).time // model.hourly.time[30]
 */
export function rowAt(model, ms) {
  if (ms == null || ms === model.now) return model.current;
  const index = indexAt(model.hourly.time, ms);
  const row = {time: model.hourly.time[index]};
  for (const key of Object.keys(model.hourly)) if (key !== "time") row[key] = model.hourly[key][index];
  return row;
}

/**
 * Pure function. SkyScene props for a weather row at a place.
 *
 * @param {object} row - rowAt() result
 * @param {{latitude: number}} place - With longitude
 * @param {number} utcOffsetMs - The place's offset east of UTC
 * @returns {object} SkyScene props (without theme and paused)
 *
 * @example // sceneProps(rowAt(model, null), model.place, model.utcOffsetMs).sunAltitude // 0.72 (radians)
 */
export function sceneProps(row, place, utcOffsetMs) {
  const instant = toInstant(row.time, utcOffsetMs);
  const sun = sunPosition(instant, place.latitude, place.longitude);
  const moon = moonInfo(instant, place.latitude, place.longitude);
  return {
    code: row.code ?? 0, isDay: row.isDay ?? 1, cloudCover: row.cloudCover ?? 0, precipitation: row.precipitation ?? 0, snowfall: row.snowfall ?? 0,
    windSpeed: row.windSpeed ?? 0, windDirection: row.windDirection ?? 0, windGusts: row.windGusts ?? 0, temperature: row.temperature ?? 15,
    visibility: row.visibility ?? null, sunAltitude: sun.altitude * RAD, sunAzimuth: wrapPi((sun.azimuth - HALF_TURN_DEG) * RAD),
    moonPhase: moon.phase, moonAltitude: moon.altitude * RAD, moonFraction: moon.fraction, time: row.time,
  };
}

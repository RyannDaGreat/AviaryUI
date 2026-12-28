/**
 * Sky scene maths: colours, weather mood, sun and moon geometry, landscape ridges, lightning. All pure (or near-pure
 * with an injected RNG), so SkyScene.svelte only draws. Angles are radians unless a name says degrees.
 *
 * Scene orientation: the viewer faces south (northern-hemisphere default), so east is on the left, the sun rises on
 * the left and sets on the right, and a westerly wind (blowing east) moves things to the left.
 */
import {interpolateRgb} from "d3-interpolate";
import {rgb} from "d3-color";
import {describeCode} from "./weatherCodes.js";

const DEGREE = Math.PI / 180;

// Sky colours by sun altitude in degrees: [altitude, zenith, mid sky, horizon]. Twilight bands follow the standard
// definitions: astronomical -18..-12, nautical -12..-6, civil -6..0; golden hour is about 0..6 degrees.
const SKY_STOPS = [
  [-90, "#02040f", "#050a22", "#0b1333"],
  [-18, "#03061a", "#081030", "#141d48"],
  [-12, "#050b27", "#0f1a48", "#28306a"],
  [-6, "#0e1b4a", "#2b3778", "#8c5a7c"],
  [-2, "#1b3170", "#5a5898", "#ef8a58"],
  [1, "#2c52a0", "#8b8bbd", "#ffab68"],
  [6, "#3a70c0", "#88aee0", "#ffd39c"],
  [15, "#3577cf", "#71ade8", "#c9e4f4"],
  [90, "#1d60c6", "#5a9fe9", "#b4daf6"],
];

// Sun glow (the warm light around the sun and along the horizon) by sun altitude: [degrees, colour, strength 0..1].
const GLOW_STOPS = [
  [-90, "#3a2a5a", 0],
  [-14, "#3a2a5a", 0],
  [-8, "#7a4a7a", 0.25],
  [-3, "#ff7448", 0.7],
  [0, "#ff8a3c", 0.95],
  [4, "#ffae5c", 0.8],
  [10, "#ffdc9c", 0.45],
  [30, "#fff2d6", 0.32],
  [90, "#ffffff", 0.28],
];

// Lowest overcast each kind implies, whatever cloudCover says (rain falls from clouds).
const OVERCAST_FLOOR = {clear: 0, partly: 0.25, cloudy: 0.85, fog: 0.6, drizzle: 0.8, rain: 0.9, freezing: 0.9, snow: 0.9,
  showers: 0.7, snowshowers: 0.7, thunder: 0.95, hail: 0.95};
// How much each kind darkens the sky (a thunderstorm's anvil blocks most light).
const STORM_BY_KIND = {rain: 0.35, freezing: 0.3, showers: 0.3, snowshowers: 0.15, snow: 0.1, thunder: 0.85, hail: 0.9};
// Rain intensity a kind shows even when the rate reads 0 (the code says it rains; the rate is often an hourly average).
const RAIN_FLOOR = {drizzle: 0.3, rain: 0.4, freezing: 0.4, showers: 0.45, thunder: 0.6, hail: 0.55};
const SNOW_FLOOR = {snow: 0.4, snowshowers: 0.45};
const RAIN_SCALE_MM_H = 6;  // rate at which rain intensity reaches 63 % (1 - 1/e); 10 mm/h is heavy rain
const SNOW_SCALE_CM_H = 1.5;  // same for snow; 3 cm/h is a heavy snowfall
const GUST_STREAKS_KMH = 60;  // gusts from here draw wind streaks
const HURRICANE_KMH = 118;  // Beaufort 12
const HEAT_FROM_C = 35;  // heat shimmer from this temperature
const HEAT_FULL_C = 48;
const FROST_C = -10;  // frost tint from this temperature down
const FROST_FULL_C = -30;
const SNOW_COVER_C = -8;  // at or below this the ground is shown snow-covered even when nothing falls (deep cold keeps old snow)
const FOG_CLEAR_M = 8000;  // visibility above this shows no haze
const FOG_THICK_M = 800;  // visibility below this shows full fog
const SAND_FROM_C = 26;  // ground turns from grass to sand between these temperatures
const SAND_FULL_C = 36;
const WIND_SIDEWAYS_MIN = 0.4;  // a north or south wind still drifts sideways this much (it reads as motion toward or away from the viewer)

/**
 * Pure function. Clamps x to 0..1.
 *
 * @param {number} x
 * @returns {number}
 *
 * @example clamp01(1.4) // 1
 * @example clamp01(0.3) // 0.3
 */
export function clamp01(x) {
  return Math.min(1, Math.max(0, x));
}

/**
 * Pure function. Hermite smoothstep: 0 at edge0, 1 at edge1, smooth between (edges may be in either order).
 *
 * @param {number} edge0
 * @param {number} edge1
 * @param {number} x
 * @returns {number}
 *
 * @example smoothstep(0, 10, 5)  // 0.5
 * @example smoothstep(0, 4, 1)   // 0.15625
 * @example smoothstep(4, 0, 1)   // 0.84375
 */
export function smoothstep(edge0, edge1, x) {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Pure function. Mixes two CSS colours in RGB.
 *
 * @param {string} a - CSS colour at t = 0
 * @param {string} b - CSS colour at t = 1
 * @param {number} t - 0..1
 * @returns {string} "rgb(r, g, b)"
 *
 * @example mix("#000000", "#ffffff", 0.5) // "rgb(128, 128, 128)"
 */
export function mix(a, b, t) {
  return interpolateRgb(a, b)(clamp01(t));
}

/**
 * Pure function. A CSS colour with an alpha.
 *
 * @param {string} cssColor
 * @param {number} alpha - 0..1
 * @returns {string} "rgba(r, g, b, a)"
 *
 * @example withAlpha("#ff0000", 0.5) // "rgba(255, 0, 0, 0.5)"
 */
export function withAlpha(cssColor, alpha) {
  const c = rgb(cssColor);
  c.opacity = clamp01(alpha);
  return c.formatRgb();
}

/**
 * Pure function. Scales a colour's brightness (0 black, 1 unchanged).
 *
 * @param {string} cssColor
 * @param {number} factor
 * @returns {string} "rgb(r, g, b)"
 *
 * @example shade("#80a0c0", 0.5) // "rgb(64, 80, 96)"
 */
export function shade(cssColor, factor) {
  const c = rgb(cssColor);
  return rgb(c.r * factor, c.g * factor, c.b * factor).formatRgb();
}

/**
 * Pure function. The grey (slightly blue) of a colour's luminance, for overcast skies.
 *
 * @param {string} cssColor
 * @returns {string} "rgb(r, g, b)"
 *
 * @example greyOf("#3577cf") // "rgb(106, 111, 119)"
 */
export function greyOf(cssColor) {
  const c = rgb(cssColor);
  const luminance = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  const BLUE_CAST = [0.95, 1, 1.07];  // overcast light is a touch cool
  return rgb(luminance * BLUE_CAST[0], luminance * BLUE_CAST[1], luminance * BLUE_CAST[2]).formatRgb();
}

/**
 * Pure function. Interpolates a table of [key, ...values] rows at x (colours mix in RGB, numbers linearly).
 *
 * @param {Array<Array>} stops - Rows sorted by key
 * @param {number} x
 * @returns {Array} The interpolated values (without the key)
 *
 * @example interpolateStops([[0, "#000000", 0], [10, "#ffffff", 1]], 5) // ["rgb(128, 128, 128)", 0.5]
 */
export function interpolateStops(stops, x) {
  const upper = stops.findIndex(row => row[0] >= x);
  if (upper <= 0) return (upper === 0 ? stops[0] : stops[stops.length - 1]).slice(1);
  const a = stops[upper - 1], b = stops[upper];
  const t = (x - a[0]) / (b[0] - a[0]);
  return a.slice(1).map((value, i) => typeof value === "number" ? value + (b[i + 1] - value) * t : mix(value, b[i + 1], t));
}

/**
 * Pure function. How overcast the sky reads, 0..1: cloud cover, raised to the floor the weather kind implies.
 *
 * @param {number} cloudCover - 0..100 %
 * @param {string} kind - describeCode(..).kind
 * @returns {number}
 *
 * @example overcastOf(30, "clear") // 0.3
 * @example overcastOf(30, "rain")  // 0.9
 */
export function overcastOf(cloudCover, kind) {
  return Math.max(clamp01((cloudCover ?? 0) / 100), OVERCAST_FLOOR[kind] ?? 0);
}

/**
 * Pure function. The sky's colours for a sun altitude, cloud cover and weather kind.
 *
 * @param {number} sunAltitude - Radians above the horizon (negative below)
 * @param {number} cloudCover - 0..100 %
 * @param {string} kind - describeCode(..).kind
 * @returns {{zenith: string, mid: string, horizon: string, glow: string, glowStrength: number, light: number,
 *   stars: number, cloudLit: string, cloudShade: string, haze: string, night: string}} CSS colours; light, stars and
 *   glowStrength are 0..1 (light: how bright the scene is; stars: how visible stars are)
 *
 * @example skyPalette(0.9, 0, "clear").zenith        // "rgb(41, 108, 203)"  (deep day blue)
 * @example skyPalette(0.02, 0, "clear").horizon      // "rgb(255, 172, 106)"  (golden hour)
 * @example skyPalette(-0.5, 0, "clear").stars        // 1
 * @example skyPalette(0.9, 100, "thunder").light     // 0.27  (dark storm)
 */
export function skyPalette(sunAltitude, cloudCover, kind) {
  const degrees = sunAltitude / DEGREE;
  const overcast = overcastOf(cloudCover, kind);
  const storm = STORM_BY_KIND[kind] ?? 0;
  const [clearZenith, clearMid, clearHorizon] = interpolateStops(SKY_STOPS, degrees);
  const [glowColour, glowClear] = interpolateStops(GLOW_STOPS, degrees);
  const greyness = Math.pow(overcast, 1.4) * 0.9;
  const darkness = 1 - storm * 0.6 * overcast;
  const tone = colour => shade(mix(colour, greyOf(colour), greyness), darkness);
  const daylight = smoothstep(-14, 8, degrees);
  const light = daylight * (1 - 0.45 * Math.pow(overcast, 2)) * darkness;
  const night = "#0a1030";  // the ambient tint of unlit things at night
  const STORM_SHADE = "#2a3038";
  const cloudLit = shade(mix(mix("#ffffff", glowColour, glowClear * 0.55), "#c8ccd4", overcast * 0.4), 0.18 + 0.82 * light);
  const cloudShade = mix(shade(mix(clearMid, "#7c8694", 0.6), 0.25 + 0.6 * light), STORM_SHADE, storm * overcast);
  return {
    zenith: tone(clearZenith), mid: tone(clearMid), horizon: tone(clearHorizon),
    glow: glowColour, glowStrength: glowClear * (1 - overcast * 0.85),
    light: Math.round(light * 1000) / 1000,
    stars: Math.round((1 - smoothstep(-15, -4, degrees)) * Math.pow(1 - overcast, 1.5) * 1000) / 1000,
    cloudLit, cloudShade, haze: tone(mix(clearHorizon, "#d8dde4", 0.5)), night,
  };
}

/**
 * Pure function. Signed sideways wind for the scene, km/h (+ right, - left). The viewer faces south, so a wind
 * blowing east moves left. A wind from due north or south keeps WIND_SIDEWAYS_MIN of its speed sideways, so it
 * still visibly moves the clouds.
 *
 * @param {number} windSpeed - km/h
 * @param {number} windDirection - Degrees the wind comes FROM (meteorological)
 * @returns {number}
 *
 * @example sidewaysWind(20, 270) // -20  (westerly: blows east, to the left)
 * @example sidewaysWind(20, 90)  // 20
 * @example sidewaysWind(20, 0)   // 8  (northerly: kept to 40 %)
 */
export function sidewaysWind(windSpeed, windDirection) {
  const across = Math.sin((windDirection ?? 0) * DEGREE);
  const sign = across < 0 ? -1 : 1;
  const amount = WIND_SIDEWAYS_MIN + (1 - WIND_SIDEWAYS_MIN) * Math.abs(across);
  return Math.round(sign * amount * (windSpeed ?? 0) * 1000) / 1000;
}

/**
 * Pure function. The weather's effect on the scene: overcast, storm, precipitation type and intensity, wind, fog,
 * heat and frost, each 0..1 unless noted.
 *
 * @param {object} weather - {kind, cloudCover, precipitation (mm/h), snowfall (cm/h), windSpeed, windDirection,
 *   windGusts (km/h), temperature (°C), visibility (m or null)}
 * @returns {{kind: string, overcast: number, storm: number, rain: number, rainType: string|null, snow: number,
 *   hail: boolean, lightning: boolean, wind: number, gust: number, hurricane: boolean, fog: number, heat: number,
 *   frost: number, snowGround: boolean, snowCaps: boolean, sand: number}} wind is signed km/h (+ right)
 *
 * @example weatherMood({kind: "rain", cloudCover: 100, precipitation: 6, snowfall: 0, windSpeed: 20, windDirection: 270, windGusts: 30, temperature: 12, visibility: 20000}).rain // 0.632
 * @example weatherMood({kind: "snow", cloudCover: 100, precipitation: 1, snowfall: 2, windSpeed: 10, windDirection: 0, windGusts: 20, temperature: -2, visibility: 3000}).snowGround // true
 */
export function weatherMood(weather) {
  const {kind, cloudCover, precipitation, snowfall, windSpeed, windDirection, windGusts, temperature, visibility} = weather;
  const snowKind = kind === "snow" || kind === "snowshowers";
  const rainType = {drizzle: "drizzle", freezing: "freezing", rain: "rain", showers: "rain", thunder: "rain", hail: "rain"}[kind] ?? null;
  const rate = (value, scale) => 1 - Math.exp(-(value ?? 0) / scale);
  const round = x => Math.round(x * 1000) / 1000;
  const rain = rainType ? Math.max(RAIN_FLOOR[kind], rate(precipitation, RAIN_SCALE_MM_H)) : 0;
  const snow = snowKind ? Math.max(SNOW_FLOOR[kind], rate(snowfall, SNOW_SCALE_CM_H)) : rate(snowfall, SNOW_SCALE_CM_H) * 0.6;
  const strongest = Math.max(windGusts ?? 0, windSpeed ?? 0);
  const fogFromVisibility = visibility == null ? 0 : smoothstep(FOG_CLEAR_M, FOG_THICK_M, visibility);
  return {
    kind, rainType,
    overcast: overcastOf(cloudCover, kind),
    storm: STORM_BY_KIND[kind] ?? 0,
    rain: round(rain), snow: round(snow),
    hail: kind === "hail", lightning: kind === "thunder" || kind === "hail",
    wind: sidewaysWind(windSpeed, windDirection),
    gust: round(strongest >= GUST_STREAKS_KMH ? smoothstep(GUST_STREAKS_KMH - 20, HURRICANE_KMH, strongest) : 0),
    hurricane: strongest >= HURRICANE_KMH,
    fog: round(Math.max(kind === "fog" ? 1 : 0, fogFromVisibility * 0.8)),
    heat: round(temperature >= HEAT_FROM_C ? 0.4 + 0.6 * smoothstep(HEAT_FROM_C, HEAT_FULL_C, temperature) : 0),
    frost: round(temperature <= FROST_C ? 0.4 + 0.6 * smoothstep(FROST_C, FROST_FULL_C, temperature) : 0),
    snowGround: snowKind || (snowfall ?? 0) > 0 || temperature <= SNOW_COVER_C,
    snowCaps: temperature <= 0 || (snowfall ?? 0) > 0,
    sand: round(smoothstep(SAND_FROM_C, SAND_FULL_C, temperature)),
  };
}

/**
 * Pure function. What the penguin wears and does for the weather.
 *
 * @param {object} mood - weatherMood(..)
 * @param {number} temperature - °C
 * @param {boolean} isNight - Sun below the horizon
 * @param {number} hour - Local wall-clock hour 0..23
 * @returns {{umbrella: boolean, insideOut: boolean, scarf: boolean, earmuffs: boolean, shiver: boolean,
 *   sunglasses: boolean, sweat: boolean, lantern: boolean, sleepy: boolean}}
 *
 * @example penguinOutfit({rainType: "rain", hurricane: false, snow: 0, overcast: 1}, 12, false, 14).umbrella // true
 * @example penguinOutfit({rainType: null, hurricane: false, snow: 0, overcast: 0}, 40, false, 14).sunglasses // true
 * @example penguinOutfit({rainType: null, hurricane: false, snow: 0, overcast: 0}, 5, true, 2).sleepy        // true
 */
export function penguinOutfit(mood, temperature, isNight, hour) {
  const SCARF_C = 5, EARMUFF_C = -2, SHIVER_C = -10, SUNGLASSES_C = 27, SWEAT_C = 35;
  const SUNNY_OVERCAST = 0.6;  // above this the sun is hidden: no sunglasses
  const LATE = hour >= 23 || hour < 5;
  const umbrella = mood.rainType != null;
  const snowing = mood.snow > 0;
  return {
    umbrella, insideOut: umbrella && mood.hurricane,
    scarf: temperature <= SCARF_C || snowing,
    earmuffs: temperature <= EARMUFF_C || snowing,
    shiver: temperature <= SHIVER_C,
    sunglasses: !isNight && !umbrella && !snowing && temperature >= SUNGLASSES_C && mood.overcast < SUNNY_OVERCAST,
    sweat: temperature >= SWEAT_C,
    lantern: isNight && !umbrella,
    sleepy: isNight && LATE && !umbrella,
  };
}

/**
 * Pure function. Where the sun sits in the scene. x follows azimuth (south at 0.62, so the noon sun stays right of
 * the text on the left); height follows the sine of the altitude (1 at the zenith, 0 on the horizon, negative below).
 *
 * @param {number} altitude - Radians
 * @param {number} azimuth - Radians, suncalc convention (0 south, + toward west)
 * @returns {{x: number, height: number}} x as a fraction of the width; height as a fraction of the sky's height
 *
 * @example sunScreenPosition(Math.PI / 2, 0)       // {x: 0.62, height: 1}
 * @example sunScreenPosition(0, -Math.PI / 2)      // {x: 0.44, height: 0}  (sunrise in the east, left)
 */
export function sunScreenPosition(altitude, azimuth) {
  const SOUTH_X = 0.62, SPREAD = 0.36;  // azimuth -pi..pi maps to x 0.26..0.98
  const HEIGHT_CURVE = 0.75;  // lifts low suns a little so a sun at 10 degrees clears the hills
  const s = Math.sin(altitude);
  return {x: SOUTH_X + SPREAD * (azimuth / Math.PI), height: Math.sign(s) * Math.pow(Math.abs(s), HEIGHT_CURVE)};
}

/**
 * Pure function. The lit part of the moon as a closed polygon around the moon's centre: the lit limb (a half
 * circle) then the terminator (a half ellipse of x-radius radius * cos(2 pi phase)). Waxing moons are lit on the
 * right (northern hemisphere).
 *
 * @param {number} phase - suncalc phase 0..1 (0 new, 0.25 first quarter, 0.5 full, 0.75 last quarter)
 * @param {number} radius
 * @param {number} steps - Points per half
 * @returns {Array<[number, number]>} [x, y] points
 *
 * @example moonLitPolygon(0.25, 10, 2) // [[0, -10], [10, 0], [0, 10], [0, 10], [0, 0], [0, -10]]  (right half)
 * @example moonLitPolygon(0.5, 10, 2).map(p => p[0]) // [0, -10, 0, 0, 10, 0]  (full disc)
 */
export function moonLitPolygon(phase, radius, steps) {
  const side = phase < 0.5 ? 1 : -1;
  const k = Math.cos(2 * Math.PI * phase);  // 1 new, 0 quarter, -1 full
  const round = x => Math.round(x * 1000) / 1000 + 0;  // + 0 turns -0 into 0
  const points = [];
  for (let i = 0; i <= steps; i++) {
    const angle = -Math.PI / 2 + Math.PI * i / steps;
    points.push([round(side * radius * Math.cos(angle)), round(radius * Math.sin(angle))]);
  }
  for (let i = steps; i >= 0; i--) {
    const angle = -Math.PI / 2 + Math.PI * i / steps;
    points.push([round(side * k * radius * Math.cos(angle)), round(radius * Math.sin(angle))]);
  }
  return points;
}

// Ridge shapes per landscape layer: [frequency, phase, amplitude] octaves of sines over x in 0..1.
const RIDGE_OCTAVES = {
  distant: [[1.7, 2.6, 1], [4.3, 0.7, 0.45], [11.1, 1.9, 0.15]],
  far: [[2.9, 0.4, 1], [6.3, 2.1, 0.55], [14.9, 0.9, 0.22], [31.3, 1.3, 0.07]],
  mid: [[3.3, 1.7, 1], [8.9, 0.3, 0.35], [21.4, 2.6, 0.08]],
  near: [[2.1, 4.1, 1], [6.7, 1.2, 0.25]],
};

/**
 * Pure function. A landscape layer's height at x, 0..1. The distant and far layers have sharp mountain peaks
 * (ridged sines, (1 - |sin|)^1.6) and rise toward the right, keeping the left of the scene (where the app puts text)
 * low and calm; mid and near layers roll.
 *
 * @param {number} u - x as a fraction of the width
 * @param {"distant"|"far"|"mid"|"near"} layer
 * @returns {number}
 *
 * @example ridgeHeight(0.1, "far") < ridgeHeight(0.8, "far") // true
 * @example ridgeHeight(0.5, "mid")                          // 0.791
 */
export function ridgeHeight(u, layer) {
  const octaves = RIDGE_OCTAVES[layer];
  const total = octaves.reduce((sum, [, , amplitude]) => sum + amplitude, 0);
  const peak = layer === "far" || layer === "distant";
  const raw = octaves.reduce((sum, [frequency, phase, amplitude]) => {
    const s = Math.sin(u * frequency * Math.PI + phase);
    return sum + amplitude * (peak ? Math.pow(1 - Math.abs(s), 1.6) : (s + 1) / 2);
  }, 0) / total;
  const envelope = peak ? 0.25 + 0.75 * smoothstep(0.2, 0.75, u) : 1;
  return Math.round(raw * envelope * 1000) / 1000;
}

/**
 * Near-pure function (advances the given RNG). A random star field in unit coordinates, denser and brighter in a
 * diagonal band (a faint galaxy band).
 *
 * @param {() => number} random - Uniform 0..1 generator (seeded for a stable sky)
 * @param {number} count
 * @returns {Array<{x: number, y: number, size: number, brightness: number, phase: number, speed: number}>}
 *
 * @example starField(randomLcg(1), 2).length // 2
 */
export function starField(random, count) {
  const BAND_SHARE = 0.4;  // share of stars that cluster in the band
  return Array.from({length: count}, () => {
    const inBand = random() < BAND_SHARE;
    const along = random();
    const x = inBand ? along : random();
    const y = inBand ? clamp01(bandCentre(along) + (random() - 0.5) * 0.18) : random();
    const bright = Math.pow(random(), 3);
    return {x, y, size: 0.5 + bright * 1.3, brightness: 0.35 + 0.65 * bright, phase: random() * Math.PI * 2, speed: 0.6 + random() * 2.2};
  });
}

/**
 * Pure function. The galaxy band's centre height (fraction of the sky) at x: a diagonal from lower centre to top
 * right, away from the text on the left.
 *
 * @param {number} u - x as a fraction of the width
 * @returns {number}
 *
 * @example bandCentre(0.5)  // 0.6
 * @example bandCentre(1)    // 0
 */
export function bandCentre(u) {
  return 1.2 - 1.2 * u;
}

/**
 * Near-pure function (advances the given RNG). A branching lightning bolt by midpoint displacement: the main
 * channel from start to end plus thinner side branches.
 *
 * @param {() => number} random - Uniform 0..1 generator
 * @param {[number, number]} start - [x, y] in pixels (cloud base)
 * @param {[number, number]} end - [x, y] in pixels (ground)
 * @param {number} depth - Subdivisions (2^depth segments in the main channel)
 * @returns {Array<{points: Array<[number, number]>, width: number}>} Main channel first (width 1), branches thinner
 *
 * @example lightningBolt(randomLcg(3), [0, 0], [0, 100], 3)[0].points.length // 9
 */
export function lightningBolt(random, start, end, depth) {
  const BRANCH_CHANCE = 0.35, BRANCH_LENGTH = 0.45, ROUGHNESS = 0.22;
  const displace = (a, b, level) => {
    if (level === 0) return [a];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const middle = [(a[0] + b[0]) / 2 + (random() - 0.5) * length * ROUGHNESS * 2, (a[1] + b[1]) / 2 + (random() - 0.5) * length * ROUGHNESS * 0.5];
    return [...displace(a, middle, level - 1), ...displace(middle, b, level - 1)];
  };
  const main = [...displace(start, end, depth), end];
  const bolts = [{points: main, width: 1}];
  main.slice(1, -2).forEach((point, i) => {
    if (random() > BRANCH_CHANCE) return;
    const remaining = (end[1] - point[1]) * BRANCH_LENGTH * (0.4 + random() * 0.6);
    const tip = [point[0] + (random() - 0.5) * remaining * 1.4, point[1] + remaining];
    bolts.push({points: [...displace(point, tip, Math.max(1, depth - 2)), tip], width: 0.45 * (1 - i / main.length)});
  });
  return bolts;
}

/**
 * Pure function. Everything the sky scene draws, derived from SkyScene's props: weather kind, mood, palette, the
 * penguin's outfit, and where the sun and moon are. A risen moon adds a little light at night (more when fuller).
 *
 * @param {object} props - SkyScene props (code, isDay, cloudCover, precipitation, snowfall, windSpeed, windDirection,
 *   windGusts, temperature, visibility, sunAltitude, sunAzimuth, moonPhase, moonAltitude, moonFraction, time)
 * @returns {{kind: string, mood: object, palette: object, outfit: object, isNight: boolean, hour: number,
 *   sun: {x: number, height: number}, moon: {visible: boolean, height: number, phase: number, fraction: number}}}
 *
 * @example sceneModel({code: 63, isDay: 1, cloudCover: 100, precipitation: 4, temperature: 12, sunAltitude: 0.6, sunAzimuth: 0, moonAltitude: -1, time: 0}).outfit.umbrella // true
 * @example sceneModel({code: 0, isDay: 0, cloudCover: 0, temperature: 5, sunAltitude: -0.6, sunAzimuth: 2, moonAltitude: 0.5, moonPhase: 0.5, moonFraction: 1, time: 0}).moon.visible // true
 */
export function sceneModel(props) {
  const MOONLIGHT = 0.07;  // a full moon lifts the night's light level this much
  const {code, cloudCover, temperature, sunAltitude, sunAzimuth, moonAltitude, moonPhase, moonFraction, time} = props;
  const kind = describeCode(code).kind;
  const mood = weatherMood({...props, kind});
  const base = skyPalette(sunAltitude, cloudCover, kind);
  const moonUp = (moonAltitude ?? -1) > 0;
  const moonlight = moonUp ? MOONLIGHT * (moonFraction ?? 0) * (1 - mood.overcast * 0.7) * (1 - smoothstep(-6, 2, sunAltitude / DEGREE)) : 0;
  const palette = {...base, light: Math.min(1, base.light + moonlight)};
  const isNight = sunAltitude < 0;
  const hour = new Date(time ?? 0).getUTCHours();  // naive ms: UTC fields hold the place's wall clock
  return {
    kind, mood, palette, isNight, hour,
    outfit: penguinOutfit(mood, temperature, isNight, hour),
    sun: sunScreenPosition(sunAltitude, sunAzimuth ?? 0),
    moon: {visible: moonUp, height: moonUp ? Math.pow(Math.sin(moonAltitude), 0.75) : 0, phase: moonPhase ?? 0.5, fraction: moonFraction ?? 1},
  };
}

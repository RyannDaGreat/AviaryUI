/**
 * Coaster ride sound, the mapping half: pure functions from the physics state of a car (speed, vertical and lateral G, slope, curvature, which
 * zone it is in, how upside down it is) to the parameters of the sound layers (ridesound.js builds the Web Audio graph and applies them).
 * Every layer is continuous in the state and zero at rest, so a stopped car is silent and nothing switches on or off.
 * No Web Audio, no THREE: runs in node.
 */

/** Top speed of a coaster car (blocks per second; the same as PHYS.maxSpline in cart.js, which this file does not import so that it stays standalone). Speeds are shares of it. */
export const TOP_SPEED = 52;
/** Speed of sound in blocks (metres) per second, for the Doppler shift. */
export const SOUND_SPEED = 343;
/** The surfaces: spacing between rail joints or board gaps (blocks), the two formant bands of the wheel roar [Hz at rest, Hz at top speed], and the level of the structure boom under the track. */
export const SURFACES = {
  steel: {joint: 6, bands: [[160, 620], [1100, 3200]], boom: 0, clackHz: 620},
  wood: {joint: 2.5, bands: [[110, 340], [600, 1500]], boom: 1, clackHz: 340},
};
/**
 * Gain of the wind layer at top speed on the flat. It was 0.55, which rendered the wind alone 10 dB over the footsteps at top speed on the flat and 17 dB
 * over them on a drop; at this gain the wind in a drop is under a gale on the ground (sound/windlevel.js; tests/wind295.mjs measures it). The wheels,
 * rail and structure carry the ride's sound.
 */
export const WIND_GAIN = 0.04;
/** Distance between the links of a lift chain (blocks): the ratchet clanks at lift speed over this. */
export const CHAIN_LINK = 0.8;
/** Lateral G where wheel squeal starts and where it is full; vertical G below which the wheels are unloaded; up-vector height where the car starts to hang and where it is fully upside down. */
export const SQUEAL_FROM = 1.2, SQUEAL_FULL = 4, UNLOADED = 0, INVERT_FROM = 0.2, INVERT_FULL = -0.6;
/** Curvature (1 / blocks) at which a bend counts as half as tight as it can squeal. */
export const CURVE_HALF = 0.02;

/** Pure function. Smooth 0 to 1 step between a and b (works for a > b too). @example smooth(0, 4, 2) // 0.5 */
export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Pure function. Linear blend. @example mix(100, 300, 0.5) // 200 */
export const mix = (a, b, t) => a + (b - a) * t;

/**
 * Pure function. How hard the wheels press on the rail: 1 at 1 G, sinking to a hush at 0 G (the car is airborne at a crest), a little more under load.
 *
 * @example wheelLoad(1) // 1
 * @example wheelLoad(0) // 0.15 (the hush at the crest)
 * @example wheelLoad(3) // 1.4
 */
export const wheelLoad = vertical => vertical >= 1 ? 1 + 0.2 * (vertical - 1) : 0.15 + 0.85 * smooth(UNLOADED, 1, vertical);

/**
 * Pure function. Clack rate in hits per second: speed over the spacing of the joints, so it follows the car exactly.
 *
 * @example clackRate(12, "steel") // 2
 * @example clackRate(30, "wood") // 12
 * @example clackRate(0, "steel") // 0
 */
export const clackRate = (speed, surface) => speed / SURFACES[surface].joint;

/**
 * Pure function. Ratchet rate of a lift chain in clanks per second (0 when the car is not on the chain).
 *
 * @example chainRate(3.2, true) // 4
 */
export const chainRate = (liftSpeed, onChain) => onChain ? liftSpeed / CHAIN_LINK : 0;

/**
 * Pure function. Doppler factor on frequencies for a source moving toward (+) or away from (-) the listener at `toward` blocks per second.
 *
 * @example dopplerFactor(0) // 1
 * @example dopplerFactor(34.3) // 1.111 (approaching)
 */
export const dopplerFactor = toward => SOUND_SPEED / (SOUND_SPEED - toward);

/**
 * Pure function. The layers of the ride sound for one state.
 *
 * @param {{speed: number, vertical: number, lateral: number, slopeDown: number, curvature: number, upY: number, onChain: boolean, liftSpeed: number, brake: number}} s
 *   speed: blocks per second (>= 0); vertical, lateral: G (vertical 1 = on the rail, below 0 = airborne); slopeDown: how steeply the car heads down, -1..1 (1 = straight down);
 *   curvature: 1 / blocks of the rail; upY: world height of the car's up vector (1 upright, -1 upside down); onChain: on a lift chain; liftSpeed: chain speed; brake: 0..1 how hard a brake run holds the car
 * @param {"steel"|"wood"} surface
 * @returns {object} roar (gain, f1, f2: band frequencies, rumble), clack (rate, gain, f), chain (rate, gain), wind (gain, f), squeal (gain, f), creak (gain, f), hiss (gain), boom (gain); all gains 0 at rest
 *
 * @example rideLayers({speed: 0, vertical: 1, lateral: 0, slopeDown: 0, curvature: 0, upY: 1, onChain: false, liftSpeed: 0, brake: 0}, "steel").roar.gain // 0
 */
export function rideLayers(s, surface) {
  const S = SURFACES[surface], x = s.speed / TOP_SPEED, load = wheelLoad(s.vertical);
  const slip = smooth(SQUEAL_FROM, SQUEAL_FULL, Math.abs(s.lateral)) * (s.curvature / (s.curvature + CURVE_HALF));
  const swell = Math.max(0, s.slopeDown) * x; // the roar and the wind swell on a drop
  return {
    roar: {gain: 0.5 * x ** 1.2 * load * (1 + 0.5 * swell), f1: mix(S.bands[0][0], S.bands[0][1], x), f2: mix(S.bands[1][0], S.bands[1][1], x), rumble: 0.6 * x * load},
    clack: {rate: clackRate(s.speed, surface), gain: 0.7 * x ** 0.8 * load, f: S.clackHz},
    chain: {rate: chainRate(s.liftSpeed, s.onChain && s.speed > 0), gain: s.onChain ? 0.5 * Math.min(1, s.speed / s.liftSpeed) : 0},
    wind: {gain: WIND_GAIN * x ** 2 * (1 + 1.2 * swell), f: mix(250, 3200, x)},
    squeal: {gain: 0.4 * slip * x, f: mix(1800, 3300, x)},
    creak: {gain: 0.35 * smooth(INVERT_FROM, INVERT_FULL, s.upY) * Math.sqrt(x), f: mix(90, 160, x)},
    hiss: {gain: 0.4 * s.brake * x},
    boom: {gain: 0.5 * S.boom * x ** 1.5 * load},
  };
}

/**
 * Pure function. What the listener hears of the car: `inside` is the rider (muffled by the car, no distance), else a player beside the track.
 *
 * @param {boolean} inside @param {number} speed - blocks per second @param {number} outsideGain - distance loudness 0..1 @param {number} outsideCutoff - Hz the air leaves
 * @returns {{gain: number, cutoff: number}}
 *
 * @example listenerMix(true, 0, 1, 20000) // {gain: 1, cutoff: 1400}
 * @example listenerMix(false, 26, 0.2, 4000) // {gain: 0.2, cutoff: 4000}
 */
export const listenerMix = (inside, speed, outsideGain, outsideCutoff) => inside ? {gain: 1, cutoff: mix(1400, 5400, speed / TOP_SPEED)} : {gain: outsideGain, cutoff: outsideCutoff};

/**
 * Space radiation on the Moon, as rules. The Moon has no air to stop the sun's particles, so now and then a solar flare passes: a warning, then
 * a minute and a half of harm for anyone out in the open. Cover stops it: a cave, a base, the ship, or three blocks of rock over your head.
 *
 * Plain data and pure functions (no DOM, no three.js): the runtime (radiation.js), the HUD (ui/Hud.svelte) and the node tests import it.
 *
 * Saved games need no change: the flare schedule is a pure function of the Moon's clock (space/index.js `clock`), the same for every player, and
 * the dose is worked out afresh every frame from what is over the player's head. Nothing about a flare is stored.
 *
 * Glossary: dose = how hard the radiation hits the player right now, 0 (none) to 1 (the peak of a flare in the open); cover = blocks of rock
 * over the head (a block with a `shield` number counts that many); exposure = the share of the dose that gets through (1 in the open, 0 under cover).
 */
import {hash3, rand01, smoothstep} from "../noise.js";

/** Cover (blocks over the head) that stops all radiation. Three is the figure the owner asked for: a roof you can dig in a few seconds. */
export const SHIELD_BLOCKS = 3;
/**
 * How many blocks above the head the cover scan looks. A technical limit: the scan costs one block lookup per step, so it must stop somewhere; 24 is
 * far above SHIELD_BLOCKS, so only a roof of glass, leaves or gaps spread over more than 24 blocks is missed, and that is no cover anyway.
 */
export const PROBE_RANGE = 24;
/** Cover a Radiation Shield block gives by itself: one block of lead-grey metal stops what three blocks of rock stop. */
export const SHIELD_BLOCK_COVER = SHIELD_BLOCKS;
/** Share of a flare that a worn Shield Visor keeps off the player (0..1). */
export const VISOR_SHIELD = 0.6;

/**
 * The flare schedule: time is cut into slots of SLOT_SECONDS (17.5 minutes); each slot holds one flare, starting at a hashed time inside the first
 * SLOT_SPREAD seconds of its slot. The gap between two flares is SLOT_SECONDS plus the difference of two starts, so it falls between 10 and 25
 * minutes (SLOT_SECONDS - SLOT_SPREAD to SLOT_SECONDS + SLOT_SPREAD). The longest flare (warning and flare) ends well before the slot does.
 */
export const SLOT_SECONDS = 1050, SLOT_SPREAD = 450;
/** Seconds of warning before a flare reaches the surface (long enough to dig a roof or walk to a cave), and seconds a flare lasts. */
export const FLARE_WARNING = 45, FLARE_SECONDS = 90;
/** Seconds a flare takes to reach its peak and to die away again. */
export const FLARE_RISE = 6, FLARE_FALL = 15;
/** Salt of the schedule's hash: the schedule is the same for every world and every player. */
const SALT_FLARE = 0x51a4e;

/** The dose of ordinary sunlight on the open Moon (0..1): shown on the meter, harmless. */
export const BACKGROUND_DOSE = 0.04;
/** Dose below which nothing is harmed (above the background), and health points lost per second at a dose of 1. A minute at the peak costs 7.2 points: about three and a half hearts. */
export const DAMAGE_FROM = 0.1, DRAIN_PER_SECOND = 0.12;
/** Dose from which the screen shows static noise, and the noise opacity (0..1) at a dose of 1. */
export const NOISE_FROM = 0.15, NOISE_PEAK = 0.6;

/**
 * Pure function. Seconds on the Moon's clock at which the warning of slot k's flare starts.
 *
 * @param {number} k - slot number (whole)
 * @returns {number}
 *
 * @example warningStart(0) === warningStart(0) // true (the same for every player)
 * @example warningStart(3) - 3 * SLOT_SECONDS < SLOT_SPREAD // true
 */
export const warningStart = k => k * SLOT_SECONDS + rand01(hash3(SALT_FLARE, k, 0, 0)) * SLOT_SPREAD;

/**
 * Pure function. Where the Moon's clock stands in the flare schedule.
 *
 * @param {number} t - the Moon's clock (seconds)
 * @returns {{phase: "calm"|"warning"|"flare", intensity: number, left: number, toWarning: number}} phase; the flare's strength 0..1 (0 outside the flare);
 *   seconds left in the warning or the flare (0 when calm); seconds until the next warning starts (0 during the warning and the flare)
 *
 * @example flareState(warningStart(5) - 100).phase // "calm"
 * @example flareState(warningStart(5) + 10).phase // "warning"
 * @example flareState(warningStart(5) + FLARE_WARNING + 40).intensity // 1 (the plateau)
 * @example flareState(warningStart(5) + FLARE_WARNING + FLARE_SECONDS + 1).phase // "calm"
 */
export function flareState(t) {
  const k = Math.floor(t / SLOT_SECONDS), warn = warningStart(k), begin = warn + FLARE_WARNING, end = begin + FLARE_SECONDS;
  if (t < warn) return {phase: "calm", intensity: 0, left: 0, toWarning: warn - t};
  if (t < begin) return {phase: "warning", intensity: 0, left: begin - t, toWarning: 0};
  if (t < end) {
    const u = t - begin;
    return {phase: "flare", intensity: smoothstep(0, FLARE_RISE, u) * (1 - smoothstep(FLARE_SECONDS - FLARE_FALL, FLARE_SECONDS, u)), left: end - t, toWarning: 0};
  }
  return {phase: "calm", intensity: 0, left: 0, toWarning: warningStart(k + 1) - t};
}

/**
 * Pure function. When the next warning starts, on the Moon's clock: the coming one when calm, the one of the next slot during a warning or a flare.
 *
 * @param {number} t - the Moon's clock (seconds)
 * @returns {number}
 *
 * @example nextWarning(warningStart(5) - 100) === warningStart(5) // true
 * @example nextWarning(warningStart(5) + 10) === warningStart(6) // true (this one has begun)
 */
export function nextWarning(t) {
  const s = flareState(t);
  return s.phase === "calm" ? t + s.toWarning : warningStart(Math.floor(t / SLOT_SECONDS) + 1);
}

/**
 * Pure function. How many blocks of cover a block gives: its `shield` number when it has one (a Radiation Shield), else one when it is solid and
 * opaque (rock, regolith, planks, a hull plate), else none (air, glass, leaves, crystal, a torch).
 *
 * @param {{solid?: boolean, opaque?: boolean, shield?: number}|null|undefined} def - a block definition
 * @returns {number}
 *
 * @example coverOf({solid: true, opaque: true}) // 1 (regolith)
 * @example coverOf({solid: true, opaque: true, shield: 3}) // 3 (a Radiation Shield)
 * @example coverOf({solid: true, opaque: false}) // 0 (glass)
 * @example coverOf(undefined) // 0
 */
export const coverOf = def => def?.shield ?? (def?.solid && def?.opaque ? 1 : 0);

/**
 * Query (calls `coverAt`). Cover over a head: the blocks of cover in the column straight up, counted from the cell above the head, stopping as soon
 * as there are SHIELD_BLOCKS (a roof of that much is all the player needs to know) or after PROBE_RANGE cells. Cost: at most PROBE_RANGE lookups.
 *
 * @param {(y: number) => number} coverAt - cover of the cell at a height in the player's column
 * @param {number} headY - the whole-block height of the cell the head is in
 * @returns {number} 0..(SHIELD_BLOCKS + the largest `shield` number)
 *
 * @example coverAbove(y => (y >= 12 && y < 20 ? 1 : 0), 10) // 3 (stops once three are counted)
 * @example coverAbove(y => (y === 12 ? 1 : 0), 10) // 1
 * @example coverAbove(() => 0, 10) // 0 (open sky)
 */
export function coverAbove(coverAt, headY) {
  let cover = 0;
  for (let y = headY + 1; y <= headY + PROBE_RANGE && cover < SHIELD_BLOCKS; y++) cover += coverAt(y);
  return cover;
}

/**
 * Pure function. The share of the dose that reaches the player (0..1): none aboard a ship, under SHIELD_BLOCKS of cover, or in a closed room (the
 * sky light at the head is 0: a roof with no way in for light, so none for radiation); otherwise all of it, less what a worn Shield Visor keeps off.
 *
 * @param {object} o
 * @param {number} o.cover - blocks of cover over the head (coverAbove)
 * @param {number} o.skyLight - sky light (0..15) in the cell of the head: 0 under a roof with no opening
 * @param {boolean} [o.aboard] - standing on a ship or in a vehicle
 * @param {number} [o.visor] - worn shield effect (0..1; armor/catalog.js `shield`)
 * @returns {number}
 *
 * @example exposure({cover: 0, skyLight: 15}) // 1 (the open plain)
 * @example exposure({cover: 3, skyLight: 0}) // 0 (three blocks of regolith)
 * @example exposure({cover: 2, skyLight: 15}) // 1 (two blocks over a hole open at the side)
 * @example exposure({cover: 0, skyLight: 15, visor: 0.6}) // 0.4 (a visor on the open plain)
 * @example exposure({cover: 1, skyLight: 0}) // 0 (a closed room: a base)
 * @example exposure({cover: 0, skyLight: 15, aboard: true}) // 0 (the ship)
 */
export function exposure({cover, skyLight, aboard = false, visor = 0}) {
  if (aboard || cover >= SHIELD_BLOCKS || skyLight === 0) return 0;
  return 1 - Math.min(1, Math.max(0, visor));
}

/**
 * Pure function. The dose the player takes (0..1): the background of sunlight and the flare's strength, times the exposure.
 *
 * @param {number} intensity - flare strength (flareState)
 * @param {number} exp - exposure (exposure())
 * @returns {number}
 *
 * @example dose(0, 1) // 0.04 (the open plain on a calm day)
 * @example dose(1, 1) // 1 (the peak of a flare in the open)
 * @example dose(1, 0) // 0 (under cover)
 */
export const dose = (intensity, exp) => exp * (BACKGROUND_DOSE + (1 - BACKGROUND_DOSE) * intensity);

/**
 * Pure function. Health points lost per second at a dose: nothing up to DAMAGE_FROM, then rising to DRAIN_PER_SECOND at a dose of 1.
 *
 * @example drainRate(BACKGROUND_DOSE) // 0
 * @example drainRate(1) // 0.12
 * @example drainRate(0.55) // 0.06 (half way between DAMAGE_FROM and 1)
 */
export const drainRate = d => d <= DAMAGE_FROM ? 0 : DRAIN_PER_SECOND * (d - DAMAGE_FROM) / (1 - DAMAGE_FROM);

/**
 * Pure function. Opacity (0..1) of the static noise over the screen at a dose: none below NOISE_FROM, growing smoothly to NOISE_PEAK at a dose of 1.
 *
 * @example noiseOpacity(0.04) // 0
 * @example noiseOpacity(1) // 0.6
 * @example noiseOpacity(0.5) > 0 && noiseOpacity(0.5) < 0.6 // true
 */
export const noiseOpacity = d => NOISE_PEAK * smoothstep(NOISE_FROM, 1, d);

/**
 * Pure function. The meter's plain words: what the radiation is doing and what to do about it.
 *
 * @param {{phase: string, left: number}} flare - from flareState
 * @param {boolean} sheltered - the player is under cover
 * @returns {string}
 *
 * @example meterText({phase: "calm", left: 0}, false) // "Calm"
 * @example meterText({phase: "warning", left: 31.2}, false) // "Flare in 32 s: take cover"
 * @example meterText({phase: "flare", left: 80}, false) // "Solar flare: take cover"
 * @example meterText({phase: "flare", left: 80}, true) // "Solar flare: sheltered"
 */
export function meterText(flare, sheltered) {
  if (flare.phase === "flare") return sheltered ? "Solar flare: sheltered" : "Solar flare: take cover";
  if (flare.phase === "warning") return sheltered ? `Flare in ${Math.ceil(flare.left)} s: sheltered` : `Flare in ${Math.ceil(flare.left)} s: take cover`;
  return "Calm";
}

/**
 * Pure function. The toast for a change of the flare phase, or null when the change needs none.
 *
 * @param {string} from - the phase before
 * @param {string} to - the phase now
 * @returns {string|null}
 *
 * @example phaseToast("calm", "warning") // "Solar flare in 45 s: get under 3 blocks of rock"
 * @example phaseToast("warning", "flare") // "The flare is here. Stay under cover"
 * @example phaseToast("flare", "calm") // "All clear. The flare has passed"
 * @example phaseToast("calm", "calm") // null
 */
export function phaseToast(from, to) {
  if (from === to) return null;
  if (to === "warning") return `Solar flare in ${FLARE_WARNING} s: get under ${SHIELD_BLOCKS} blocks of rock`; // short: a toast is one line; the meter's tooltip lists the other shelters
  if (to === "flare") return "The flare is here. Stay under cover";
  if (from === "flare" || from === "warning") return "All clear. The flare has passed";
  return null;
}

/**
 * Sound profiles of the door kinds. A profile says which effect plays when a motion starts and ends, per direction, so a wooden door
 * creaks open and thuds shut, an iron gate clanks, a glass sliding door whooshes. The effects are the door sounds of sfx/doors.js
 * (`door_wood_open`, `door_iron_close`, `door_glass_slide`, `portcullis_chain`...) and `creak` of sound/sfx.js; `pitch` and `volume` are the `game.sound` options.
 */

/** Phases of a motion in the order they happen. */
export const PHASES = ["start-open", "end-open", "start-close", "end-close"];

/** Profile name to phase to the list of [effect, options] played then. A missing phase is silent on purpose. */
export const PROFILES = {
  wood: {"start-open": [["door_wood_open"]], "start-close": [["creak", {volume: 0.5}]], "end-close": [["door_wood_close"]]},
  heavy: {"start-open": [["door_wood_heavy_open"]], "start-close": [["creak", {pitch: 0.7}]], "end-close": [["door_wood_heavy_close"]]},
  iron: {"start-open": [["door_iron_open"]], "start-close": [["creak", {pitch: 0.8}]], "end-close": [["door_iron_close"]]},
  stone: {"start-open": [["door_stone_slide"]], "start-close": [["door_stone_slide", {pitch: 0.95}]], "end-close": [["door_wood_heavy_close", {pitch: 0.6, volume: 0.6}]]},
  glass: {"start-open": [["door_glass_slide"]], "start-close": [["door_glass_slide", {pitch: 0.9}]]},
  paper: {"start-open": [["door_paper_slide"]], "start-close": [["door_paper_slide", {pitch: 0.95}]]},
  shutter: {"start-open": [["shutter_open"]], "start-close": [["shutter_close"]]},
  chain: {"start-open": [["portcullis_chain"]], "start-close": [["portcullis_chain", {pitch: 1.1, volume: 0.7}]], "end-close": [["portcullis_drop", {volume: 0.8}]]},
  flap: {"start-open": [["door_wood_open", {pitch: 1.3, volume: 0.7}]], "end-close": [["door_wood_close", {pitch: 1.3, volume: 0.7}]]},
};

/**
 * Command. Plays what a profile has for a phase at the middle of a construct (a profile with no entry for a phase plays nothing).
 *
 * @param {import("../game.js").Game} game
 * @param {string|null} profile - key of PROFILES (kind field `sfx`); null plays the wood profile
 * @param {string} phase - one of PHASES
 * @param {number[]} anchor - world cell [x, y, z] of the construct's part (0, 0, 0)
 */
export function playKindSound(game, profile, phase, anchor) {
  const table = PROFILES[profile ?? "wood"];
  if (!table) throw new Error(`doors/sounds.js: unknown sound profile ${profile}`);
  for (const [name, opts] of table[phase] ?? []) game.sound(name, anchor[0] + 0.5, anchor[1] + 1, anchor[2] + 0.5, opts);
}

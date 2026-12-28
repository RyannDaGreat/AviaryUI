/**
 * The organ of the Flooded Cathedral (cathedral_props.js ORGAN): six coloured keys, one per window hue (cathedral_blocks.js). Use a key and it plays its note (sounds_cathedral.js `ug_organ_N`).
 * Play the hymn the six windows of the apse show, from the south, in their colours (cathedral_geom.js HYMN), each note within HYMN_GAP seconds of the one before, and the crypt gate
 * (the iron grille at the east end of the crypt, cathedral_geom.js VAULT) opens onto the vault with the reliquary chest.
 *
 * The keys stand in fixed places of the building's frame, and the gate too, so the gate is found from the key that was played, with no state in the world.
 */
import {ID} from "../../blocks.js";
import {HYMN, VAULT} from "./cathedral_geom.js";
import {ORGAN} from "./cathedral_props.js";

/** The longest pause (seconds) between two notes of the hymn; after it the tune starts over. */
export const HYMN_GAP = 6;
/** How the organ sounds: the volume of a note and of the hymn's close, and the height (blocks over the key) the sound comes from (the pipes). */
const NOTE_VOLUME = 1.1, CLOSE_VOLUME = 1.3, PIPES_HIGH = 6;

/**
 * Pure function. One step of the hymn tracker: a note pressed at a time. The tune is followed while the notes match HYMN from its start; a wrong note starts the tune over
 * (and counts as its first note when it is the hymn's first), and a pause of more than HYMN_GAP does too.
 *
 * @param {{at: number, last: number}} state - notes matched so far, and the time of the last note (seconds)
 * @param {number} note - the key number (0..5) @param {number} now - seconds
 * @returns {{state: {at: number, last: number}, done: boolean}} done when the whole hymn has just been played
 * @example hymnStep({at: 0, last: 0}, HYMN[0], 10).state.at // 1
 * @example hymnStep({at: 1, last: 10}, HYMN[1], 12).state.at // 2
 * @example hymnStep({at: 1, last: 10}, HYMN[1], 20).state.at // 0 (too late)
 * @example hymnStep({at: 5, last: 10}, HYMN[5], 11).done // true
 * @example hymnStep({at: 3, last: 10}, (HYMN[3] + 1) % 6, 11).state.at // 0 (wrong note)
 */
export function hymnStep({at, last}, note, now) {
  const carried = now - last <= HYMN_GAP ? at : 0, next = note === HYMN[carried] ? carried + 1 : note === HYMN[0] ? 1 : 0;
  return next === HYMN.length ? {state: {at: 0, last: now}, done: true} : {state: {at: next, last: now}, done: false};
}

/**
 * Pure function. The cells of the crypt gate, found from the cell of the organ key that was used: the keyboard is fixed in the building's frame (u, v, h), so are the gate and the key number.
 *
 * @param {number} x @param {number} y @param {number} z - the key's cell @param {number} note - its key number
 * @returns {[number, number, number][]} world cells of the gate
 * @example gateCells(0, 20, 0, 0).length // 15
 * @example gateCells(0, 20, 0, 0)[0] // [63, 0, 2]
 */
export function gateCells(x, y, z, note) {
  const u0 = ORGAN.keys.u, v0 = ORGAN.keys.v[0] + note, h0 = ORGAN.floor + 1, cells = [];
  for (let v = -VAULT.door.a; v <= VAULT.door.a; v++) for (let h = VAULT.door.h[0]; h <= VAULT.door.h[1]; h++) cells.push([x + VAULT.gate - u0, y + h - h0, z + v - v0]);
  return cells;
}

/** The hymn tracker of a game (one per world; the state is not saved, a hymn is played in one sitting). */
const trackers = new WeakMap();

/**
 * Command. Plays the organ key `note` at the aimed block `t`: the note sounds from the pipes; when it completes the hymn the gate cells turn to water (the crypt is flooded) and the organ answers.
 * Mutates the game's world (the gate) and the tracker; says in the chat what happened when the gate opens. Returns true (the use is handled).
 *
 * @param {object} g - the game (sound, sim, world, chat, playTime) @param {{x: number, y: number, z: number}} t - the aimed key @param {number} note - the key number (0..5)
 * @returns {boolean}
 */
export function playOrgan(g, t, note) {
  if (!Number.isInteger(note) || note < 0 || note >= HYMN.length) throw new Error(`organ: key ${note} is not a key of the organ`);
  const at = [t.x + 0.5, t.y + PIPES_HIGH, t.z + 0.5], now = g.playTime;
  g.sound(`ug_organ_${note}`, ...at, {volume: NOTE_VOLUME});
  const step = hymnStep(trackers.get(g) ?? {at: 0, last: -HYMN_GAP * 2}, note, now);
  trackers.set(g, step.state);
  if (!step.done) return true;
  g.sound("ug_organ_hymn", ...at, {volume: CLOSE_VOLUME});
  let opened = 0;
  for (const [x, y, z] of gateCells(t.x, t.y, t.z, note)) if (g.world.getBlock(x, y, z) === ID.crypt_gate) { g.sim.set(x, y, z, ID.water_8); opened++; }
  g.chat.post(opened ? "The hymn rings through the nave. Far below, iron grinds, and the crypt gate opens." : "The hymn rings through the nave. Nothing answers: the crypt gate is open already.");
  return true;
}

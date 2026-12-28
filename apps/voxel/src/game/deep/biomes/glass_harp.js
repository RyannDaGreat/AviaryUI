/**
 * The glass harp of the Glass Hollows (glass_geom.js HARP, glass_blocks.js Prism Glass): right-click any prism glass, a rod of the harp or a tinted spire of the forest, and it rings the note
 * of its colour (sounds_glass.js, eight notes of a major scale). A strike is also heard by the glass creatures about (bestiary/underground/glass.js): the one that carries that note shatters,
 * the others shiver and take double damage for a moment. Nothing is saved: a note is a sound and a sound is not state.
 */
import {PRISM_COLORS} from "./glass_blocks.js";
import {hexRgb} from "../../color.js";
import {pitchOf} from "../../bestiary/underground/glass.js";

/** How far (blocks) a note is heard by glass creatures, how long (s) the others stay stunned, the damage that shatters the one that carries the note. */
const HEARD = 24, SHIVER = 2.5, SHATTER = 999;
/** Particles of a struck rod: count, speed, size, life, lift. */
const STRIKE_PUFF = [12, 2.4, 0.3, 1, 0.4];
/** The colours of the eight rods (linear rgb 0..1), by note. */
const NOTE_RGB = PRISM_COLORS.map(([, , light]) => hexRgb(light));

/**
 * Pure function. What a note does to a creature: "shatter" for a glass creature carrying that note, "shiver" for any other glass creature, null for a creature that is not glass.
 *
 * @param {{id: number, def: {glass?: boolean}}} m @param {number} note
 * @returns {"shatter"|"shiver"|null}
 * @example heardBy({id: 11, def: {glass: true}}, 3) // "shatter"
 * @example heardBy({id: 11, def: {glass: true}}, 4) // "shiver"
 * @example heardBy({id: 11, def: {}}, 3) // null
 */
export const heardBy = (m, note) => !m.def.glass ? null : pitchOf(m) === note ? "shatter" : "shiver";

/**
 * Command. A right-click on a prism glass: its note rings, a puff of its colour rises, and the glass creatures within HEARD blocks answer (shatter or shiver). Always returns true (the use is handled).
 *
 * @param {object} g - the game (sound, particles, mobs) @param {{x: number, y: number, z: number}} t - the struck block @param {number} note - 0..7
 * @returns {true}
 */
export function playHarp(g, t, note) {
  if (!Number.isInteger(note) || note < 0 || note >= PRISM_COLORS.length) throw new Error(`glass harp: ${note} is not a note of the harp`);
  const at = [t.x + 0.5, t.y + 0.5, t.z + 0.5];
  g.sound(`ug_glass_${note}`, ...at);
  g.particles.burst(at, NOTE_RGB[note], ...STRIKE_PUFF);
  for (const m of g.mobs.near(at, HEARD)) {
    const heard = heardBy(m, note);
    if (heard === "shatter") g.mobs.hurt(m, SHATTER, at[0], at[2], 0);
    else if (heard === "shiver") m.stunned = Math.max(m.stunned ?? 0, SHIVER);
  }
  return true;
}

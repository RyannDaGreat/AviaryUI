/**
 * Outbreaks: now and then a living village has a few sick gnomes. Pure rules, no world access (outbreak.js plays them).
 *
 * WHY IT CANNOT GROW: an outbreak is decided by the world seed, the village and the day (`outbreakOn`), one village in `ONE_IN` per day, never one the plague already
 * took (fallen.js) and never near the spawn. It starts with at most `PATIENTS` sick gnomes of generation `PATIENT_GEN` (rules.js: such a gnome turns into a zombie that infects at
 * under an eighth of a wild one's chance, and the generation after it cannot infect at all). No outbreak starts another, and none starts while one is running.
 *
 * QUARANTINE: a patient is contained when it stands inside a closed space that a Quarantine Barricade helps to close (`enclosed`): a mob jumps one block, so a fence of one block
 * is not a wall; the barricade must be two high (or stand on a step too high to climb).
 */
import {hash3} from "../noise.js";

/** One village in this many has an outbreak on a given day. */
export const ONE_IN = 30;
/** Villages within this many blocks of the origin never have one (the demo start there is tuned to quiet villages). */
export const KEEP_OUT = 400;
/** Salt of the outbreak hash. */
const SALT = 7500;
/** Sick gnomes at the start, and the generation they carry (rules.js: generation 2 infects at 12 percent of a wild zombie's chance). */
export const PATIENTS = 3, PATIENT_GEN = 2;
/** Gnomes a village must have within its rectangle before the outbreak may start (a village keeps only a few about at a time; the patients are at most all but one of the fit ones). */
export const MIN_GNOMES = 3;
/** Seconds of sickness of a patient before it turns: [least, most]. Longer than a wild infection (rules.js) so the player has time to arrive and act. */
export const PATIENT_SECONDS = [210, 270];
/** The player is told, and the patients chosen, when closer than this many blocks to the village's rectangle. */
export const START_REACH = 60;
/** An outbreak is forgotten (the creatures go on by the plague's own rules) when the player is farther than this many blocks from the village centre. */
export const FORGET_REACH = 180;
/** Coins for each patient that was cured, and for each that was contained (a barricade kept it in). */
export const COINS_CURED = 3, COINS_CONTAINED = 2;
/** Cells an `enclosed` search may visit before it calls the space open. Hard limit: the search runs every second for each patient, so its cost must be bounded. */
export const ENCLOSURE_CELLS = 150;
/** How far (blocks) a patient may fall from one cell to the next before the space counts as open (a fall of more than a mob would survive is not a wall). */
const DROP = 3;
/** Neighbour steps (x, z). */
const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/**
 * Pure function. Whether a village has an outbreak on a given day.
 *
 * @param {string|number} seed - world seed @param {number} cx @param {number} cz - the village's centre @param {number} day - whole days since the world began
 * @returns {boolean}
 *
 * @example outbreakOn("s", 0, 0, 5) // false (the origin keeps its peace)
 * @example Array.from({length: 3000}, (_, d) => outbreakOn("s", 900, 900, d)).filter(Boolean).length // about 100 (one day in thirty)
 */
export const outbreakOn = (seed, cx, cz, day) => Math.hypot(cx, cz) >= KEEP_OUT && hash3(seed, cx + day * 7919, cz - day * 104729, SALT) % ONE_IN === 0;

/**
 * Pure function. The compass word of the direction from one point to another ("north" is -z, as on the game's map).
 *
 * @param {number} dx @param {number} dz - from the player to the place
 * @returns {string}
 *
 * @example compass(0, -50) // "north"
 * @example compass(40, 40) // "south east"
 */
export function compass(dx, dz) {
  const sector = Math.round(Math.atan2(dx, -dz) / (Math.PI / 4)), names = ["north", "north east", "east", "south east", "south", "south west", "west", "north west"];
  return names[((sector % 8) + 8) % 8];
}

/**
 * Pure function. Whether a patient at a cell is shut in, and whether a Quarantine Barricade is part of the shutting. The search walks the cells a mob could walk to (one
 * step up, up to DROP down) from the start cell, and gives up as "open" when it finds more than ENCLOSURE_CELLS cells or a step down with no floor in reach.
 *
 * @param {(x: number, y: number, z: number) => 0|1|2} cell - what the cell holds: 0 free, 1 solid, 2 a barricade (solid too)
 * @param {number[]} start - [x, y, z] of the patient's feet
 * @returns {{shut: boolean, barricade: boolean}}
 *
 * @example // a pit of free cells inside a ring of barricades two high, on a floor at y=-1: shut, and a barricade closes it
 * const ring = (x, y, z) => y < 0 ? 1 : (Math.abs(x) === 2 || Math.abs(z) === 2) && y < 2 ? 2 : 0;
 * enclosed(ring, [0, 0, 0]) // {shut: true, barricade: true}
 * @example // the same ring one block high: a mob steps up and out
 * enclosed((x, y, z) => y < 0 ? 1 : (Math.abs(x) === 2 || Math.abs(z) === 2) && y < 1 ? 2 : 0, [0, 0, 0]).shut // false
 * @example enclosed((x, y, z) => y < 0 ? 1 : 0, [0, 0, 0]).shut // false (open field)
 */
export function enclosed(cell, start) {
  const seen = new Set([start.join()]), queue = [start];
  let barricade = false;
  while (queue.length) {
    const [x, y, z] = queue.pop();
    for (const [sx, sz] of STEPS) {
      const nx = x + sx, nz = z + sz;
      let found = null;
      for (let ny = y + 1; ny >= y - DROP && !found; ny--) if (cell(nx, ny, nz) === 0 && cell(nx, ny + 1, nz) === 0 && cell(nx, ny - 1, nz) !== 0 && (ny <= y || cell(x, y + 2, z) === 0)) found = ny;
      if (found === null) { if (cell(nx, y, nz) === 2 || cell(nx, y + 1, nz) === 2) barricade = true; if (cell(nx, y, nz) === 0 && cell(nx, y - 1, nz) === 0) return {shut: false, barricade}; continue; }
      const key = `${nx},${found},${nz}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (seen.size > ENCLOSURE_CELLS) return {shut: false, barricade};
      queue.push([nx, found, nz]);
    }
  }
  return {shut: true, barricade};
}

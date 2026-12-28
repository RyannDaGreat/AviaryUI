/**
 * Difficulty of the Front: four levels. A level scales what the Pale Regiment does to you (health of every soldier and machine, damage of every shot, how long they take to aim),
 * what your score is worth, and how many Vanguard riflemen of your squad come along (squad.js). The level is part of the campaign state (runtime.js) and is set from the
 * mission board or `/front level`. Module state, like fleet/marines.js `squad`: a world has one player, and the runtime sets it when it starts.
 * Plain data and small pure functions: no DOM, no three.js (the soldiers and the profile import it).
 */

/** Share by which later missions harden soldiers and machines: health and damage grow this much per mission (bestiary power). */
export const POWER_PER_MISSION = 0.12;

/**
 * The grade of each mission (route.js order): multipliers of the health and the damage of everything its posts hold, on top of the rows and the hardening above. Rows are written in their own
 * numbers (a rigger's 61, a raider's 70) and the rosters differ from mission to mission, so left alone the health of the typical soldier jumped from 34 to 85 and back to 33. `health` makes the typical
 * soldier's health follow the curve of balance.js `targetHealth` (made by `node tests/front_balance.mjs --calibrate`); `power` is 1 except where the pressure of a mission fell back (Launch Fields,
 * the Airbase and the Redoubt posted soldiers whose bullets armour cuts to one point, and Act IV's three), set by hand. tests/front_balance.mjs holds both. A mission past the table takes the last row.
 */
export const GRADE = [
  {health: 1.00, power: 1}, // 0 landing
  {health: 1.17, power: 1}, // 1 harrow
  {health: 1.07, power: 1}, // 2 bridge
  {health: 1.33, power: 1}, // 3 tankrun
  {health: 1.45, power: 1}, // 4 compound
  {health: 1.50, power: 1}, // 5 citadel
  {health: 1.29, power: 1}, // 6 mossgate
  {health: 0.58, power: 1}, // 7 brinewatch
  {health: 0.93, power: 1.5}, // 8 launchfields
  {health: 1.17, power: 2}, // 9 airbase
  {health: 2.28, power: 2}, // 10 nightraid
  {health: 0.70, power: 1}, // 11 convoy
  {health: 0.84, power: 1}, // 12 viaduct
  {health: 0.71, power: 1}, // 13 steelfield
  {health: 0.87, power: 1}, // 14 longshore
  {health: 0.98, power: 1}, // 15 skyhammer
  {health: 0.88, power: 1}, // 16 ironhold
  {health: 1.14, power: 2.4}, // 17 lifeline
  {health: 1.14, power: 1.3}, // 18 kestrel
  {health: 1.05, power: 2}, // 19 blackout
];

/** The levels: health and damage are multipliers on the enemies, aim is a multiplier on the seconds of visible aim (more is slower), score on the points, squad the riflemen that come with you. */
export const LEVELS = [
  {id: "recruit", name: "Recruit", health: 0.6, damage: 0.6, aim: 1.4, score: 0.7, squad: 3, blurb: "Soft enemies that aim slowly, and three riflemen at your side."},
  {id: "soldier", name: "Soldier", health: 1, damage: 1, aim: 1, score: 1, squad: 2, blurb: "The campaign as it was built, with two riflemen at your side."},
  {id: "veteran", name: "Veteran", health: 1.5, damage: 1.4, aim: 0.8, score: 1.5, squad: 1, blurb: "Tougher enemies that hit hard and aim fast. One rifleman at your side."},
  {id: "elite", name: "Elite", health: 2.2, damage: 2, aim: 0.6, score: 2.5, squad: 0, blurb: "Twice the punishment, quick aim, and you go alone."},
];
export const DEFAULT_LEVEL = "soldier";

/** The level in force (module state). */
const current = {id: DEFAULT_LEVEL};

/**
 * Pure function. A level row by id.
 * @param {string} id @returns {object}
 * @example levelOf("veteran").health // 1.5
 * @example levelOf("nonsense") // throws: unknown difficulty "nonsense"
 */
export function levelOf(id) {
  const row = LEVELS.find(l => l.id === id);
  if (!row) throw new Error(`unknown difficulty "${id}"`);
  return row;
}

/** Query. The level row in force. */
export const level = () => levelOf(current.id);

/** Command. Sets the level in force. @param {string} id - one of LEVELS */
export function setLevel(id) { levelOf(id); current.id = id; }

/**
 * Pure function. What a soldier or machine of a mission gets: `health` and `power` (damage) multipliers, the mission's hardening times the level's.
 * @param {number} mission - mission index @param {object} row - a LEVELS row
 * @returns {{health: number, power: number}}
 * @example hardness(0, levelOf("soldier")) // {health: 1, power: 1}
 * @example hardness(0, levelOf("elite")).health // 2.2 (the grade of mission 0 is near 1)
 */
export function hardness(mission, row) {
  const mine = 1 + POWER_PER_MISSION * mission, grade = GRADE[Math.min(mission, GRADE.length - 1)];
  return {health: mine * grade.health * row.health, power: mine * grade.power * row.damage};
}

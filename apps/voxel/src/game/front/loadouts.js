/**
 * HOOK POINT: the enemy loadouts of the Front. Every row here becomes one creature kind `fr_<id>` (soldiers.js builds it, enemies/index.js registers it, the World Profile
 * allows it, the Places and demos need nothing). To add a soldier, add a row; to arm one with a new gun, name a gun of military/data.js GUNS (weapons290 adds guns there).
 * Plain data: no DOM, no three.js (the profile imports it).
 *
 * A row: id, name, note (one plain line for the creature book), gun (a GUNS key), health, speed (blocks per second), role, tier (the first mission, 0..5, where it appears),
 * weight (how often it is picked when a piece needs a soldier of that tier), keep [near, far] (blocks it tries to stay between), aim (seconds of the visible aim before a burst: the
 * tell), burst (shots), gap (seconds between shots of a burst), reloadSlow (reload time x), sight (blocks it spots you at), look {shirt, pants, helmet, band, big?}, drops (loot.js rows).
 *
 * Roles (soldiers.js): line = takes cover, strafes between bursts, one in three flanks; officer = radios for reinforcements once; sniper = long aimed shots from a post;
 * heavy = slow, armoured, long bursts; scout = fast and light, rushes to flank.
 */
import {ARSENAL_LOADOUTS} from "./weapon_loadouts.js"; // weapons290's rows for the arsenal guns, appended below
import {PALE} from "./look.js";
import {ACT2_LOADOUTS} from "./act2_loadouts.js"; // Act II's units and bosses
import {ACT3_LOADOUTS, ACT3_MACHINES, ALLY_ROWS as ACT3_ALLY_ROWS} from "./act3_loadouts.js"; // Act III: the convoy, the viaduct, the Steelfields, Longshore, Skyhammer and Ironhold
import {ACT4_LOADOUTS, ACT4_ALLY_ROWS} from "./act4_loadouts.js"; // Act IV: Lifeline, Kestrel Field and Blackout

const BASE_LOADOUTS = [
  {id: "trooper", name: "Pale Trooper", note: "Sprays bursts from behind cover. Raises the gun before each one.", gun: "buzz_smg", health: 16, speed: 3.2, role: "line", tier: 0, weight: 6,
    keep: [8, 20], aim: 0.6, burst: 5, gap: 0.09, reloadSlow: 1.2, sight: 44, look: PALE, drops: [["rnd_light", 6, 16, 0.9], ["bandage", 1, 1, 0.18]]},
  {id: "rifleman", name: "Pale Rifleman", note: "Picks shots from range. A red glint shows before it fires.", gun: "ranger_rifle", health: 14, speed: 2.8, role: "line", tier: 0, weight: 4,
    keep: [16, 34], aim: 0.9, burst: 2, gap: 0.4, reloadSlow: 1.3, sight: 60, look: {...PALE, shirt: "#454a52"}, drops: [["rnd_rifle", 6, 14, 0.9], ["bandage", 1, 1, 0.18]]},
  {id: "officer", name: "Pale Officer", note: "Radios for reinforcements the moment he sees you. Shoot him first.", gun: "marshal_revolver", health: 26, speed: 3, role: "officer", tier: 0, weight: 1,
    keep: [8, 18], aim: 0.8, burst: 2, gap: 0.5, reloadSlow: 1.3, sight: 50, look: {...PALE, shirt: "#4a4440", band: "#c03a30", helmet: "#2e2a26"}, drops: [["rnd_heavy", 6, 12, 1], ["medkit", 1, 1, 0.5]]},
  {id: "sniper", name: "Pale Sniper", note: "Holds a high post. A red glint, then one hard shot.", gun: "longeye_sniper", health: 12, speed: 2.2, role: "sniper", tier: 1, weight: 2,
    keep: [34, 70], aim: 1.8, burst: 1, gap: 1, reloadSlow: 1.2, sight: 90, look: {...PALE, shirt: "#40463c", helmet: "#2e3328"}, drops: [["rnd_long", 4, 8, 1], ["medkit", 1, 1, 0.25]]},
  {id: "heavy", name: "Pale Heavy", note: "Slow and armoured, with six barrels. Strafe wide.", gun: "hornet_gun", health: 70, speed: 2, role: "heavy", tier: 2, weight: 1.5,
    keep: [10, 26], aim: 1.1, burst: 22, gap: 0.05, reloadSlow: 0.8, sight: 50, look: {...PALE, shirt: "#30343a", helmet: "#14161a", big: true}, drops: [["rnd_light", 14, 30, 1], ["medkit", 1, 2, 0.7], ["ballistic_vest", 1, 1, 0.1]]},
  {id: "scout", name: "Pale Scout", note: "Fast and light. Runs round your side.", gun: "pocket_pistol", health: 9, speed: 4.6, role: "scout", tier: 1, weight: 3,
    keep: [5, 12], aim: 0.45, burst: 3, gap: 0.22, reloadSlow: 1, sight: 40, look: {...PALE, shirt: "#5a5a52", helmet: "#3a3a36"}, drops: [["rnd_light", 4, 10, 0.8]]},
];

/** The boss rows: the Bridge Warden, the Quartermaster of the compound and the Pale Colonel of the Citadel. Not picked by weight (0): the pieces post them by name. */
const BOSS_LOADOUTS = [
  {id: "colonel", name: "The Pale Colonel", note: "Commands the Citadel. Huge, with a belt-fed gun. Keep moving.", gun: "light_machine_gun", health: 190, speed: 2.4, role: "heavy", tier: 5, weight: 0,
    keep: [10, 28], aim: 0.9, burst: 26, gap: 0.065, reloadSlow: 0.7, sight: 70, look: {...PALE, shirt: "#5a2a2a", helmet: "#101216", band: "#e8c93e", big: true},
    drops: [["rnd_rifle", 40, 80, 1], ["medkit", 3, 3, 1], ["heavy_vest", 1, 1, 1], ["gnome_coin", 30, 60, 1]]},
  {id: "warden", name: "The Bridge Warden", note: "Holds the span with six barrels. Break line of sight.", gun: "hornet_gun", health: 200, speed: 2.1, role: "heavy", tier: 2, weight: 0,
    keep: [12, 30], aim: 1.0, burst: 30, gap: 0.05, reloadSlow: 0.7, sight: 64, look: {...PALE, shirt: "#2c3640", helmet: "#12161a", band: "#4aa0d8", big: true},
    drops: [["rnd_light", 40, 80, 1], ["medkit", 2, 2, 1], ["ballistic_vest", 1, 1, 1], ["gnome_coin", 15, 30, 1]]},
  {id: "quartermaster", name: "The Quartermaster", note: "Guards the armoury with a shotgun. Deadly close, slow far off.", gun: "combat_shotgun", health: 190, speed: 2.8, role: "heavy", tier: 4, weight: 0,
    keep: [5, 14], aim: 0.8, burst: 4, gap: 0.45, reloadSlow: 0.9, sight: 48, look: {...PALE, shirt: "#5a4a2a", helmet: "#2a2216", band: "#d89a2a", big: true},
    drops: [["rnd_shell", 24, 48, 1], ["medkit", 3, 3, 1], ["heavy_vest", 1, 1, 1], ["gnome_coin", 25, 50, 1]]},
];

/** Every row: the base rows above, the arsenal rows (weapon_loadouts.js) and Act II's rows (act2_loadouts.js). */
export const ENEMY_LOADOUTS = [...BASE_LOADOUTS, ...ARSENAL_LOADOUTS, ...BOSS_LOADOUTS, ...ACT2_LOADOUTS, ...ACT3_LOADOUTS, ...ACT4_LOADOUTS];

/**
 * The machines of the Regiment: rows like the soldiers' (id, name, note, health, speed, tier, sight, drops) but with their own brains (machines.js). They are not picked by weight:
 * pieces post them by name (pieces.js: the drone port, the tank pad, landmarks).
 */
export const MACHINE_ROWS = [
  {id: "drone", name: "Pale Drone", note: "Hovers over you and fires pulse bolts. Red light, then a burst.", health: 7, speed: 4.2, tier: 1, sight: 46, drops: [["rnd_light", 3, 8, 0.7], ["bandage", 1, 1, 0.1]]},
  {id: "tank", name: "Pale Tank", note: "Slow armoured cannon. Flee its red muzzle glint, or flank it.", health: 110, speed: 1.5, tier: 3, sight: 80, drops: [["rnd_heavy", 8, 16, 1], ["medkit", 1, 2, 0.8], ["fuel_can", 1, 1, 0.4]]},
  ...ACT3_MACHINES,
];
/** The Vanguard's own people and machines (the convoy truck, the prisoners of Lifeline): not hostile, made by their mission (convoy.js, hostage.js). */
export const ALLY_ROWS = [...ACT3_ALLY_ROWS, ...ACT4_ALLY_ROWS];

/** The creature kind of a loadout row. @example kindOf({id: "trooper"}) // "fr_trooper" */
export const kindOf = row => `fr_${row.id}`;

/** The kind names of every loadout, for the World Profile (universe/profiles.js) and the creature notes. */
export const FRONT_KIND_NAMES = () => [...ENEMY_LOADOUTS, ...MACHINE_ROWS, ...ALLY_ROWS].map(kindOf);

/** The first mission of Act III and of Act IV, and the older soldiers that still appear in them (the radio officer and the sniper): the other posts of an act are its own units. */
export const ACT3_FIRST = 11, ACT4_FIRST = 17;
export const ACT3_KEEP = new Set(["officer", "sniper"]);

/**
 * Pure function. The first mission of the act a mission belongs to (0 for Acts I and II, which share their older units).
 * @example actFirst(5) // 0
 * @example actFirst(11) // 11
 * @example actFirst(16) // 11
 * @example actFirst(17) // 17
 */
export const actFirst = mission => (mission >= ACT4_FIRST ? ACT4_FIRST : mission >= ACT3_FIRST ? ACT3_FIRST : 0);

/**
 * Pure function. The loadouts that may appear in a mission (their tier is at most the mission's index; from Act III on, only the rows of the mission's own act and ACT3_KEEP), as [row, weight] pairs.
 * @example mayAppear(0).map(([r]) => r.id).includes("sniper") // false
 * @example mayAppear(2).map(([r]) => r.id).includes("heavy") // true
 * @example mayAppear(11).map(([r]) => r.id).includes("trooper") // false (Act III has its own raiders and road guards)
 * @example mayAppear(18).map(([r]) => r.id).includes("raider") // false (Act IV has its own camp guards, field guards and night guards)
 */
export const mayAppear = mission => ENEMY_LOADOUTS.filter(r => r.tier <= mission && (r.tier >= actFirst(mission) || ACT3_KEEP.has(r.id))).map(r => [r, r.weight]);

/**
 * Pure function. One loadout picked by weight for a mission, from a roll in [0, 1).
 * @param {number} mission - mission index 0..5 @param {number} roll - [0, 1)
 * @example pickLoadout(0, 0).id // "trooper"
 * @example pickLoadout(0, 0.99).id // "officer"
 */
export function pickLoadout(mission, roll) {
  const pool = mayAppear(mission);
  let r = roll * pool.reduce((s, [, w]) => s + w, 0);
  for (const [row, w] of pool) { r -= w; if (r < 0) return row; }
  return pool[pool.length - 1][0];
}

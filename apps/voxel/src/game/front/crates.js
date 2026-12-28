/**
 * HOOK POINT: what the Front's crates and its mission rewards hold. The loot tables themselves are in front/loot.js (weapons290's `FRONT_TABLES`); this file says which table
 * each military crate block uses in the Front, and which guns and armour a finished mission may add to its fixed reward.
 *
 * Crates: the Front's crate blocks are the military ones (military/blockdefs.js). In this world game.js `lootTable` swaps the table named by the block's `loot` field for
 * the Front's (`CRATE_TABLE`), so an Ammo Crate holds ammo and medicine, a Footlocker a field cache, an Armoury Crate main guns (heavy guns in the last two missions), an
 * Officer's Locker the officer's kit. Plain data: no DOM, no three.js.
 */

/** Military crate tables as the Front sees them: the block's own `loot` name -> the Front table. A name not listed here keeps its table. */
export const CRATE_TABLE = {ammo: "front_supply", depot: "front_supply", footlocker: "front_cache", crate: "front_cache", police: "front_cache", armoury: "front_armoury", gun_rack: "front_armoury", keybox: "front_officer", pantry: "front_mess"};
/** From this mission on (index 0..5) an armoury crate holds heavy guns instead of main guns. */
const HEAVY_FROM = 4;

/**
 * Pure function. The table a crate of the Front uses, from the loot name of its block and the mission it stands in.
 * @param {string} name - the block's `loot` field @param {number} mission - index 0..5
 * @example frontTable("ammo", 0) // "front_supply"
 * @example frontTable("armoury", 1) // "front_armoury"
 * @example frontTable("armoury", 5) // "front_heavy"
 * @example frontTable("urn", 0) // "urn"
 */
export const frontTable = (name, mission) => (name === "armoury" && mission >= HEAVY_FROM ? "front_heavy" : CRATE_TABLE[name] ?? name);

/**
 * One of these is added to the fixed reward of a mission: [item key, least, most, weight, first mission (0..5)]. Later missions give heavier things. Add rows here to widen it.
 */
export const REWARDS = [
  ["machine_pistol", 1, 1, 2, 0], ["double_barrel", 1, 1, 2, 0], ["magnum_pistol", 1, 1, 2, 0], ["field_vest", 1, 1, 1, 0],
  ["assault_rifle", 1, 1, 3, 1], ["suppressed_smg", 1, 1, 2, 1], ["combat_shotgun", 1, 1, 2, 1], ["recon_vest", 1, 1, 1, 1],
  ["battle_rifle", 1, 1, 2, 2], ["marksman_rifle", 1, 1, 2, 2], ["recon_helmet", 1, 1, 1, 2],
  ["light_machine_gun", 1, 1, 2, 3], ["flamethrower", 1, 1, 1.5, 3], ["assault_vest", 1, 1, 1, 3],
  ["anti_materiel_rifle", 1, 1, 1.5, 4], ["grenade_machine_gun", 1, 1, 1.5, 4], ["sapper_vest", 1, 1, 1, 4],
  ["railgun", 1, 1, 1.5, 5], ["bunker_buster", 1, 1, 1.5, 5], ["repeater_rockets", 1, 1, 1.5, 5],
];

/**
 * Pure function. The rows of REWARDS a mission may add: those whose first mission is at most `mission`.
 * @param {number} mission - index 0..5
 * @example rewardPool(0).every(r => r[4] === 0) // true
 * @example rewardPool(5).length > rewardPool(0).length // true
 */
export const rewardPool = mission => REWARDS.filter(r => r[4] <= mission);

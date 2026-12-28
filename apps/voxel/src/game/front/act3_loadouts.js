/**
 * The soldiers, bosses, machines and allies of Act III (the Dustroad convoy, the Ironspan viaduct, the Steelfields, Longshore, Skyhammer and Ironhold), in the format of loadouts.js (read its
 * header). Tiers are mission indices 11..16, so a unit appears from its own mission on. Bosses have weight 0: the pieces post them by name.
 *
 * New roles (soldiers.js): `lobber` = shoots one slow shell at a time from behind cover, with a visible aim; its `lob` field says how ({speed, gravity, damage, look, marker}): the rocket team
 * (flat and fast, smoke trail), the grenadier (a short arc) and the mortar crew (a high arc with a red ring on the ground where it will land).
 * Plain data: no DOM, no three.js.
 */
import {PALE} from "./look.js";

/** Looks: the Pale uniform dressed for the place. Desert tan (convoy), canyon grey (viaduct), steelfield olive, shore navy, plains sand, Ironhold charcoal with a red band. */
const DESERT = {...PALE, shirt: "#9a8458", pants: "#6a5a3c", helmet: "#7a6a44", band: "#e8e0c0"};
const CANYON = {...PALE, shirt: "#5a6270", pants: "#3a404a", helmet: "#2e343c", band: "#e8c93e"};
const STEELCREW = {...PALE, shirt: "#4a5238", pants: "#2e3424", helmet: "#3a4228", band: "#d8d8d0"};
const SHORECREW = {...PALE, shirt: "#2a3a58", pants: "#1e2838", helmet: "#a8b4c4", band: "#e8e8e8"};
const PLAINS = {...PALE, shirt: "#8a7a4c", pants: "#5a4e34", helmet: "#4a4a40", band: "#c83030"};
const IRONCREW = {...PALE, shirt: "#3a3a42", pants: "#22222a", helmet: "#16161c", band: "#d82828"};

export const ACT3_LOADOUTS = [
  // 11: Dustroad Convoy
  {id: "raider", name: "Road Raider", note: "Fast and loud, with a carbine. Rushes the trucks first, then you.", gun: "carbine", health: 70, speed: 4.6, role: "scout", tier: 11, weight: 5,
    keep: [6, 16], aim: 0.45, burst: 4, gap: 0.12, reloadSlow: 0.9, sight: 60, look: DESERT, drops: [["rnd_rifle", 10, 22, 1], ["bandage", 1, 2, 0.3]]},
  {id: "rocketeer", name: "Rocket Trooper", note: "Rocket launcher. A red glint, then a slow rocket: sidestep it.", gun: "rocket_tube", health: 66, speed: 2.8, role: "lobber", tier: 11, weight: 3,
    keep: [16, 40], aim: 1.2, burst: 1, gap: 1, reloadSlow: 1, sight: 70, look: {...DESERT, shirt: "#7a6a40", big: true},
    lob: {speed: 24, gravity: 3, damage: 4.2, look: "shell", rest: 3.2, marker: false}, drops: [["rnd_rocket", 1, 3, 0.8], ["medkit", 1, 1, 0.25]]},
  {id: "roadguard", name: "Dustroad Guard", note: "Assault rifle from behind the barricade. Steady bursts.", gun: "assault_rifle", health: 72, speed: 3.2, role: "line", tier: 11, weight: 6,
    keep: [10, 28], aim: 0.55, burst: 6, gap: 0.1, reloadSlow: 1, sight: 66, look: {...DESERT, shirt: "#8a7448"}, drops: [["rnd_rifle", 10, 24, 1], ["medkit", 1, 1, 0.25]]},
  // 12: Ironspan Viaduct
  {id: "railguard", name: "Viaduct Guard", note: "Battle rifle, short accurate bursts from the pylons and the deck.", gun: "battle_rifle", health: 78, speed: 3, role: "line", tier: 12, weight: 5,
    keep: [12, 32], aim: 0.65, burst: 3, gap: 0.2, reloadSlow: 1, sight: 74, look: CANYON, drops: [["rnd_rifle", 10, 24, 1], ["medkit", 1, 1, 0.3]]},
  {id: "grenadier", name: "Grenadier", note: "Lobs grenades over cover. Watch the arc, then move.", gun: "machine_pistol", health: 70, speed: 3, role: "lobber", tier: 12, weight: 3,
    keep: [10, 24], aim: 0.9, burst: 1, gap: 1, reloadSlow: 1, sight: 56, look: {...CANYON, shirt: "#6a5a40"},
    lob: {speed: 15, gravity: 14, damage: 3.4, look: "shell", rest: 2.2, marker: false}, drops: [["frag_grenade", 1, 2, 0.6], ["rnd_light", 8, 20, 0.7]]},
  // 13: The Steelfields
  {id: "tankhunter", name: "Tank Hunter", note: "Dug in with a launcher, waiting for armour. Do not sit still.", gun: "rocket_tube", health: 84, speed: 2.6, role: "lobber", tier: 13, weight: 4,
    keep: [18, 44], aim: 1.1, burst: 1, gap: 1, reloadSlow: 1, sight: 90, look: {...STEELCREW, big: true},
    lob: {speed: 28, gravity: 2, damage: 5.6, look: "shell", rest: 3, marker: false}, drops: [["rnd_rocket", 1, 3, 0.9], ["medkit", 1, 1, 0.3]]},
  {id: "tankcrew", name: "Armoured Infantry", note: "Rides with the tanks, with a squad automatic. Takes cover.", gun: "squad_automatic", health: 90, speed: 3, role: "line", tier: 13, weight: 5,
    keep: [10, 30], aim: 0.6, burst: 8, gap: 0.09, reloadSlow: 1, sight: 70, look: STEELCREW, drops: [["rnd_rifle", 12, 28, 1], ["medkit", 1, 1, 0.3]]},
  // 14: Operation Longshore
  {id: "coastguard", name: "Coast Guard", note: "Holds the beach with an assault rifle. Shoots at boats.", gun: "assault_rifle", health: 86, speed: 3.2, role: "line", tier: 14, weight: 5,
    keep: [12, 30], aim: 0.55, burst: 6, gap: 0.1, reloadSlow: 1, sight: 90, look: SHORECREW, drops: [["rnd_rifle", 12, 28, 1], ["medkit", 1, 1, 0.3]]},
  {id: "mortarman", name: "Mortar Crew", note: "Drops shells from behind the dunes. A red ring marks the landing.", gun: "pocket_pistol", health: 74, speed: 2.4, role: "lobber", tier: 14, weight: 3,
    keep: [30, 70], aim: 1.4, burst: 1, gap: 1, reloadSlow: 1, sight: 110, look: {...SHORECREW, shirt: "#3a4a68"},
    lob: {speed: 22, gravity: 11, damage: 5, look: "shell", rest: 4, marker: true}, drops: [["rnd_mortar", 1, 3, 0.6], ["medkit", 1, 1, 0.3]]},
  {id: "beachgunner", name: "Beach Gunner", note: "A belt-fed gun on a tripod. Long bursts over the water.", gun: "light_machine_gun", health: 130, speed: 2.2, role: "heavy", tier: 14, weight: 2,
    keep: [18, 44], aim: 0.9, burst: 24, gap: 0.07, reloadSlow: 0.8, sight: 100, look: {...SHORECREW, shirt: "#222e48", big: true}, drops: [["rnd_rifle", 20, 40, 1], ["medkit", 1, 2, 0.5]]},
  // 15: Operation Skyhammer
  {id: "flakcrew", name: "Flak Crew", note: "Man the flak guns. On foot they carry an SMG.", gun: "suppressed_smg", health: 80, speed: 3.6, role: "line", tier: 15, weight: 5,
    keep: [8, 22], aim: 0.45, burst: 7, gap: 0.08, reloadSlow: 0.9, sight: 70, look: PLAINS, drops: [["rnd_light", 14, 30, 1], ["bandage", 1, 2, 0.3]]},
  {id: "commando", name: "Strike Commando", note: "Very fast. Slides into the open to flank, then falls back.", gun: "carbine", health: 90, speed: 5.8, role: "scout", tier: 15, weight: 3,
    keep: [5, 14], aim: 0.35, burst: 6, gap: 0.08, reloadSlow: 0.8, sight: 66, look: {...PLAINS, shirt: "#4a4a40"}, drops: [["rnd_rifle", 12, 26, 1], ["medkit", 1, 1, 0.3]]},
  // 16: Ironhold
  {id: "ironguard", name: "Iron Guard", note: "Heavy armour and a marksman rifle. Sticks to one target.", gun: "marksman_rifle", health: 120, speed: 3, role: "line", tier: 16, weight: 5,
    keep: [16, 40], aim: 0.7, burst: 2, gap: 0.3, reloadSlow: 0.9, sight: 90, look: IRONCREW, drops: [["rnd_long", 6, 14, 1], ["medkit", 1, 1, 0.4]]},
  {id: "ironheavy", name: "Iron Gunner", note: "Minigun. A very long burst: break line of sight.", gun: "minigun", health: 170, speed: 2, role: "heavy", tier: 16, weight: 2,
    keep: [14, 36], aim: 1.0, burst: 40, gap: 0.045, reloadSlow: 0.7, sight: 80, look: {...IRONCREW, shirt: "#2a2a32", big: true}, drops: [["rnd_rifle", 30, 60, 1], ["medkit", 2, 2, 0.6]]},
  {id: "ironshade", name: "Iron Shade", note: "Quick and quiet. Runs the walls and shoots at your back.", gun: "suppressed_smg", health: 96, speed: 5.6, role: "scout", tier: 16, weight: 3,
    keep: [4, 12], aim: 0.35, burst: 8, gap: 0.07, reloadSlow: 0.9, sight: 70, look: {...IRONCREW, shirt: "#3e3e4a"}, drops: [["rnd_light", 14, 30, 1], ["bandage", 1, 2, 0.3]]},
];

/**
 * Machines of Act III (rows like loadouts.js MACHINE_ROWS, with their brains in machines.js and convoy.js): the armoured car of the ambushes, the Steel Hound (a boss tank), the coast gun,
 * the flak gun and the Iron Colossus (the last boss). The Vanguard truck is an ally (ALLY_ROWS).
 */
export const ACT3_MACHINES = [
  {id: "apc", name: "Pale Armoured Car", note: "Fast armoured car with a hull gun. Its cannon glints red first.", health: 190, speed: 3.6, tier: 11, sight: 80, drops: [["rnd_heavy", 14, 26, 1], ["medkit", 1, 2, 0.8]]},
  {id: "tankace", name: "The Steel Hound", note: "A tank ace. Fires twice before it reloads. Flank it.", health: 1020, speed: 2.4, tier: 13, sight: 100, drops: [["tank_shell", 6, 10, 1], ["medkit", 3, 3, 1], ["assault_vest", 1, 1, 1], ["gnome_coin", 50, 80, 1]]},
  {id: "strider", name: "Pale Strider", note: "A three-legged cannon walker. It glints red, then fires: take cover.", health: 700, speed: 2.4, tier: 15, sight: 110, drops: [["rnd_rocket_heavy", 2, 4, 1], ["medkit", 3, 3, 1], ["tank_shell", 4, 8, 1], ["gnome_coin", 60, 100, 1]]},
  {id: "coastgun", name: "Coast Gun", note: "A fixed gun that shells boats and beaches. Slow, long range.", health: 240, speed: 0, tier: 14, sight: 130, drops: [["rnd_heavy", 14, 26, 1], ["medkit", 1, 2, 0.6]]},
  {id: "flak", name: "Flak Gun", note: "Fires at planes and at anyone who comes close. Slow to turn.", health: 140, speed: 0, tier: 15, sight: 60, drops: [["rnd_heavy", 10, 20, 1], ["medkit", 1, 1, 0.5]]},
  {id: "atgun", name: "Anti-tank Gun", note: "Shoots at vehicles. Muzzle glows red before it fires. Ignores walkers.", health: 90, speed: 0, tier: 2, sight: 90, drops: [["rnd_heavy", 8, 16, 1], ["medkit", 1, 1, 0.5], ["tank_shell", 1, 2, 0.4]]},
  {id: "colossus", name: "The Iron Colossus", note: "A walking gun platform. Keep moving and hit it from the side.", health: 1080, speed: 1.9, tier: 16, sight: 130, drops: [["rnd_rocket_heavy", 4, 8, 1], ["medkit", 5, 5, 1], ["assault_vest", 1, 1, 1], ["gnome_coin", 120, 200, 1]]},
];

/** Friendly machines (the Vanguard's own): not hostile, not picked by tier, made by the mission that needs them (convoy.js). Same row shape. */
export const ALLY_ROWS = [
  {id: "truck", name: "Vanguard Supply Truck", note: "Carries the supplies. Drives when the road is clear. Keep it alive.", health: 160, speed: 2.6},
];

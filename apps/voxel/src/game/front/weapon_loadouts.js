/**
 * Enemy loadouts that use the front-line arsenal (weapons/): rows in the format of front/loadouts.js ENEMY_LOADOUTS, ready to be spread into it
 * (`ENEMY_LOADOUTS = [...BASE_LOADOUTS, ...ARSENAL_LOADOUTS]`). Plain data: no DOM, no three.js.
 *
 * Every gun here is hitscan: the enemy shooter code (bestiary/outlaws.js `fireGun`) fires pellets as rays and ignores a gun's `proj`, so a rocket or
 * grenade gun would act like a rifle. Tiers: the first mission (0..5) a row appears in. Armour of the drops is weapons/ items.
 */

/** The Pale Regiment's colours (the same as front/loadouts.js PALE), and the Black Guard's, the elite of the late missions. */
const PALE = {shirt: "#3c4048", pants: "#2a2d34", helmet: "#1e2026", band: "#e4e4dc", boots: "#1a1a1e"};
const BLACK_GUARD = {shirt: "#26282e", pants: "#1c1e24", helmet: "#101216", band: "#c03a30", boots: "#101216"};

export const ARSENAL_LOADOUTS = [
  {id: "assaulter", name: "Pale Assaulter", note: "Fires steady bursts from an assault rifle. Moves between cover.", gun: "assault_rifle", health: 18, speed: 3.2, role: "line", tier: 1, weight: 5,
    keep: [10, 26], aim: 0.6, burst: 6, gap: 0.1, reloadSlow: 1.2, sight: 52, look: {...PALE, shirt: "#434850"}, drops: [["rnd_rifle", 8, 18, 0.9], ["bandage", 1, 1, 0.2]]},
  {id: "breacher", name: "Pale Breacher", note: "Rushes you with a shotgun. Stay out of arm's reach.", gun: "combat_shotgun", health: 20, speed: 4.2, role: "scout", tier: 1, weight: 3,
    keep: [3, 9], aim: 0.5, burst: 2, gap: 0.42, reloadSlow: 1, sight: 38, look: {...PALE, shirt: "#4a4640", helmet: "#2e2a26"}, drops: [["rnd_shell", 4, 10, 0.9], ["bandage", 1, 1, 0.2]]},
  {id: "gunner", name: "Pale Gunner", note: "Slow, with a belt-fed machine gun. Long bursts. Strafe wide.", gun: "light_machine_gun", health: 48, speed: 2.2, role: "heavy", tier: 2, weight: 1.5,
    keep: [12, 30], aim: 1.0, burst: 20, gap: 0.07, reloadSlow: 0.8, sight: 56, look: {...PALE, shirt: "#30343a", helmet: "#14161a", big: true}, drops: [["rnd_rifle", 20, 40, 1], ["medkit", 1, 1, 0.5], ["field_vest", 1, 1, 0.1]]},
  {id: "marksman", name: "Pale Marksman", note: "Scoped rifle from far off. A red glint before each shot.", gun: "marksman_rifle", health: 14, speed: 2.4, role: "sniper", tier: 2, weight: 2,
    keep: [28, 60], aim: 1.4, burst: 1, gap: 0.8, reloadSlow: 1.2, sight: 84, look: {...PALE, shirt: "#40463c", helmet: "#2e3328"}, drops: [["rnd_long", 4, 8, 1], ["scope_x4", 1, 1, 0.06]]},
  {id: "shocktrooper", name: "Black Guard Shock Trooper", note: "Elite. Battle rifle, hits hard, takes punishment.", gun: "battle_rifle", health: 40, speed: 3.4, role: "line", tier: 3, weight: 3,
    keep: [12, 32], aim: 0.7, burst: 3, gap: 0.26, reloadSlow: 1.1, sight: 64, look: BLACK_GUARD, drops: [["rnd_rifle", 10, 20, 1], ["medkit", 1, 1, 0.4], ["assault_helmet", 1, 1, 0.08]]},
  {id: "silencer", name: "Black Guard Silencer", note: "Elite. Quiet and fast, with a suppressed SMG. Hard to hear coming.", gun: "suppressed_smg", health: 22, speed: 4.6, role: "scout", tier: 3, weight: 2,
    keep: [4, 12], aim: 0.4, burst: 5, gap: 0.08, reloadSlow: 0.9, sight: 44, look: {...BLACK_GUARD, shirt: "#2c3036"}, drops: [["rnd_light", 12, 26, 1], ["suppressor", 1, 1, 0.08]]},
  {id: "executioner", name: "Black Guard Executioner", note: "Elite. A magnum and a mean temper. Takes cover and trades shots.", gun: "magnum_pistol", health: 34, speed: 3.6, role: "officer", tier: 4, weight: 1,
    keep: [8, 22], aim: 0.55, burst: 2, gap: 0.5, reloadSlow: 1.1, sight: 56, look: {...BLACK_GUARD, band: "#e8c93e"}, drops: [["rnd_heavy", 7, 14, 1], ["medkit", 1, 2, 0.6], ["heavy_vest", 1, 1, 0.06]]},
  {id: "flamer", name: "Black Guard Flamer", note: "Elite. Burns anything in reach. Do not let it close in.", gun: "flamethrower", health: 60, speed: 2.4, role: "heavy", tier: 4, weight: 1,
    keep: [4, 11], aim: 0.8, burst: 30, gap: 0.06, reloadSlow: 0.8, sight: 36, look: {...BLACK_GUARD, shirt: "#3a2c28", big: true}, drops: [["rnd_gel", 30, 60, 1], ["sapper_vest", 1, 1, 0.08]]},
];

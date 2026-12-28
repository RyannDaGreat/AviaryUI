/**
 * The soldiers, bosses and allies of Act IV (Operation Lifeline, Kestrel Field and Operation Blackout), in the format of loadouts.js (read its header). Tiers are mission indices 17..19, so a
 * unit appears from its own mission on. Bosses have weight 0: the pieces post them by name; their `health` is balance.js `bossHealth` (tests/front_balance.mjs checks it).
 * Plain data: no DOM, no three.js.
 */
import {PALE} from "./look.js";

/** Looks: the Pale uniform dressed for the place. Camp ochre (Lifeline), airfield grey with a blue band (Kestrel), night navy with a yellow band (Blackout). */
const CAMP = {...PALE, shirt: "#6a5a3c", pants: "#4a3e2a", helmet: "#3a3224", band: "#d89a2a"};
const FIELD = {...PALE, shirt: "#7a8490", pants: "#4a5058", helmet: "#c8ccd0", band: "#4aa0d8"};
const NIGHTCREW = {...PALE, shirt: "#1e2438", pants: "#14182a", helmet: "#0e1220", band: "#e8c93e"};

export const ACT4_LOADOUTS = [
  // 17: Operation Lifeline
  {id: "jailer", name: "Camp Jailer", note: "Shotgun. Deadly close, slow far off. Keep your distance.", gun: "trench_gun", health: 104, speed: 3.4, role: "line", tier: 17, weight: 2,
    keep: [9, 20], aim: 0.8, burst: 2, gap: 0.6, reloadSlow: 1.2, sight: 56, look: CAMP, drops: [["rnd_shell", 6, 14, 1], ["medkit", 1, 1, 0.25]]},
  {id: "campguard", name: "Camp Guard", note: "Assault rifle from the fence line. Steady bursts.", gun: "assault_rifle", health: 100, speed: 3.2, role: "line", tier: 17, weight: 6,
    keep: [10, 28], aim: 0.5, burst: 6, gap: 0.1, reloadSlow: 1, sight: 70, look: {...CAMP, shirt: "#7a6a44"}, drops: [["rnd_rifle", 10, 24, 1], ["medkit", 1, 1, 0.25]]},
  {id: "tracker", name: "Camp Tracker", note: "Silenced rifle from a lookout. A red glint, then one shot.", gun: "suppressed_sniper", health: 84, speed: 2.4, role: "sniper", tier: 17, weight: 3,
    keep: [34, 70], aim: 1.6, burst: 1, gap: 1, reloadSlow: 1, sight: 110, look: {...CAMP, shirt: "#4a4a30", helmet: "#2a2a1c"}, drops: [["rnd_long", 4, 10, 1], ["medkit", 1, 1, 0.3]]},
  {id: "commandant", name: "The Camp Commandant", note: "Runs the prison with six barrels. Break line of sight.", gun: "hornet_gun", health: 839, speed: 2.2, role: "heavy", tier: 17, weight: 0,
    keep: [12, 30], aim: 0.9, burst: 30, gap: 0.05, reloadSlow: 0.7, sight: 80, look: {...CAMP, shirt: "#5a3a2a", helmet: "#1a1612", band: "#e8c93e", big: true},
    drops: [["rnd_rifle", 50, 90, 1], ["medkit", 3, 3, 1], ["assault_vest", 1, 1, 1], ["gnome_coin", 60, 100, 1]]},
  // 18: Kestrel Field
  {id: "fieldguard", name: "Field Guard", note: "Battle rifle, short accurate bursts from the hangars.", gun: "battle_rifle", health: 108, speed: 3.2, role: "line", tier: 18, weight: 5,
    keep: [12, 32], aim: 0.55, burst: 3, gap: 0.2, reloadSlow: 1, sight: 80, look: FIELD, drops: [["rnd_rifle", 10, 24, 1], ["medkit", 1, 1, 0.3]]},
  {id: "skyhook", name: "Skyhook Trooper", note: "Rocket launcher. A red glint, then a slow rocket.", gun: "rocket_tube", health: 100, speed: 2.8, role: "lobber", tier: 18, weight: 3,
    keep: [18, 44], aim: 1.1, burst: 1, gap: 1, reloadSlow: 1, sight: 90, look: {...FIELD, shirt: "#5a6672", big: true},
    lob: {speed: 26, gravity: 2.4, damage: 5.4, look: "shell", rest: 3, marker: false}, drops: [["rnd_rocket", 1, 3, 0.9], ["medkit", 1, 1, 0.3]]},
  {id: "dasher", name: "Runway Dasher", note: "Very fast carbine. Runs the strip to flank you.", gun: "carbine", health: 96, speed: 6.2, role: "scout", tier: 18, weight: 3,
    keep: [4, 12], aim: 0.35, burst: 6, gap: 0.08, reloadSlow: 0.8, sight: 70, look: {...FIELD, shirt: "#9aa4b0"}, drops: [["rnd_rifle", 12, 26, 1], ["bandage", 1, 2, 0.3]]},
  {id: "wingcmdr", name: "The Wing Commander", note: "Holds the control tower with a belt-fed gun. Keep moving.", gun: "light_machine_gun", health: 846, speed: 2.4, role: "heavy", tier: 18, weight: 0,
    keep: [10, 28], aim: 0.9, burst: 28, gap: 0.06, reloadSlow: 0.7, sight: 90, look: {...FIELD, shirt: "#2c3a50", helmet: "#12161e", band: "#e8c93e", big: true},
    drops: [["rnd_rifle", 50, 90, 1], ["medkit", 3, 3, 1], ["assault_vest", 1, 1, 1], ["gnome_coin", 70, 110, 1]]},
  // 19: Operation Blackout
  {id: "blackguard", name: "Black Guard", note: "Assault rifle in the dark. Fights from the lamplight.", gun: "assault_rifle", health: 112, speed: 3.4, role: "line", tier: 19, weight: 5,
    keep: [12, 34], aim: 0.5, burst: 6, gap: 0.1, reloadSlow: 1, sight: 80, look: NIGHTCREW, drops: [["rnd_rifle", 12, 28, 1], ["medkit", 1, 1, 0.3]]},
  {id: "nightowl", name: "Night Owl", note: "Marksman rifle from a post. A red glint, then one hard shot.", gun: "marksman_rifle", health: 96, speed: 2.4, role: "sniper", tier: 19, weight: 3,
    keep: [34, 80], aim: 1.5, burst: 1, gap: 1, reloadSlow: 1, sight: 120, look: {...NIGHTCREW, shirt: "#262e48"}, drops: [["rnd_long", 6, 14, 1], ["medkit", 1, 1, 0.4]]},
  {id: "prowler", name: "Dark Prowler", note: "Silent and quick. Comes round your side in the dark.", gun: "suppressed_smg", health: 100, speed: 6.4, role: "scout", tier: 19, weight: 3,
    keep: [4, 12], aim: 0.35, burst: 8, gap: 0.07, reloadSlow: 0.9, sight: 70, look: {...NIGHTCREW, shirt: "#161c30"}, drops: [["rnd_light", 14, 30, 1], ["bandage", 1, 2, 0.3]]},
  {id: "lampgunner", name: "Lamp Gunner", note: "Belt-fed gun under a lamp. Long bursts: use cover.", gun: "squad_automatic", health: 150, speed: 2.4, role: "heavy", tier: 19, weight: 2,
    keep: [14, 36], aim: 0.9, burst: 30, gap: 0.07, reloadSlow: 0.8, sight: 90, look: {...NIGHTCREW, shirt: "#2a3250", big: true}, drops: [["rnd_rifle", 30, 60, 1], ["medkit", 2, 2, 0.6]]},
  {id: "general", name: "The Pale General", note: "The last of the Regiment, with a minigun. Do not stand still.", gun: "minigun", health: 926, speed: 2.2, role: "heavy", tier: 19, weight: 0,
    keep: [14, 36], aim: 0.9, burst: 40, gap: 0.045, reloadSlow: 0.7, sight: 100, look: {...NIGHTCREW, shirt: "#3a1a1a", helmet: "#0a0a0e", band: "#e8c93e", big: true},
    drops: [["rnd_rifle", 60, 100, 1], ["medkit", 5, 5, 1], ["assault_vest", 1, 1, 1], ["gnome_coin", 150, 250, 1]]},
];

/** Friendly people of Act IV (the Vanguard's own): not hostile, not picked by tier, made by the mission that needs them (hostage.js). Same row shape as loadouts.js ALLY_ROWS; `tier` is the mission they appear in. */
export const ACT4_ALLY_ROWS = [
  {id: "hostage", name: "Vanguard Prisoner", note: "A captured soldier. Right click the cage to free him.", health: 28, speed: 3.9, tier: 17},
  {id: "gateswitch", name: "Gate Switch", note: "A guarded lever. Right click to open the plate gate.", health: 9999, speed: 0, tier: 0},
];

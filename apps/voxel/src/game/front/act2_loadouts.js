/**
 * The soldiers and bosses of Act II (the jungle outpost, the oil rig, the missile silo, the airbase, the night raid), in the format of loadouts.js (read its header). The Regiment's
 * Act II units are the Pale Regiment's colours with a local look: jungle green, rig orange, silo white, airbase blue. Tiers are mission indices 6..10, so a unit appears from its own
 * mission on. Bosses have weight 0: the pieces post them by name. Plain data: no DOM, no three.js.
 */
import {PALE} from "./look.js";

/** Looks of Act II: the Pale uniform with a changed shirt and helmet, and a band colour per mission. */
const JUNGLE = {...PALE, shirt: "#3a4a30", pants: "#2c3626", helmet: "#2a3422", band: "#c8d890"};

/** Rig crews wear orange. */
const RIG_CREW = {...PALE, shirt: "#a8501e", pants: "#2c3038", helmet: "#d8c030", band: "#1e2026"};

/** Silo crews wear white with a red band. */
const SILO_CREW = {...PALE, shirt: "#d4d8dc", pants: "#58606a", helmet: "#e8e8e8", band: "#c83030"};

/** Airbase crews wear blue-grey flight suits. */
const AIR_CREW = {...PALE, shirt: "#4a5a72", pants: "#2a3040", helmet: "#c8d0d8", band: "#e8c030"};

/** The redoubt's garrison dresses in black and dark blue. */
const REDOUBT_CREW = {...PALE, shirt: "#20242e", pants: "#14161c", helmet: "#0e1016", band: "#c02828"};

export const ACT2_LOADOUTS = [
  {id: "stalker", name: "Jungle Stalker", note: "Fast and quiet. Slips between the trees to your side.", gun: "suppressed_smg", health: 20, speed: 5.2, role: "scout", tier: 6, weight: 4,
    keep: [4, 12], aim: 0.4, burst: 5, gap: 0.08, reloadSlow: 0.9, sight: 46, look: JUNGLE, drops: [["rnd_light", 10, 22, 1], ["bandage", 1, 2, 0.3]]},
  {id: "ghillie", name: "Ghillie Sniper", note: "Hides in the leaves. A red glint, then one hard shot.", gun: "longeye_sniper", health: 14, speed: 2.2, role: "sniper", tier: 6, weight: 2,
    keep: [34, 70], aim: 1.6, burst: 1, gap: 1, reloadSlow: 1.2, sight: 90, look: {...JUNGLE, shirt: "#4a5a34", helmet: "#3a4a28"}, drops: [["rnd_long", 4, 9, 1], ["medkit", 1, 1, 0.3]]},
  {id: "poacher", name: "Outpost Poacher", note: "Shotgun in the thicket. Deadly close, so keep your range.", gun: "combat_shotgun", health: 30, speed: 3.6, role: "line", tier: 6, weight: 3,
    keep: [5, 14], aim: 0.6, burst: 2, gap: 0.45, reloadSlow: 1, sight: 40, look: {...JUNGLE, shirt: "#5a4a30"}, drops: [["rnd_shell", 6, 14, 1], ["bandage", 1, 1, 0.3]]},
  {id: "marrow", name: "Captain Marrow", note: "Runs the outpost. Fast for his size, with a shotgun.", gun: "combat_shotgun", health: 240, speed: 3.6, role: "heavy", tier: 6, weight: 0,
    keep: [5, 16], aim: 0.6, burst: 4, gap: 0.4, reloadSlow: 0.8, sight: 56, look: {...JUNGLE, shirt: "#6a3a2a", helmet: "#1a2218", band: "#e8c93e", big: true},
    drops: [["rnd_shell", 30, 60, 1], ["medkit", 3, 3, 1], ["heavy_vest", 1, 1, 1], ["gnome_coin", 30, 60, 1]]},
  {id: "rigger", name: "Rig Guard", note: "Holds a platform with an assault rifle. Shoots from behind the rails.", gun: "assault_rifle", health: 46, speed: 3.2, role: "line", tier: 7, weight: 5,
    keep: [10, 26], aim: 0.6, burst: 4, gap: 0.12, reloadSlow: 1.1, sight: 60, look: RIG_CREW, drops: [["rnd_rifle", 10, 22, 1], ["medkit", 1, 1, 0.3]]},
  {id: "burner", name: "Rig Burner", note: "Flamethrower and fuel tank. Do not let it close in.", gun: "flamethrower", health: 74, speed: 2.4, role: "heavy", tier: 7, weight: 1.5,
    keep: [4, 11], aim: 0.8, burst: 30, gap: 0.06, reloadSlow: 0.8, sight: 38, look: {...RIG_CREW, shirt: "#8a3a18", big: true}, drops: [["rnd_gel", 30, 60, 1], ["fuel_can", 1, 1, 0.5]]},
  {id: "rigmaster", name: "The Rig-Master", note: "Runs the rig from the big platform. Six barrels, much health.", gun: "hornet_gun", health: 570, speed: 2.2, role: "heavy", tier: 7, weight: 0,
    keep: [12, 30], aim: 0.9, burst: 34, gap: 0.05, reloadSlow: 0.7, sight: 70, look: {...RIG_CREW, shirt: "#c8641e", helmet: "#f0d840", band: "#e8e8e0", big: true},
    drops: [["rnd_light", 50, 90, 1], ["medkit", 3, 3, 1], ["assault_vest", 1, 1, 1], ["gnome_coin", 40, 70, 1]]},
  {id: "launchguard", name: "Silo Guard", note: "Battle rifle, short controlled bursts. Fights from the silo rims.", gun: "battle_rifle", health: 52, speed: 3, role: "line", tier: 8, weight: 5,
    keep: [12, 30], aim: 0.7, burst: 3, gap: 0.2, reloadSlow: 1, sight: 64, look: SILO_CREW, drops: [["rnd_rifle", 10, 22, 1], ["medkit", 1, 1, 0.3]]},
  {id: "silorunner", name: "Silo Runner", note: "Fast, with a suppressed SMG. Runs the service roads to flank you.", gun: "suppressed_smg", health: 24, speed: 5.4, role: "scout", tier: 8, weight: 2.5,
    keep: [4, 12], aim: 0.4, burst: 6, gap: 0.08, reloadSlow: 0.9, sight: 50, look: {...SILO_CREW, shirt: "#a8acb2"}, drops: [["rnd_light", 10, 22, 1], ["bandage", 1, 2, 0.3]]},
  {id: "director", name: "The Launch Director", note: "Commands the fields from his bunker roof. Long accurate bursts.", gun: "battle_rifle", health: 500, speed: 2.4, role: "heavy", tier: 8, weight: 0,
    keep: [14, 34], aim: 0.8, burst: 8, gap: 0.14, reloadSlow: 0.7, sight: 80, look: {...SILO_CREW, shirt: "#f0f0ea", helmet: "#c83030", band: "#1e2026", big: true},
    drops: [["rnd_rifle", 50, 90, 1], ["medkit", 3, 3, 1], ["assault_vest", 1, 1, 1], ["gnome_coin", 40, 70, 1]]},
  {id: "airguard", name: "Airfield Guard", note: "Assault rifle in steady bursts. Patrols the runway and the hangar doors.", gun: "assault_rifle", health: 56, speed: 3.4, role: "line", tier: 9, weight: 5,
    keep: [10, 28], aim: 0.55, burst: 5, gap: 0.12, reloadSlow: 1, sight: 66, look: AIR_CREW, drops: [["rnd_rifle", 10, 24, 1], ["medkit", 1, 1, 0.3]]},
  {id: "flightgunner", name: "Flight Line Gunner", note: "A belt-fed gun on the apron. Long bursts, slow to turn.", gun: "light_machine_gun", health: 80, speed: 2.2, role: "heavy", tier: 9, weight: 1.8,
    keep: [14, 34], aim: 0.9, burst: 22, gap: 0.07, reloadSlow: 0.8, sight: 70, look: {...AIR_CREW, shirt: "#38465e", big: true}, drops: [["rnd_rifle", 20, 40, 1], ["medkit", 1, 1, 0.4]]},
  {id: "commodore", name: "The Commodore", note: "Runs the airbase from the tower's foot. Very accurate rifle.", gun: "marksman_rifle", health: 430, speed: 3, role: "heavy", tier: 9, weight: 0,
    keep: [16, 40], aim: 0.9, burst: 2, gap: 0.5, reloadSlow: 0.7, sight: 90, look: {...AIR_CREW, shirt: "#e8e8ea", helmet: "#1e2430", band: "#d02828", big: true},
    drops: [["rnd_long", 24, 40, 1], ["medkit", 3, 3, 1], ["assault_vest", 1, 1, 1], ["gnome_coin", 40, 70, 1]]},
  {id: "redguard", name: "Redoubt Guard", note: "Black uniform, assault rifle. Waits in the light of the braziers.", gun: "assault_rifle", health: 64, speed: 3.4, role: "line", tier: 10, weight: 5,
    keep: [10, 28], aim: 0.5, burst: 6, gap: 0.1, reloadSlow: 1, sight: 70, look: REDOUBT_CREW, drops: [["rnd_rifle", 12, 26, 1], ["medkit", 1, 1, 0.3]]},
  {id: "nightshade", name: "Night Shade", note: "Fast and dark, with a suppressed SMG. Flanks from the dark.", gun: "suppressed_smg", health: 34, speed: 5.6, role: "scout", tier: 10, weight: 3,
    keep: [4, 12], aim: 0.35, burst: 7, gap: 0.07, reloadSlow: 0.9, sight: 60, look: {...REDOUBT_CREW, shirt: "#2c3240"}, drops: [["rnd_light", 12, 26, 1], ["bandage", 1, 2, 0.3]]},
  {id: "marshal", name: "The Marshal", note: "Holds the keep. Six barrels and a great deal of health.", gun: "hornet_gun", health: 240, speed: 2.3, role: "heavy", tier: 10, weight: 0,
    keep: [12, 34], aim: 0.8, burst: 40, gap: 0.04, reloadSlow: 0.6, sight: 80, look: {...REDOUBT_CREW, shirt: "#e8e4dc", helmet: "#c02828", band: "#e8c93e", big: true},
    drops: [["rnd_light", 60, 100, 1], ["medkit", 4, 4, 1], ["assault_vest", 1, 1, 1], ["gnome_coin", 60, 100, 1]]},
];

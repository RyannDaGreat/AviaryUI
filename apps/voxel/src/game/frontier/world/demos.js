/**
 * The Frontier demo (demos.js lists it with the adventure worlds): the towns of a Frontier economy sim, pre-simulated to year 100 while
 * the world loads, then running at 1x with a panel to speed it up, jump years and look inside each town. Survival mode with a few coins:
 * the towns are 160 to 560 blocks apart, jobs on their boards pay in coin, and bandit camps sit on some roads.
 */
import {ageSeed} from "../../ages/catalog.js";
import {FRONTIER_AGE, START, DEMO, simIdOf} from "./age.js";
import {LAND_SUFFIX} from "./land/terrain.js";
import {landStart} from "./land/start.js";

/** What the player starts with: 30 brass coins (the sim's coin is paid out in them), 4 loaves, an iron sword for the bandit camps. Invented, not approved by owner. The hand starts on the first empty hotbar slot (KIT.length): a visitor arrives empty-handed (the held coin filled a sixth of the screen), and an empty hand is what opens a talk. */
const KIT = [["gnome_coin", 30], ["bread", 4], ["iron_sword", 1]];

/**
 * Pure function. The game spec both Frontier demos share (flat and varied land): survival, the kit, the hand on the first empty slot (not on the coin), the age's time of day,
 * the player at a start. One place, so a change to how a Frontier game starts reaches both demos.
 *
 * @param {string} name @param {string} seed @param {{x: number, y: number, z: number, yaw: number}} start
 * @returns {object} a demo spec
 *
 * @example frontierSpec("X", "seed", {x: 1, y: 2, z: 3, yaw: 0}).select // 3 (the kit has 3 items, so slot 3 is the first empty one)
 */
export const frontierSpec = (name, seed, {x, y, z, yaw}) =>
  ({name, seed, mode: "survival", give: KIT, select: KIT.length, time: FRONTIER_AGE.look.time, player: {x, y, z, yaw, pitch: 0, spawn: [x, y, z]}});

export const FRONTIER_DEMOS = [{
  id: "frontier", name: FRONTIER_AGE.name, icon: "mdi:home-group",
  blurb: `Towns, roads and people of a simulated frontier economy, ${DEMO.years} years after the first camps. Watch them work at 1x, or open the panel to speed time up to x1000, jump years ahead and read each town's stores, prices, jobs and bounties.`,
  get spec() {
    const [x, y, z] = START.spawn;
    return frontierSpec(FRONTIER_AGE.name, ageSeed(FRONTIER_AGE.id, simIdOf(globalThis.location?.search ?? "")), {x, y, z, yaw: START.yaw});
  },
  subject: {open: true},
}, {
  id: "frontier-land", name: "The Frontier: Varied Land", icon: "mdi:terrain",
  blurb: `The same simulated frontier on varied land: coasts, lakes and rivers, forests of every kind, hills, valleys and a great mountain, with the towns at harbours, on river plains and at the foot of the hills, and roads that follow the valleys. ${DEMO.years} years after the first camps.`,
  get spec() {
    const sim = simIdOf(globalThis.location?.search ?? ""), {spawn: [x, y, z], yaw} = landStart(sim);
    return frontierSpec("The Frontier: Varied Land", ageSeed(FRONTIER_AGE.id, sim + LAND_SUFFIX), {x, y, z, yaw});
  },
  subject: {open: true},
}];

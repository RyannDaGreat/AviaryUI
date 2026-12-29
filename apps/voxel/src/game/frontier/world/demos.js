/**
 * The Frontier demo (demos.js lists it with the adventure worlds): the towns of a Frontier economy sim, pre-simulated to year 100 while
 * the world loads, then running at 1x with a panel to speed it up, jump years and look inside each town. Survival mode with a few coins:
 * the towns are 160 to 560 blocks apart, jobs on their boards pay in coin, and bandit camps sit on some roads.
 */
import {ageSeed} from "../../ages/catalog.js";
import {FRONTIER_AGE, START, DEMO} from "./age.js";

/** What the player starts with: 30 brass coins (the sim's coin is paid out in them), 4 loaves, an iron sword for the bandit camps. Invented, not approved by owner. */
const KIT = [["gnome_coin", 30], ["bread", 4], ["iron_sword", 1]];

/** The universe seed of the demo (the Frontier ignores it: its world is the demo sim's plan). */
const SAMPLE = "penguin";

export const FRONTIER_DEMOS = [{
  id: "frontier", name: FRONTIER_AGE.name, icon: "mdi:home-group",
  blurb: `Towns, roads and people of a simulated frontier economy, ${DEMO.years} years after the first camps. Watch them work at 1x, or open the panel to speed time up to x1000, jump years ahead and read each town's stores, prices, jobs and bounties.`,
  get spec() {
    const [x, y, z] = START.spawn;
    return {name: FRONTIER_AGE.name, seed: ageSeed(FRONTIER_AGE.id, SAMPLE), mode: "survival", give: KIT, time: FRONTIER_AGE.look.time, player: {x, y, z, yaw: START.yaw, pitch: 0, spawn: [x, y, z]}};
  },
  subject: {open: true},
}];

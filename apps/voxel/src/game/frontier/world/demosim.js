/**
 * The one place that makes a sim for the Frontier demo world: the world worker (simworker.js), the plan makers (tests/frontier_world.mjs, tests/frontier_land.mjs) and the
 * head town (match/headtown.js) all call createDemoSim, so a sim is the same sim wherever it is made.
 *
 * Why: an iteration that has switches (v9) keeps them as module state, set from an environment variable that a browser worker does not have. Without this file a v9 world in the
 * browser would run the bare iteration while the plans, made in node, were made with the switches, so the towns would not match the plan.
 *
 * Glossary: switch set = the spec string applySwitches (v9/data.js) reads; hunger rate = the one multiplier on every drain of hunger, read by the fast sim (switch hungerRate) and by the villagers' bodies
 * (day/hunger.js hungerRate(), which reads globalThis.__frontierHungerRate); settings = {hunger, packs, emergent} of one world (demoSettingsOf): what a page asks of a demo sim;
 * emergent = the day rule run by the bodies (day/emergent.js, globalThis.__frontierEmergent), which a shop-keeper's stall duty and a shopper's trip need.
 */
import {iterations} from "../index.js";
import {applySwitches, ID} from "../v9/data.js";

import {demoSettingsOf, switchSpecOf, DEMO_HUNGER_RATE} from "./demosettings.js";
export {DEMO_HUNGER_RATE, DEMO_VIEW, PLAN_MODES, demoSettingsOf, switchSpecOf, simKeyOf, planModeOf, startPlanWords} from "./demosettings.js"; // the settings live in demosettings.js (light: the demo list reads them); every caller keeps importing them from here

/** Appliers of the switch sets, by iteration. */
const APPLY = {v9: applySwitches};

/**
 * Command. Applies the iteration's demo switches (module state of that iteration, so this changes every later sim of it in this process), then makes the sim. Throws for an unknown iteration.
 * @param {string} id - an iteration id, e.g. "v7" (no switches: made as is) or "v9" (the switch set applied first)
 * @param {string} seed @param {object} [options] - the iteration's create options (the varied land passes {sites})
 * @param {{hunger: number, packs: number}} [settings] - demoSettingsOf; default: the iteration's own
 * @returns {object} the sim (frontier adapter shape)
 * @example createDemoSim("v9", "frontier-6").capabilities // [..., "stall_open", "stall_close", "shop_open", ...]
 */
export function createDemoSim(id, seed, options, settings) {
  if (!iterations[id]) throw new Error(`frontier: no iteration "${id}"`);
  const spec = switchSpecOf(id, settings);
  if (spec) { APPLY[id](spec); const {near, tabs} = settings ?? demoSettingsOf(id); const tabsOn = tabs ? 1 : 0; Object.assign(ID.v9, {nearWork: near, nearEat: near, nearSpoil: near, nearCrate: near, tabs: tabsOn, tabHouse: tabsOn, wantsHeld: tabsOn}); } // the near, tabs, tabHouse and wantsHeld switches are no spec names (tabHouse and wantsHeld follow tabs: main ruling, not approved by the owner) (neartown.js sets them the same way)
  return iterations[id].create(seed, options);
}

/**
 * Command. Sets what the bodies of a demo world read (the page side, before any body is made): the hunger rate (globalThis.__frontierHungerRate, day/hunger.js) and the day rule for everyone
 * (globalThis.__frontierEmergent, day/emergent.js) for an iteration that has demo settings; any other iteration leaves both as they are.
 * @param {string} id @param {{hunger: number, emergent: string|null}} [settings] - demoSettingsOf; default: the iteration's own
 * @example setBodySettings("v9") // hungerRate() is now 3 and the day rule is on for everyone
 */
export function setBodySettings(id, settings = demoSettingsOf(id)) {
  if (DEMO_HUNGER_RATE[id] !== undefined) globalThis.__frontierHungerRate = settings.hunger;
  if (settings.emergent) globalThis.__frontierEmergent = settings.emergent;
  if (settings.actors) globalThis.__frontierActors = settings.actors; // the jobs worked by the actor layer's errands (actorwork.js reads this once, when the runtime is made); left alone when null, so a rig that set it first keeps it
}

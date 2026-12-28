/**
 * The four Buddy gyms (agents/plans/buddyballs.md, Phase 4). Each gym file paints its blocks and places its people; sites.js raises one where
 * its site is (kit.js `buildGym`: blocks once per world; people every session).
 */
import {GLASSHOUSE} from "./glasshouse.js";
import {FROST} from "./frost.js";
import {FORGE} from "./forge.js";
import {LANTERN} from "./lantern.js";

/** The gyms by key (the region, atlas and demo ids). */
export const GYMS = {gym_glasshouse: GLASSHOUSE, gym_frost: FROST, gym_forge: FORGE, gym_lantern: LANTERN};

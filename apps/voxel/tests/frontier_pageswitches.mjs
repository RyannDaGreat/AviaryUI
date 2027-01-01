// The page's near switches equal the rigs' (match/neartown.js NEAR_SWITCHES): nearWork, nearEat, nearSpoil and nearCrate all follow settings.near in demosim.js.
// (They were reverted once, a72ea989b, for the page's "the books drifted"; the pack desk and the near marks were fixed in 5c8d84de3 and tests/frontier_pagedrift.mjs holds that fix.)
// Run: node tests/frontier_pageswitches.mjs
import assert from "node:assert/strict";
import {createDemoSim, demoSettingsOf} from "../src/game/frontier/world/demosim.js";
import {NEAR_SWITCHES} from "../src/game/frontier/match/neartown.js";
import {ID} from "../src/game/frontier/v9/data.js";

const NEAR_KEYS = ["nearWork", "nearEat", "nearSpoil", "nearCrate"];
createDemoSim("v9", "frontier-6", undefined, demoSettingsOf("v9", "?real=1"));
for (const key of NEAR_KEYS) assert.equal(ID.v9[key], NEAR_SWITCHES[key], `page build ?real=1: ${key} is ${ID.v9[key]}, the rigs run ${NEAR_SWITCHES[key]}`);
console.log("ok page switches equal the rigs'");
process.exit(0);
